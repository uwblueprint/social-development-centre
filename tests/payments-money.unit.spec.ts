import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { planSale, recordMoneyBack, recordSale, type Refund, type Sale } from "@/features/payments/money";
import { chargesExactly, findOrMakePlan } from "@/features/payments/planChoice";
import type { Database } from "@/lib/supabase/database.types";

/*
 * Unit tests (no browser, no PayPal, no database) for how the webhook records money and how plans are chosen. The
 * "as today" tests compare against the rows the webhook wrote before gifted memberships (src/features/payments/
 * webhook.ts on main), written out below: a sale or refund that isn't a gift must be recorded exactly as before.
 */

type Sub = Database["public"]["Tables"]["subscriptions"]["Row"];
type Call = { op: string; table?: string; args?: unknown; opts?: unknown; filters?: [string, string, unknown][] };

function fakeDb(selectRows: Record<string, unknown>[] = [], fail?: string) {
  const calls: Call[] = [];
  const result = (op: string) => ({ data: op === "select" ? selectRows : null, error: fail === op ? { message: `${op} failed` } : null });
  const chain = (call: Call) => {
    const c = {
      eq: (col: string, v: unknown) => (call.filters!.push(["eq", col, v]), c),
      is: (col: string, v: unknown) => (call.filters!.push(["is", col, v]), c),
      in: (col: string, v: unknown) => (call.filters!.push(["in", col, v]), c),
      match: (v: unknown) => (call.filters!.push(["match", "", v]), c),
      maybeSingle: async () => ({ data: selectRows[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(result(call.op)).then(ok, bad),
    };
    return c;
  };
  const client = {
    from(table: string) {
      return {
        upsert(args: unknown, opts: unknown) {
          calls.push({ op: "upsert", table, args, opts });
          return Promise.resolve(result("upsert"));
        },
        update(args: unknown) {
          const call: Call = { op: "update", table, args, filters: [] };
          calls.push(call);
          return chain(call);
        },
        select(args: unknown) {
          const call: Call = { op: "select", table, args, filters: [] };
          calls.push(call);
          return chain(call);
        },
      };
    },
    async rpc(fn: string, args: unknown) {
      calls.push({ op: "rpc", table: fn, args });
      return result("rpc");
    },
  };
  return { db: client as unknown as SupabaseClient<Database>, calls };
}

function subscription(fields: Partial<Sub> = {}): Sub {
  return {
    id: "sub-1",
    person_id: "person-1",
    paypal_subscription_id: "I-1",
    paypal_plan_id: "P-1",
    status: "active",
    tier_id: "tier-25",
    failed_attempts: 0,
    last_failed_at: null,
    next_billing_at: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    cancelled_at: null,
    cancelled_by: null,
    cancel_at: null,
    update_token: "t",
    gifts_membership: false,
    expected_amount_cents: null,
    ...fields,
  };
}

const sale = (total: string, currency = "CAD", fee: string | null = "1.75"): Sale => ({
  id: "SALE-1",
  amount: { total, currency },
  ...(fee ? { transaction_fee: { value: fee, currency } } : {}),
  billing_agreement_id: "I-1",
  create_time: "2026-12-02T15:00:00Z",
});

/** The row today's saleCompleted upserts. */
const todaysSaleRow = (s: Sale, sub: Sub | null, cents: number, fee: number | null) => ({
  person_id: sub?.person_id ?? null,
  subscription_id: sub?.id ?? null,
  tier_id: sub?.tier_id ?? null,
  kind: "payment",
  amount_cents: cents,
  fee_cents: fee,
  currency: s.amount.currency,
  paid_at: s.create_time,
  paypal_transaction_id: s.id,
});
const NEW_KEY = { onConflict: "paypal_transaction_id,kind", ignoreDuplicates: true };
const todaysBackfill = (fee: number) => ({
  op: "update",
  table: "payments",
  args: { fee_cents: fee },
  filters: [
    ["eq", "paypal_transaction_id", "SALE-1"],
    ["eq", "kind", "payment"],
    ["is", "fee_cents", null],
  ],
});

test.describe("a sale that isn't a gift is recorded as today", () => {
  test("a renewal of a subscription from before gifts (no expected amount)", async () => {
    const { db, calls } = fakeDb();
    const sub = subscription();
    await recordSale(db, sale("25.00"), sub);
    expect(calls).toEqual([{ op: "upsert", table: "payments", args: todaysSaleRow(sale("25.00"), sub, 2500, 175), opts: NEW_KEY }, todaysBackfill(175)]);
  });

  test("no expected amount is never a mismatch, whatever was charged", async () => {
    const { db, calls } = fakeDb();
    const sub = subscription();
    await recordSale(db, sale("99.99", "USD"), sub);
    expect(calls[0].args).toEqual(todaysSaleRow(sale("99.99", "USD"), sub, 9999, 175));
  });

  test("a new join without the gift, charged what it expects", async () => {
    const { db, calls } = fakeDb();
    const sub = subscription({ expected_amount_cents: 2500 });
    await recordSale(db, sale("25.00"), sub);
    expect(calls).toEqual([{ op: "upsert", table: "payments", args: todaysSaleRow(sale("25.00"), sub, 2500, 175), opts: NEW_KEY }, todaysBackfill(175)]);
  });

  test("no fee yet: no back-fill, as today", async () => {
    const { db, calls } = fakeDb();
    const sub = subscription();
    await recordSale(db, sale("25.00", "CAD", null), sub);
    expect(calls).toEqual([{ op: "upsert", table: "payments", args: todaysSaleRow(sale("25.00"), sub, 2500, null), opts: NEW_KEY }]);
  });

  test("a sale for a subscription we don't know", async () => {
    const { db, calls } = fakeDb();
    await recordSale(db, sale("10.00"), null);
    expect(calls[0].args).toEqual(todaysSaleRow(sale("10.00"), null, 1000, 175));
  });

  test("a database error is thrown, so PayPal retries", async () => {
    const { db } = fakeDb([], "upsert");
    await expect(recordSale(db, sale("25.00"), subscription())).rejects.toBeTruthy();
  });
});

test.describe("amount checks", () => {
  test("a join without the gift charged something else: one row, flagged", async () => {
    const { db, calls } = fakeDb();
    const sub = subscription({ expected_amount_cents: 2500 });
    await recordSale(db, sale("30.00"), sub);
    expect(calls[0].args).toEqual({ ...todaysSaleRow(sale("30.00"), sub, 3000, 175), needs_review: true });
  });

  test("a gift join charged the plain price: one row, unsplit, flagged", async () => {
    const { db, calls } = fakeDb();
    const sub = subscription({ gifts_membership: true, expected_amount_cents: 5000 });
    await recordSale(db, sale("25.00"), sub);
    expect(calls.filter((c) => c.op === "rpc")).toEqual([]);
    expect(calls[0].args).toEqual({ ...todaysSaleRow(sale("25.00"), sub, 2500, 175), needs_review: true });
  });

  test("a gift join charged in another currency: one row, flagged", async () => {
    const { db, calls } = fakeDb();
    const sub = subscription({ gifts_membership: true, expected_amount_cents: 5000 });
    await recordSale(db, sale("50.00", "USD"), sub);
    expect(calls[0]).toMatchObject({ op: "upsert", args: { amount_cents: 5000, currency: "USD", needs_review: true } });
  });

  test("planSale", () => {
    expect(planSale(null, 100, "CAD")).toEqual({ split: false, needsReview: false });
    expect(planSale({ gifts_membership: false, expected_amount_cents: null }, 100, "USD")).toEqual({ split: false, needsReview: false });
    expect(planSale({ gifts_membership: true, expected_amount_cents: 5000 }, 5000, "CAD")).toEqual({ split: true });
    expect(planSale({ gifts_membership: true, expected_amount_cents: 5000 }, 5001, "CAD")).toEqual({ split: false, needsReview: true });
  });
});

test.describe("gift sales", () => {
  test("exactly what it expects in CAD: one call to record_gift_sale, nothing else", async () => {
    const { db, calls } = fakeDb();
    const sub = subscription({ gifts_membership: true, expected_amount_cents: 5000 });
    await recordSale(db, sale("50.00"), sub);
    expect(calls).toEqual([
      {
        op: "rpc",
        table: "record_gift_sale",
        args: {
          p_subscription_id: "sub-1",
          p_paypal_transaction_id: "SALE-1",
          p_amount_cents: 5000,
          p_fee_cents: 175,
          p_currency: "CAD",
          p_paid_at: "2026-12-02T15:00:00Z",
        },
      },
    ]);
  });

  test("a failed split is thrown, so PayPal retries", async () => {
    const { db } = fakeDb([], "rpc");
    await expect(recordSale(db, sale("50.00"), subscription({ gifts_membership: true, expected_amount_cents: 5000 }))).rejects.toBeTruthy();
  });
});

test.describe("refunds and chargebacks", () => {
  const refund: Refund = { id: "REF-1", sale_id: "SALE-1", amount: { total: "25.00", currency: "CAD" }, create_time: "2026-12-03T00:00:00Z" };
  const todaysRefundRow = (orig: { person_id: string | null; subscription_id: string | null; tier_id: string | null } | null, kind: string) => ({
    person_id: orig?.person_id ?? null,
    subscription_id: orig?.subscription_id ?? null,
    tier_id: orig?.tier_id ?? null,
    kind,
    amount_cents: -2500,
    currency: "CAD",
    paid_at: refund.create_time,
    paypal_transaction_id: "REF-1",
  });

  test("of a sale that isn't a gift: one row on the sale's member and tier, as today", async () => {
    const orig = { person_id: "person-1", subscription_id: "sub-1", tier_id: "tier-25", kind: "payment" };
    for (const kind of ["refund", "reversal"] as const) {
      const { db, calls } = fakeDb([orig]);
      await recordMoneyBack(db, refund, kind);
      expect(calls.filter((c) => c.op === "upsert")).toEqual([{ op: "upsert", table: "payments", args: todaysRefundRow(orig, kind), opts: NEW_KEY }]);
      expect(calls.filter((c) => c.op === "rpc")).toEqual([]);
    }
  });

  test("before its sale: one row with nobody, as today", async () => {
    const { db, calls } = fakeDb([]);
    await recordMoneyBack(db, refund, "refund");
    expect(calls.filter((c) => c.op === "upsert")[0].args).toEqual(todaysRefundRow(null, "refund"));
  });

  test("of a gift sale: split by record_gift_money_back", async () => {
    const { db, calls } = fakeDb([
      { person_id: "person-1", subscription_id: "sub-1", tier_id: "tier-25", kind: "payment" },
      { person_id: "person-1", subscription_id: "sub-1", tier_id: null, kind: "gift" },
    ]);
    await recordMoneyBack(db, { ...refund, amount: { total: "50.00", currency: "CAD" } }, "reversal");
    expect(calls.filter((c) => c.op !== "select")).toEqual([
      {
        op: "rpc",
        table: "record_gift_money_back",
        args: { p_paypal_transaction_id: "REF-1", p_sale_id: "SALE-1", p_kind: "reversal", p_amount_cents: -5000, p_currency: "CAD", p_paid_at: refund.create_time },
      },
    ]);
  });
});

test.describe("plans", () => {
  const tier = { id: "tier-25", name: "Supporter", price_cad: 25 };

  test("a plan already saved is used, without PayPal", async () => {
    const { db, calls } = fakeDb([{ paypal_plan_id: "P-SAVED" }]);
    const made: unknown[] = [];
    const id = await findOrMakePlan(db, tier, false, { live: false, createYearlyPlan: async (i) => (made.push(i), "P-NEW") });
    expect(id).toBe("P-SAVED");
    expect(made).toEqual([]);
    expect(calls[0].filters).toEqual([["match", "", { tier_id: "tier-25", price_cad: 25, live: false, includes_gift: false }]]);
  });

  test("a new plain plan is made exactly as today: same name, price and request id", async () => {
    const { db, calls } = fakeDb([]);
    const made: unknown[] = [];
    await findOrMakePlan(db, tier, false, { live: true, createYearlyPlan: async (i) => (made.push(i), "P-NEW") });
    expect(made).toEqual([{ name: "Supporter membership", priceCad: 25, requestId: "plan-tier-25-25" }]);
    expect(calls.find((c) => c.op === "upsert")).toMatchObject({
      args: { tier_id: "tier-25", price_cad: 25, live: true, paypal_plan_id: "P-NEW", includes_gift: false },
      opts: { onConflict: "tier_id,price_cad,live,includes_gift", ignoreDuplicates: true },
    });
  });

  test("a gift plan charges exactly twice the price, with its own request id", async () => {
    const { db, calls } = fakeDb([]);
    const made: unknown[] = [];
    await findOrMakePlan(db, tier, true, { live: false, createYearlyPlan: async (i) => (made.push(i), "P-GIFT") });
    expect(made).toEqual([{ name: "Supporter membership", priceCad: 50, requestId: "plan-tier-25-25-gift" }]);
    expect(calls.find((c) => c.op === "upsert")).toMatchObject({ args: { price_cad: 25, includes_gift: true, paypal_plan_id: "P-GIFT" } });
  });

  test("PayPal's plan must charge exactly that amount, yearly, in CAD", () => {
    const plan = (value: string, unit: "YEAR" | "MONTH" = "YEAR", currency = "CAD") => ({
      status: "ACTIVE" as const,
      billing_cycles: [{ tenure_type: "REGULAR" as const, frequency: { interval_unit: unit, interval_count: 1 }, pricing_scheme: { fixed_price: { value, currency_code: currency } } }],
    });
    expect(chargesExactly(plan("50"), 5000)).toBe(true);
    expect(chargesExactly(plan("50.00"), 5000)).toBe(true);
    expect(chargesExactly(plan("25"), 5000)).toBe(false);
    expect(chargesExactly(plan("50", "MONTH"), 5000)).toBe(false);
    expect(chargesExactly(plan("50", "YEAR", "USD"), 5000)).toBe(false);
    expect(chargesExactly({ ...plan("50"), status: "INACTIVE" }, 5000)).toBe(false);
  });
});
