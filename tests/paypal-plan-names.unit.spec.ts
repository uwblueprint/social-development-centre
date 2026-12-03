import "./db/serverOnly";
import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { renamePlan } from "@/features/payments/paypal";
import { renamePlans } from "@/features/payments/planChoice";
import type { Database } from "@/lib/supabase/database.types";

/*
 * Unit tests (no PayPal, no database) for a tier's rename reaching its PayPal plans. PayPal itself is a stand-in
 * `fetch`: the requests are checked against PayPal's Subscriptions v1 reference ("Update plan": a JSON patch that
 * replaces `name`, answered 204 with no body), not against PayPal.
 */

type Filter = [string, string, unknown];

function fakeDb(tables: { tiers?: unknown[]; tier_plans?: unknown[] }, fail?: "tiers" | "tier_plans") {
  const filters: Record<string, Filter[]> = {};
  const client = {
    from(table: "tiers" | "tier_plans") {
      const seen: Filter[] = (filters[table] = []);
      const c = {
        select: () => c,
        in: (col: string, v: unknown) => (seen.push(["in", col, v]), c),
        eq: (col: string, v: unknown) => (seen.push(["eq", col, v]), c),
        order: () => c,
        limit: (n: number) => (seen.push(["limit", "", n]), c),
        then: (ok: (v: unknown) => unknown) =>
          Promise.resolve(fail === table ? { data: null, error: { message: `${table} failed` } } : { data: tables[table] ?? [], error: null }).then(ok),
      };
      return c;
    },
  };
  return { db: client as unknown as SupabaseClient<Database>, filters };
}

const quiet = async <T>(run: () => Promise<T>): Promise<{ value: T; logged: string[] }> => {
  const logged: string[] = [];
  const error = console.error;
  console.error = (...args: unknown[]) => void logged.push(args.map(String).join(" "));
  try {
    return { value: await run(), logged };
  } finally {
    console.error = error;
  }
};

test.describe("renamePlans", () => {
  const tiers = [{ id: "tier-a", name: "Friend" }];
  const tier_plans = [
    { tier_id: "tier-a", paypal_plan_id: "P-1" },
    { tier_id: "tier-a", paypal_plan_id: "P-2" },
  ];

  test("every plan of the tier in this environment gets the tier's saved name", async () => {
    const { db, filters } = fakeDb({ tiers, tier_plans });
    const asked: [string, string, number][] = [];
    const done = await renamePlans(db, ["tier-a"], { live: false, renamePlan: async (id, name, ms) => (asked.push([id, name, ms]), true) });
    expect(asked).toEqual([
      ["P-1", "Friend membership", 5000],
      ["P-2", "Friend membership", 5000],
    ]);
    expect(done).toEqual({ renamed: 2, failed: 0 });
    expect(filters.tier_plans).toEqual([
      ["in", "tier_id", ["tier-a"]],
      ["eq", "live", false],
      ["limit", "", 40],
    ]);
  });

  test("PayPal refusing one plan is logged and the rest still go; nothing is thrown", async () => {
    const { db } = fakeDb({ tiers, tier_plans });
    const { value, logged } = await quiet(() =>
      renamePlans(db, ["tier-a"], {
        live: true,
        renamePlan: async (id) => {
          if (id === "P-1") throw Object.assign(new Error("PayPal PATCH failed"), { status: 422, body: '{"name":"UNPROCESSABLE_ENTITY"}' });
          return true;
        },
      }),
    );
    expect(value).toEqual({ renamed: 1, failed: 1 });
    expect(logged.join("\n")).toContain("P-1");
  });

  test("the whole pass stops after its 20 seconds; plans not reached are logged and left", async () => {
    const plans = Array.from({ length: 6 }, (_, i) => ({ tier_id: "tier-a", paypal_plan_id: `P-${i}` }));
    const { db } = fakeDb({ tiers, tier_plans: plans });
    const realNow = Date.now;
    let clock = realNow();
    Date.now = () => clock;
    let asked = 0;
    try {
      const { value, logged } = await quiet(() => renamePlans(db, ["tier-a"], { live: false, renamePlan: async () => (asked++, (clock += 6_000), true) }));
      expect(value).toEqual({ renamed: 2, failed: 0 });
      expect(logged.join("\n")).toContain("4 not reached, from P-2");
    } finally {
      Date.now = realNow;
    }
    expect(asked).toBe(2);
  });

  test("a PayPal request that times out is one failed plan, and the next is still tried", async () => {
    const { db } = fakeDb({ tiers, tier_plans });
    const timedOut = Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
    const { value } = await quiet(() =>
      renamePlans(db, ["tier-a"], { live: false, renamePlan: async (id) => (id === "P-1" ? Promise.reject(timedOut) : true) }),
    );
    expect(value).toEqual({ renamed: 1, failed: 1 });
  });

  test("a plan that already has the name isn't counted", async () => {
    const { db } = fakeDb({ tiers, tier_plans });
    expect(await renamePlans(db, ["tier-a"], { live: false, renamePlan: async () => false })).toEqual({ renamed: 0, failed: 0 });
  });

  test("no tiers, or a database error: PayPal is never asked and nothing is thrown", async () => {
    let asked = 0;
    const deps = { live: false, renamePlan: async () => (asked++, true) };
    expect(await renamePlans(fakeDb({ tiers, tier_plans }).db, [], deps)).toEqual({ renamed: 0, failed: 0 });
    const { value } = await quiet(() => renamePlans(fakeDb({ tiers, tier_plans }, "tier_plans").db, ["tier-a"], deps));
    expect(value).toEqual({ renamed: 0, failed: 0 });
    expect(asked).toBe(0);
  });
});

test.describe("renamePlan", () => {
  const NAMES = ["PAYPAL_ENV", "PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "PAYPAL_WEBHOOK_ID"] as const;
  const saved = NAMES.map((name) => [name, process.env[name]] as const);
  const realFetch = globalThis.fetch;
  type Sent = { method: string; url: string; body: unknown };
  let sent: Sent[] = [];

  const paypal = (planName: string, patchStatus = 204) => {
    sent = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.endsWith("/v1/oauth2/token")) return new Response(JSON.stringify({ access_token: "token", expires_in: 3600 }));
      sent.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (method === "GET") return new Response(JSON.stringify({ id: "P-1", name: planName, status: "ACTIVE", billing_cycles: [] }));
      return patchStatus === 204 ? new Response(null, { status: 204 }) : new Response('{"name":"UNPROCESSABLE_ENTITY"}', { status: patchStatus });
    }) as typeof fetch;
  };

  test.describe.configure({ mode: "serial" });
  test.beforeAll(() => {
    Object.assign(process.env, { PAYPAL_ENV: "sandbox", PAYPAL_CLIENT_ID: "id", PAYPAL_CLIENT_SECRET: "secret", PAYPAL_WEBHOOK_ID: "hook" });
  });
  test.afterAll(() => {
    globalThis.fetch = realFetch;
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  test("a different name: one JSON patch replacing /name, and nothing else", async () => {
    paypal("Gold membership");
    expect(await renamePlan("P-1", "Friend membership")).toBe(true);
    expect(sent).toEqual([
      { method: "GET", url: "https://api-m.sandbox.paypal.com/v1/billing/plans/P-1", body: undefined },
      {
        method: "PATCH",
        url: "https://api-m.sandbox.paypal.com/v1/billing/plans/P-1",
        body: [{ op: "replace", path: "/name", value: "Friend membership" }],
      },
    ]);
  });

  test("the same name: PayPal isn't changed", async () => {
    paypal("Friend membership");
    expect(await renamePlan("P-1", "Friend membership")).toBe(false);
    expect(sent.map((s) => s.method)).toEqual(["GET"]);
  });

  test("PayPal refusing the patch is thrown to the caller", async () => {
    paypal("Gold membership", 422);
    await expect(renamePlan("P-1", "Friend membership")).rejects.toMatchObject({ status: 422 });
  });
});
