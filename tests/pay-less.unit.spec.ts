import "./db/serverOnly";
import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { shownOffer } from "@/features/cancel-membership/payLess";
import { applyTierChange, type Sale } from "@/features/payments/money";
import type { Database } from "@/lib/supabase/database.types";

/* Unit tests (no browser, PayPal or database) for "Pay less instead": the sale that makes a tier change, and what the page shows. */

type Sub = Database["public"]["Tables"]["subscriptions"]["Row"];

const sub = (fields: Partial<Sub> = {}) =>
  ({ id: "sub-1", person_id: "person-1", status: "active", tier_id: "gold", paypal_plan_id: "P-GOLD", expected_amount_cents: 5000, ...fields }) as Sub;

const sale = (total: string, currency = "CAD"): Sale => ({ id: "SALE-1", amount: { total, currency }, billing_agreement_id: "I-1", create_time: "2027-04-15T10:00:00Z" });

function fakeDb(rpc: { data: boolean | null; error: { code: string; message: string } | null }, reread: Sub | null = null) {
  const calls: unknown[] = [];
  const db = {
    async rpc(fn: string, args: unknown) {
      calls.push([fn, args]);
      return rpc;
    },
    from(table: string) {
      calls.push(["read", table]);
      return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: reread, error: null }) }) }) };
    },
  };
  return { db: db as unknown as SupabaseClient<Database>, calls };
}

test("a sale for the amount they asked to pay moves the subscription, and the sale is recorded on the new tier", async () => {
  const moved = sub({ tier_id: "silver", paypal_plan_id: "P-SILVER", expected_amount_cents: 2500 });
  const { db, calls } = fakeDb({ data: true, error: null }, moved);
  expect(await applyTierChange(db, sale("25.00"), sub())).toEqual(moved);
  expect(calls[0]).toEqual(["apply_tier_change", { p_subscription_id: "sub-1", p_amount_cents: 2500, p_currency: "CAD" }]);
});

test("any other sale leaves the subscription as it was", async () => {
  const { db, calls } = fakeDb({ data: false, error: null });
  const before = sub();
  expect(await applyTierChange(db, sale("50.00"), before)).toBe(before);
  expect(calls).toHaveLength(1);
});

test("a cancelled subscription, or a sale with no amount, is never asked about", async () => {
  const { db, calls } = fakeDb({ data: true, error: null });
  const cancelled = sub({ status: "cancelled" });
  expect(await applyTierChange(db, sale("25.00"), cancelled)).toBe(cancelled);
  expect(await applyTierChange(db, sale("not money"), sub())).toMatchObject({ tier_id: "gold" });
  expect(calls).toHaveLength(0);
});

test("a database without the function yet still records the sale", async () => {
  for (const code of ["PGRST202", "42883"]) {
    const { db } = fakeDb({ data: null, error: { code, message: "missing" } });
    const before = sub();
    expect(await applyTierChange(db, sale("25.00"), before)).toBe(before);
  }
});

test("any other database error is thrown, so PayPal sends the sale again", async () => {
  const { db } = fakeDb({ data: null, error: { code: "57014", message: "timeout" } });
  await expect(applyTierChange(db, sale("25.00"), sub())).rejects.toMatchObject({ code: "57014" });
});

test("the page shows prices, the renewal date and days left in Waterloo Region's calendar", () => {
  const stored = {
    paypal_subscription_id: "I-1",
    renews_at: "2027-04-16T03:30:00Z",
    current: { name: "Gold", price_cad: 50 },
    lower: { tier_id: "t-silver", name: "Silver", price_cad: 25 },
    switched: null,
    pending_plan_id: null,
  };
  expect(shownOffer(stored, new Date("2027-03-26T12:00:00Z"))).toEqual({
    current: { name: "Gold", price: "$50" },
    lower: { id: "t-silver", name: "Silver", price: "$25" },
    switched: null,
    renewsOn: "April 15, 2027",
    daysLeft: 20,
  });
  const switched = shownOffer({ ...stored, lower: null, switched: { name: "Silver", amount_cents: 2500 } }, new Date("2027-04-15T12:00:00Z"));
  expect(switched).toMatchObject({ lower: null, switched: { name: "Silver", price: "$25" }, daysLeft: 0 });
});
