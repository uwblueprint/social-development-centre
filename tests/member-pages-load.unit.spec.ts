import "./db/serverOnly";
import { expect, test } from "@playwright/test";
import { loadJoined } from "../src/features/join/complete";
import { readJoinPage } from "../src/features/join-page/queries";
import { lookUpReferrer } from "../src/features/referrals/load";

/*
 * Unit tests (no browser, no database): the public pages' loaders tell a read that failed from a read that
 * found nothing, so an outage never looks like "no such payment" or "this link doesn't work".
 */

const KEYS = { NEXT_PUBLIC_SUPABASE_URL: "http://supabase.invalid", SUPABASE_SECRET_KEY: "test-key" };
const saved = Object.keys(KEYS).map((k) => [k, process.env[k]] as const);
const realFetch = globalThis.fetch;
const quiet = console.error;

test.beforeAll(() => {
  Object.assign(process.env, KEYS);
  console.error = () => {};
});
test.afterAll(() => {
  for (const [k, v] of saved) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  console.error = quiet;
});
test.afterEach(() => {
  globalThis.fetch = realFetch;
});

type Reply = unknown[] | number | "down";
/** Answers each table's read: rows, an HTTP status, or "down" for a database that can't be reached. */
function database(tables: Record<string, Reply>) {
  const asked: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const table = new URL(String(input instanceof Request ? input.url : input)).pathname.split("/").pop() ?? "";
    asked.push(table);
    const reply = tables[table] ?? [];
    if (reply === "down") throw new TypeError("fetch failed");
    if (typeof reply === "number") return Response.json({ message: "unavailable" }, { status: reply });
    return Response.json(reply);
  }) as typeof fetch;
  return asked;
}

const SUBSCRIPTION = {
  status: "active",
  tier_id: "22222222-2222-4222-8222-222222222222",
  next_billing_at: "2027-12-03T00:00:00Z",
  created_at: "2026-12-03T00:00:00Z",
  person_id: "33333333-3333-4333-8333-333333333333",
  gifts_membership: false,
  expected_amount_cents: null,
};

test.describe("the thank-you page's loader (loadJoined)", () => {
  test("a database that can't be reached is a failed read, never 'no such payment'", async () => {
    database({ subscriptions: "down" });
    expect(await loadJoined("I-ABC123DEF456")).toEqual({ status: "failed" });
  });

  test("a database error is a failed read", async () => {
    database({ subscriptions: 503 });
    expect(await loadJoined("I-ABC123DEF456")).toEqual({ status: "failed" });
  });

  test("a read that finds no subscription is 'none'", async () => {
    database({ subscriptions: [] });
    expect(await loadJoined("I-ABC123DEF456")).toEqual({ status: "none" });
  });

  test("a cancelled subscription is 'none'", async () => {
    database({ subscriptions: [{ ...SUBSCRIPTION, status: "cancelled" }] });
    expect(await loadJoined("I-ABC123DEF456")).toEqual({ status: "none" });
  });

  test("an id that isn't PayPal's is 'none' without asking the database", async () => {
    const asked = database({ subscriptions: "down" });
    expect(await loadJoined("not-an-id")).toEqual({ status: "none" });
    expect(asked).toEqual([]);
  });

  test("an active subscription is found with its stored tier", async () => {
    database({
      subscriptions: [SUBSCRIPTION],
      tiers: [{ name: "Silver", price_cad: 25 }],
      memberships: [{ joined_at: "2026-11-01T00:00:00Z" }],
    });
    expect(await loadJoined("I-ABC123DEF456")).toEqual({
      status: "found",
      joined: {
        active: true,
        tierId: SUBSCRIPTION.tier_id,
        tier: { name: "Silver", price: 25 },
        gift: false,
        joinedAt: "2026-11-01T00:00:00Z",
        renewsAt: SUBSCRIPTION.next_billing_at,
      },
    });
  });

  test("a tier or membership that can't be read is a failed read, not a page with a guessed tier", async () => {
    database({ subscriptions: [SUBSCRIPTION], tiers: 503, memberships: [{ joined_at: "2026-11-01T00:00:00Z" }] });
    expect(await loadJoined("I-ABC123DEF456")).toEqual({ status: "failed" });
    database({ subscriptions: [SUBSCRIPTION], tiers: [{ name: "Silver", price_cad: 25 }], memberships: "down" });
    expect(await loadJoined("I-ABC123DEF456")).toEqual({ status: "failed" });
  });
});

test.describe("the join page's loader (readJoinPage)", () => {
  const client = (reply: { data: unknown; error: { message: string } | null } | "down") =>
    ({ rpc: async () => (reply === "down" ? Promise.reject(new TypeError("fetch failed")) : reply) }) as unknown as Parameters<typeof readJoinPage>[0];

  test("a read that fails is an error, so the page never offers placeholder tiers", async () => {
    expect(await readJoinPage(client("down"))).toEqual({ status: "error" });
    expect(await readJoinPage(client({ data: null, error: { message: "TypeError: fetch failed" } }))).toEqual({ status: "error" });
  });

  test("a read that works returns the published tiers", async () => {
    const result = await readJoinPage(
      client({ data: { content: null, published_at: null, tiers: [{ id: "t1", name: "Bronze", price_cad: 10 }], version: "v1" }, error: null }),
    );
    expect(result.status).toBe("ok");
    expect(result.status === "ok" && result.data.tiers).toEqual([{ id: "t1", name: "Bronze", price: 10 }]);
  });
});

test.describe("the refer page's loader (lookUpReferrer)", () => {
  const TOKEN = "11111111-1111-4111-8111-111111111111";
  type Result = { data: { first_name: string }[] | null; error: { message: string } | null };
  const connect = (reply: Result | "down") => async () =>
    ({ rpc: async () => (reply === "down" ? Promise.reject(new TypeError("fetch failed")) : reply) }) as never;

  test("a read that fails is 'unread', never 'this link doesn't work'", async () => {
    expect(await lookUpReferrer(TOKEN, connect("down"))).toEqual({ status: "unread" });
    expect(await lookUpReferrer(TOKEN, connect({ data: null, error: { message: "TypeError: fetch failed" } }))).toEqual({ status: "unread" });
    expect(await lookUpReferrer(TOKEN, () => Promise.reject(new Error("no connection")))).toEqual({ status: "unread" });
  });

  test("a read that finds no member is 'unknown'", async () => {
    expect(await lookUpReferrer(TOKEN, connect({ data: [], error: null }))).toEqual({ status: "unknown" });
  });

  test("a token that isn't one is 'unknown' without asking the database", async () => {
    expect(await lookUpReferrer(null, () => Promise.reject(new Error("asked")))).toEqual({ status: "unknown" });
  });

  test("a member's token is found with their first name", async () => {
    expect(await lookUpReferrer(TOKEN, connect({ data: [{ first_name: "Dan" }], error: null }))).toEqual({ status: "found", firstName: "Dan" });
  });
});
