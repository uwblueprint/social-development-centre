import "./db/serverOnly";
import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { feeFor, fillMissingFees, FEE_FILL_BUDGET_MS, FEE_FILL_LIMIT, type MissingFee } from "@/features/payments/fees";
import { listSubscriptionTransactions, type PayPalTransaction } from "@/features/payments/paypal";
import type { Database } from "@/lib/supabase/database.types";

/*
 * Unit tests (no PayPal, no database) for filling in fees PayPal never sent. PayPal's answers are written out from
 * its Subscriptions v1 reference ("List transactions for subscription"), not recorded from PayPal.
 */

const sale = (fields: Partial<MissingFee> = {}): MissingFee => ({
  paypal_transaction_id: "SALE-1",
  paypal_subscription_id: "I-1",
  amount_cents: 2500,
  currency: "CAD",
  paid_at: "2026-12-02T15:00:00Z",
  ...fields,
});

const money = (value: string, currency_code = "CAD") => ({ currency_code, value });
const txn = (fields: Partial<PayPalTransaction> = {}, amounts: Partial<PayPalTransaction["amount_with_breakdown"]> = {}): PayPalTransaction => ({
  id: "SALE-1",
  status: "COMPLETED",
  time: "2026-12-02T15:00:01Z",
  amount_with_breakdown: { gross_amount: money("25.00"), fee_amount: money("1.03"), net_amount: money("23.97"), ...amounts },
  ...fields,
});

test.describe("feeFor", () => {
  test("PayPal's record of this exact charge gives the fee", () => {
    expect(feeFor(sale(), [txn()])).toBe(103);
    expect(feeFor(sale(), [txn({ id: "OTHER" }), txn()])).toBe(103);
  });

  test("a fee PayPal writes as negative is the same fee", () => {
    expect(feeFor(sale(), [txn({}, { fee_amount: money("-1.03") })])).toBe(103);
  });

  test("a fee of zero is a fee", () => {
    expect(feeFor(sale(), [txn({}, { fee_amount: money("0.00"), net_amount: money("25.00") })])).toBe(0);
  });

  test("anything that isn't plainly this charge gives nothing", () => {
    expect(feeFor(sale(), []), "not listed").toBeNull();
    expect(feeFor(sale(), [txn({ id: "OTHER" })]), "another transaction").toBeNull();
    expect(feeFor(sale(), [txn(), txn()]), "listed twice").toBeNull();
    for (const status of ["PENDING", "REFUNDED", "PARTIALLY_REFUNDED", "DECLINED", "FAILED", undefined] as const) {
      expect(feeFor(sale(), [txn({ status })]), String(status)).toBeNull();
    }
    expect(feeFor(sale(), [txn({}, { gross_amount: money("50.00"), net_amount: money("48.97") })]), "another amount").toBeNull();
    expect(feeFor(sale({ currency: "USD" }), [txn()]), "another currency").toBeNull();
    expect(feeFor(sale(), [txn({}, { fee_amount: money("1.03", "USD") })]), "fee in another currency").toBeNull();
    expect(feeFor(sale(), [txn({}, { fee_amount: undefined })]), "no fee").toBeNull();
    expect(feeFor(sale(), [txn({}, { net_amount: undefined })]), "no net amount").toBeNull();
    expect(feeFor(sale(), [txn({}, { net_amount: money("24.00") })]), "fee and net don't add up").toBeNull();
    expect(feeFor(sale(), [txn({}, { fee_amount: money("") })]), "empty fee").toBeNull();
    expect(feeFor(sale(), [txn({}, { fee_amount: money("abc") })]), "not a number").toBeNull();
    expect(feeFor(sale(), [{ id: "SALE-1", status: "COMPLETED", time: "" } as unknown as PayPalTransaction]), "no amounts").toBeNull();
  });
});

type Rpc = { fn: string; args: Record<string, unknown> };

function fakeDb(queue: MissingFee[], options: { fail?: string; filled?: number } = {}) {
  const calls: Rpc[] = [];
  const client = {
    async rpc(fn: string, args: Record<string, unknown>) {
      calls.push({ fn, args });
      if (options.fail === fn) return { data: null, error: { message: `${fn} failed` } };
      if (fn === "payments_missing_fee") return { data: queue, error: null };
      if (fn === "fill_payment_fee") return { data: options.filled ?? 1, error: null };
      return { data: null, error: null };
    },
  };
  return { db: client as unknown as SupabaseClient<Database>, calls };
}

const quiet = async <T>(run: () => Promise<T>): Promise<T> => {
  const error = console.error;
  console.error = () => {};
  try {
    return await run();
  } finally {
    console.error = error;
  }
};
const later = () => Date.now() + 60_000;

test.describe("fillMissingFees", () => {
  test("asks PayPal about a day either side of the sale and stores the fee it confirms", async () => {
    const { db, calls } = fakeDb([sale()]);
    const asked: unknown[] = [];
    const done = await fillMissingFees(db, { listTransactions: async (...args) => (asked.push(args), [txn()]) }, later());
    expect(done).toEqual({ missing: 1, filled: 1 });
    expect(asked).toEqual([["I-1", new Date("2026-12-01T15:00:00Z"), new Date("2026-12-03T15:00:00Z"), 5000]]);
    expect(calls).toEqual([
      { fn: "payments_missing_fee", args: { p_limit: FEE_FILL_LIMIT } },
      { fn: "fill_payment_fee", args: { p_paypal_transaction_id: "SALE-1", p_gross_cents: 2500, p_fee_cents: 103, p_currency: "CAD" } },
    ]);
  });

  test("a sale PayPal doesn't confirm is written nowhere, only marked as asked about", async () => {
    const { db, calls } = fakeDb([sale(), sale({ paypal_transaction_id: "SALE-2" })]);
    const done = await fillMissingFees(db, { listTransactions: async () => [txn({ status: "PENDING" })] }, later());
    expect(done).toEqual({ missing: 2, filled: 0 });
    expect(calls.map((c) => c.fn)).toEqual(["payments_missing_fee", "mark_payment_fees_checked"]);
    expect(calls[1].args).toEqual({ p_paypal_transaction_ids: ["SALE-1", "SALE-2"] });
  });

  test("the database refusing the fee (amounts differ, or already filled) counts nothing", async () => {
    const { db, calls } = fakeDb([sale()], { filled: 0 });
    expect(await fillMissingFees(db, { listTransactions: async () => [txn()] }, later())).toEqual({ missing: 1, filled: 0 });
    expect(calls.at(-1)).toEqual({ fn: "mark_payment_fees_checked", args: { p_paypal_transaction_ids: ["SALE-1"] } });
  });

  test("never more than the limit in one run, whatever the database returns", async () => {
    const many = Array.from({ length: FEE_FILL_LIMIT + 5 }, (_, i) => sale({ paypal_transaction_id: `SALE-${i}` }));
    let asked = 0;
    const done = await fillMissingFees(fakeDb(many).db, { listTransactions: async () => (asked++, []) }, later());
    expect(asked).toBe(FEE_FILL_LIMIT);
    expect(done.missing).toBe(FEE_FILL_LIMIT);
  });

  test("PayPal failing stops the run without throwing; no fee is written, and that sale goes to the back of the queue", async () => {
    const { db, calls } = fakeDb([sale(), sale({ paypal_transaction_id: "SALE-2" })]);
    let asked = 0;
    const done = await quiet(() =>
      fillMissingFees(
        db,
        {
          listTransactions: async () => {
            asked++;
            throw Object.assign(new Error("PayPal GET failed"), { status: 503 });
          },
        },
        later(),
      ),
    );
    expect(done).toEqual({ missing: 2, filled: 0, error: "PayPal GET failed" });
    expect(asked).toBe(1);
    expect(calls.map((c) => c.fn)).toEqual(["payments_missing_fee", "mark_payment_fees_checked"]);
    expect(calls[1].args).toEqual({ p_paypal_transaction_ids: ["SALE-1"] });
  });

  test("PayPal never answering is the same: stopped, marked, nothing written", async () => {
    const { db, calls } = fakeDb([sale()]);
    const timedOut = Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
    const done = await quiet(() => fillMissingFees(db, { listTransactions: async () => Promise.reject(timedOut) }, later()));
    expect(done).toMatchObject({ missing: 1, filled: 0, error: timedOut.message });
    expect(calls.map((c) => c.fn)).toEqual(["payments_missing_fee", "mark_payment_fees_checked"]);
  });

  test("the whole step stops after its 20 seconds, whatever is left", async () => {
    const many = Array.from({ length: FEE_FILL_LIMIT }, (_, i) => sale({ paypal_transaction_id: `SALE-${i}` }));
    const realNow = Date.now;
    let clock = realNow();
    Date.now = () => clock;
    let asked = 0;
    try {
      const done = await fillMissingFees(fakeDb(many).db, { listTransactions: async () => (asked++, (clock += 4_000), []) }, clock + 60_000);
      expect(done).toEqual({ missing: FEE_FILL_LIMIT, filled: 0 });
    } finally {
      Date.now = realNow;
    }
    expect(asked).toBe(4);
  });

  test("a subscription PayPal doesn't know is skipped, and the next sale is still asked about", async () => {
    const { db, calls } = fakeDb([sale({ paypal_subscription_id: "I-GONE" }), sale({ paypal_transaction_id: "SALE-2" })]);
    const done = await fillMissingFees(
      db,
      {
        listTransactions: async (id) => {
          if (id === "I-GONE") throw Object.assign(new Error("not found"), { status: 404 });
          return [txn({ id: "SALE-2" })];
        },
      },
      later(),
    );
    expect(done).toEqual({ missing: 2, filled: 1 });
    expect(calls.map((c) => c.fn)).toEqual(["payments_missing_fee", "fill_payment_fee", "mark_payment_fees_checked"]);
    expect(calls[2].args).toEqual({ p_paypal_transaction_ids: ["SALE-1"] });
  });

  test("a database error stops it without throwing", async () => {
    let asked = 0;
    const deps = { listTransactions: async () => (asked++, [txn()]) };
    expect(await quiet(() => fillMissingFees(fakeDb([sale()], { fail: "payments_missing_fee" }).db, deps, later()))).toEqual({
      missing: 0,
      filled: 0,
      error: "payments_missing_fee failed",
    });
    expect(asked).toBe(0);
    expect(await quiet(() => fillMissingFees(fakeDb([sale()], { fail: "fill_payment_fee" }).db, deps, later()))).toMatchObject({ filled: 0, error: "fill_payment_fee failed" });
  });

  test("less than 20 seconds before the run's deadline: it doesn't start", async () => {
    let asked = 0;
    const { db, calls } = fakeDb([sale()]);
    const done = await fillMissingFees(db, { listTransactions: async () => (asked++, [txn()]) }, Date.now() + FEE_FILL_BUDGET_MS - 1000);
    expect(done).toEqual({ missing: 0, filled: 0 });
    expect(asked).toBe(0);
    expect(calls).toEqual([]);
  });
});

test.describe("listSubscriptionTransactions", () => {
  const NAMES = ["PAYPAL_ENV", "PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "PAYPAL_WEBHOOK_ID"] as const;
  const saved = NAMES.map((name) => [name, process.env[name]] as const);
  const realFetch = globalThis.fetch;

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

  test("one GET with both times, and an empty answer is an empty list", async () => {
    const sent: { method: string; url: string }[] = [];
    const signals: boolean[] = [];
    let answer = JSON.stringify({ transactions: [txn()] });
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      signals.push(init?.signal instanceof AbortSignal);
      if (url.endsWith("/v1/oauth2/token")) return new Response(JSON.stringify({ access_token: "token", expires_in: 3600 }));
      sent.push({ method: init?.method ?? "GET", url });
      return new Response(answer);
    }) as typeof fetch;

    const from = new Date("2026-12-01T15:00:00Z");
    const to = new Date("2026-12-03T15:00:00Z");
    expect(await listSubscriptionTransactions("I-1", from, to)).toEqual([txn()]);
    expect(sent).toEqual([
      {
        method: "GET",
        url: "https://api-m.sandbox.paypal.com/v1/billing/subscriptions/I-1/transactions?start_time=2026-12-01T15%3A00%3A00.000Z&end_time=2026-12-03T15%3A00%3A00.000Z",
      },
    ]);
    expect(signals.every((s) => !s), "no time limit unless asked for").toBe(true);
    answer = JSON.stringify({ total_items: 0 });
    signals.length = 0;
    expect(await listSubscriptionTransactions("I-1", from, to, 5000)).toEqual([]);
    expect(signals, "a time limit on the request when asked for").toEqual([true]);
  });
});
