import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { expireMemberships, expiryIsOff, EXPIRY_LIMIT, EXPIRY_NEEDS_MS } from "@/features/members/expire";
import type { Database } from "@/lib/supabase/database.types";

/* Unit tests (no database) for the daily run's expiry step. The rules themselves are in supabase/tests/membership_expiry.test.sql. */

type Answer = { data: number | null; error: { message: string } | null };

function fakeDb(answer: () => Answer | Promise<Answer>) {
  const calls: { fn: string; args: unknown; signal?: AbortSignal }[] = [];
  const db = {
    rpc(fn: string, args: unknown) {
      const call: (typeof calls)[number] = { fn, args };
      calls.push(call);
      return {
        abortSignal(signal: AbortSignal) {
          call.signal = signal;
          return Promise.resolve().then(answer);
        },
      };
    },
  };
  return { db: db as unknown as SupabaseClient<Database>, calls };
}

const NOW = 1_000_000;
const now = () => NOW;
const plenty = NOW + 30_000;

test.describe("expireMemberships", () => {
  test.beforeEach(() => {
    delete process.env.MEMBERSHIP_EXPIRY;
  });
  test.afterAll(() => {
    delete process.env.MEMBERSHIP_EXPIRY;
  });

  test("asks the database once, with the cap, and answers with its count", async () => {
    const { db, calls } = fakeDb(() => ({ data: 3, error: null }));
    expect(await expireMemberships(db, plenty, now)).toEqual({ expired: 3 });
    expect(calls.map((c) => [c.fn, c.args])).toEqual([["expire_memberships", { p_limit: EXPIRY_LIMIT }]]);
    expect(EXPIRY_LIMIT).toBe(200);
    expect(calls[0].signal, "the call can't outlast the run").toBeInstanceOf(AbortSignal);
  });

  test("no count is none", async () => {
    const { db } = fakeDb(() => ({ data: null, error: null }));
    expect(await expireMemberships(db, plenty, now)).toEqual({ expired: 0 });
  });

  test("doesn't start without time left", async () => {
    const { db, calls } = fakeDb(() => ({ data: 3, error: null }));
    expect(await expireMemberships(db, NOW + EXPIRY_NEEDS_MS - 1, now)).toEqual({ expired: 0, skipped: "no_time" });
    expect(await expireMemberships(db, NOW - 5_000, now)).toEqual({ expired: 0, skipped: "no_time" });
    expect(calls).toEqual([]);
    expect(await expireMemberships(db, NOW + EXPIRY_NEEDS_MS, now)).toEqual({ expired: 3 });
    expect(calls).toHaveLength(1);
  });

  test("MEMBERSHIP_EXPIRY=off skips it", async () => {
    const { db, calls } = fakeDb(() => ({ data: 3, error: null }));
    for (const value of ["off", "OFF", " off ", "0", "false", "no"]) {
      process.env.MEMBERSHIP_EXPIRY = value;
      expect(await expireMemberships(db, plenty, now), value).toEqual({ expired: 0, skipped: "off" });
    }
    expect(calls).toEqual([]);
  });

  test("on by default, and for any other value", async () => {
    expect(expiryIsOff(undefined)).toBe(false);
    for (const value of ["", "on", "1", "true", "offf"]) {
      const { db, calls } = fakeDb(() => ({ data: 1, error: null }));
      process.env.MEMBERSHIP_EXPIRY = value;
      expect(await expireMemberships(db, plenty, now), value).toEqual({ expired: 1 });
      expect(calls).toHaveLength(1);
    }
  });

  test("a database error is answered, not thrown", async () => {
    const { db } = fakeDb(() => ({ data: null, error: { message: "deadlock detected" } }));
    expect(await expireMemberships(db, plenty, now)).toEqual({ expired: 0, error: "deadlock detected" });
  });

  test("a call that throws is answered, not thrown", async () => {
    const thrown = fakeDb(() => {
      throw new Error("fetch failed");
    });
    expect(await expireMemberships(thrown.db, plenty, now)).toEqual({ expired: 0, error: "fetch failed" });
    const rejected = fakeDb(() => Promise.reject("gone"));
    expect(await expireMemberships(rejected.db, plenty, now)).toEqual({ expired: 0, error: "gone" });
    const broken = { rpc: () => { throw new TypeError("no client"); } } as unknown as SupabaseClient<Database>;
    expect(await expireMemberships(broken, plenty, now)).toEqual({ expired: 0, error: "no client" });
  });
});
