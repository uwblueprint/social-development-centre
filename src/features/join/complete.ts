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

export type JoinedLoad =
  | { status: "found"; joined: Joined }
  /** Read fine, and it isn't a join of ours. */
  | { status: "none" }
  /** A read failed: nothing is known about the payment, so the page must not act as if there were none. */
  | { status: "failed" };

const failed = (what: string, cause: unknown): JoinedLoad => {
  console.error(`[join] ${what} failed:`, cause instanceof Error ? cause.message : ((cause as { message?: string } | null)?.message ?? cause));
  return { status: "failed" };
};

/**
 * What the thank-you page shows for the subscription PayPal sent them back with. PayPal's id is only
 * ever in the payer's own return link.
 */
export async function loadJoined(paypalId: string): Promise<JoinedLoad> {
  const db = createSecretClient();
  if (!db || !/^I-[A-Z0-9]{6,30}$/.test(paypalId)) return { status: "none" };
  const read = () =>
    db
      .from("subscriptions")
      .select("status, tier_id, next_billing_at, created_at, person_id, gifts_membership, expected_amount_cents")
      .eq("paypal_subscription_id", paypalId)
      .maybeSingle();

  try {
    const first = await read();
    if (first.error) return failed("reading the subscription", first.error);
    let row = first.data;
    if (row?.status === "pending") {
      let confirmed = false;
      try {
        const subscription = await getSubscription(paypalId);
        if (subscription.status === "ACTIVE") {
          await completeJoin(db, paypalId, subscription.billing_info?.next_billing_time ?? null);
          confirmed = true;
        }
      } catch (cause) {
        console.error(`[join] couldn't confirm ${paypalId}:`, cause instanceof Error ? cause.message : cause);
      }
      if (confirmed) {
        const again = await read();
        if (again.error) return failed("reading the subscription", again.error);
        row = again.data;
      }
    }
    if (!row || !["pending", "active"].includes(row.status)) return { status: "none" };
    const [tier, membership] = await Promise.all([
      row.tier_id ? db.from("tiers").select("name, price_cad").eq("id", row.tier_id).maybeSingle() : null,
      row.person_id ? db.from("memberships").select("joined_at").eq("person_id", row.person_id).maybeSingle() : null,
    ]);
    if (tier?.error) return failed("reading the tier", tier.error);
    if (membership?.error) return failed("reading the membership", membership.error);
    const gift = row.gifts_membership;
    return {
      status: "found",
      joined: {
        active: row.status === "active",
        tierId: row.tier_id,
        tier: tier?.data
          ? { name: tier.data.name, price: gift && row.expected_amount_cents ? row.expected_amount_cents / 200 : tier.data.price_cad }
          : null,
        gift,
        joinedAt: membership?.data?.joined_at ?? row.created_at,
        renewsAt: row.next_billing_at,
      },
    };
  } catch (cause) {
    return failed("loading the thank-you page", cause);
  }
}
