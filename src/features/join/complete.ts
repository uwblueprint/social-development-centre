import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSubscription, stopSubscription } from "@/features/payments/paypal";
import type { Database } from "@/lib/supabase/database.types";
import { createSecretClient } from "@/lib/supabase/secret";

/**
 * PayPal says a pending subscription is active: the person behind it becomes a member (complete_join).
 * Run by the webhook and by the thank-you page, whichever comes first. Someone who already pays on
 * another subscription isn't joined again, and this one is cancelled in PayPal so it never renews.
 */
export async function completeJoin(db: SupabaseClient<Database>, paypalId: string, nextBillingAt: string | null): Promise<void> {
  const { data, error } = await db.rpc("complete_join", {
    p_paypal_subscription_id: paypalId,
    ...(nextBillingAt ? { p_next_billing_at: nextBillingAt } : {}),
  });
  if (error) throw error;
  if (data === "duplicate") await stopSubscription(paypalId, "They already pay for a membership");
}

export interface Joined {
  /** False while PayPal hasn't confirmed the payment yet. */
  active: boolean;
  tierId: string | null;
  /** Their tier as stored, also once it's no longer offered. With a gift, the price is half of what PayPal charges. */
  tier: { name: string; price: number } | null;
  /** They support gifted memberships (subscriptions.gifts_membership). */
  gift: boolean;
  /** When their membership began (memberships.joined_at), or when this subscription began without one. */
  joinedAt: string;
  renewsAt: string | null;
}

/**
 * What the thank-you page shows for the subscription PayPal sent them back with. Null when it isn't
 * a join of ours. PayPal's id is only ever in the payer's own return link.
 */
export async function loadJoined(paypalId: string): Promise<Joined | null> {
  const db = createSecretClient();
  if (!db || !/^I-[A-Z0-9]{6,30}$/.test(paypalId)) return null;
  const read = () =>
    db
      .from("subscriptions")
      .select("status, tier_id, next_billing_at, created_at, person_id, gifts_membership, expected_amount_cents")
      .eq("paypal_subscription_id", paypalId)
      .maybeSingle();

  let { data: row } = await read();
  if (row?.status === "pending") {
    try {
      const subscription = await getSubscription(paypalId);
      if (subscription.status === "ACTIVE") {
        await completeJoin(db, paypalId, subscription.billing_info?.next_billing_time ?? null);
        ({ data: row } = await read());
      }
    } catch (cause) {
      console.error(`[join] couldn't confirm ${paypalId}:`, cause instanceof Error ? cause.message : cause);
    }
  }
  if (!row || !["pending", "active"].includes(row.status)) return null;
  const [tier, membership] = await Promise.all([
    row.tier_id ? db.from("tiers").select("name, price_cad").eq("id", row.tier_id).maybeSingle() : null,
    row.person_id ? db.from("memberships").select("joined_at").eq("person_id", row.person_id).maybeSingle() : null,
  ]);
  const gift = row.gifts_membership;
  return {
    active: row.status === "active",
    tierId: row.tier_id,
    tier: tier?.data
      ? { name: tier.data.name, price: gift && row.expected_amount_cents ? row.expected_amount_cents / 200 : tier.data.price_cad }
      : null,
    gift,
    joinedAt: membership?.data?.joined_at ?? row.created_at,
    renewsAt: row.next_billing_at,
  };
}
