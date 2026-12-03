import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * How the PayPal webhook records money (webhook.ts calls these). Kept apart from the webhook, which is server only, so
 * the decisions can be tested with a stand-in database (tests/payments-money.unit.spec.ts).
 *
 * A sale is one `payment` row, as it always was, unless its subscription gifts a membership and the sale is exactly
 * what the subscription expects in CAD: then record_gift_sale writes it as two rows, `payment` and `gift`. A sale
 * that isn't what the subscription expects is one row with needs_review set; a subscription that expects nothing
 * (every one from before gifts) is never checked.
 */

type Db = SupabaseClient<Database>;
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];

export interface Sale {
  id: string;
  amount: { total: string; currency: string };
  transaction_fee?: { value: string; currency: string };
  billing_agreement_id?: string;
  create_time: string;
}

export interface Refund {
  id: string;
  sale_id?: string;
  amount: { total: string; currency: string };
  create_time: string;
}

/** PayPal money amounts are decimal strings ("25.00"). */
export function toCents(value: string | undefined): number | null {
  if (value === undefined) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}

export type SalePlan = { split: false; needsReview: boolean } | { split: true };

/** Whether a sale is split into payment and gift rows, kept whole, or kept whole and flagged. */
export function planSale(
  subscription: Pick<SubscriptionRow, "gifts_membership" | "expected_amount_cents"> | null,
  amountCents: number,
  currency: string,
): SalePlan {
  const expected = subscription?.expected_amount_cents ?? null;
  if (expected === null) return { split: false, needsReview: false };
  const matches = amountCents === expected && currency === "CAD";
  if (!matches) return { split: false, needsReview: true };
  return subscription?.gifts_membership ? { split: true } : { split: false, needsReview: false };
}

/** A sale for the amount of a tier change asked for on the cancel page makes the change (apply_tier_change). */
export async function applyTierChange(db: Db, sale: Sale, subscription: SubscriptionRow): Promise<SubscriptionRow> {
  const amount = toCents(sale.amount.total);
  if (amount === null || subscription.status === "cancelled") return subscription;
  const applied = await db.rpc("apply_tier_change", {
    p_subscription_id: subscription.id,
    p_amount_cents: amount,
    p_currency: sale.amount.currency,
  });
  if (applied.error) {
    if (applied.error.code === "PGRST202" || applied.error.code === "42883") {
      console.error("[paypal] apply_tier_change is missing; sale recorded without it");
      return subscription;
    }
    throw applied.error;
  }
  if (applied.data !== true) return subscription;
  const { data, error } = await db.from("subscriptions").select("*").eq("id", subscription.id).maybeSingle();
  if (error) throw error;
  return data ?? subscription;
}

/** Records a completed sale. Throws on any database error, so the webhook answers 500 and PayPal retries. */
export async function recordSale(db: Db, sale: Sale, subscription: SubscriptionRow | null): Promise<void> {
  const amount = toCents(sale.amount.total);
  if (amount === null) throw new Error(`Sale ${sale.id} has no amount`);
  const fee = toCents(sale.transaction_fee?.value);
  const plan = planSale(subscription, amount, sale.amount.currency);

  if (plan.split && subscription) {
    const { error } = await db.rpc("record_gift_sale", {
      p_subscription_id: subscription.id,
      p_paypal_transaction_id: sale.id,
      p_amount_cents: amount,
      p_fee_cents: fee,
      p_currency: sale.amount.currency,
      p_paid_at: sale.create_time,
    });
    if (error) throw error;
    return;
  }

  const { error } = await db.from("payments").upsert(
    {
      person_id: subscription?.person_id ?? null,
      subscription_id: subscription?.id ?? null,
      tier_id: subscription?.tier_id ?? null,
      kind: "payment",
      amount_cents: amount,
      fee_cents: fee,
      currency: sale.amount.currency,
      paid_at: sale.create_time,
      paypal_transaction_id: sale.id,
      ...(!plan.split && plan.needsReview ? { needs_review: true } : {}),
    },
    { onConflict: "paypal_transaction_id,kind", ignoreDuplicates: true },
  );
  if (error) throw error;
  // A later delivery of the same sale can carry the fee the first one lacked. Never overwrites a fee.
  if (fee !== null) {
    const backfill = await db
      .from("payments")
      .update({ fee_cents: fee })
      .eq("paypal_transaction_id", sale.id)
      .eq("kind", "payment")
      .is("fee_cents", null);
    if (backfill.error) throw backfill.error;
  }
}

/**
 * A refund (from SDC) or a reversal (a chargeback): negative, on the same member as the sale. A sale that was split
 * into payment and gift rows is given back split the same way (record_gift_money_back); anything else is one row.
 */
export async function recordMoneyBack(db: Db, refund: Refund, kind: "refund" | "reversal"): Promise<void> {
  const cents = toCents(refund.amount.total);
  if (cents === null) throw new Error(`${kind} ${refund.id} has no amount`);

  let original: { person_id: string | null; subscription_id: string | null; tier_id: string | null } | null = null;
  if (refund.sale_id) {
    const { data, error } = await db
      .from("payments")
      .select("person_id, subscription_id, tier_id, kind")
      .eq("paypal_transaction_id", refund.sale_id)
      .in("kind", ["payment", "gift"]);
    if (error) throw error;
    const rows = data ?? [];
    if (rows.some((r) => r.kind === "gift") && rows.some((r) => r.kind === "payment")) {
      const split = await db.rpc("record_gift_money_back", {
        p_paypal_transaction_id: refund.id,
        p_sale_id: refund.sale_id,
        p_kind: kind,
        p_amount_cents: -Math.abs(cents),
        p_currency: refund.amount.currency,
        p_paid_at: refund.create_time,
      });
      if (split.error) throw split.error;
      return;
    }
    const row = rows.find((r) => r.kind === "payment") ?? null;
    original = row ? { person_id: row.person_id, subscription_id: row.subscription_id, tier_id: row.tier_id } : null;
  }

  const { error } = await db.from("payments").upsert(
    {
      person_id: original?.person_id ?? null,
      subscription_id: original?.subscription_id ?? null,
      tier_id: original?.tier_id ?? null,
      kind,
      amount_cents: -Math.abs(cents),
      currency: refund.amount.currency,
      paid_at: refund.create_time,
      paypal_transaction_id: refund.id,
    },
    { onConflict: "paypal_transaction_id,kind", ignoreDuplicates: true },
  );
  if (error) throw error;
}
