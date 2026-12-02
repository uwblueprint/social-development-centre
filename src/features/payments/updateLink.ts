import "server-only";
import { createSecretClient } from "@/lib/supabase/secret";
import { LIVE_STATUSES } from "./types";

/** What /update-payment/<token> shows. Read-only: opening the page changes nothing (email scanners open links). */
export type PaymentUpdateLookup =
  /** No subscription has this token. */
  | { status: "unknown" }
  /** The record couldn't be read: the page says to try again later. */
  | { status: "unread" }
  | {
      status: "found";
      firstName: string | null;
      /** "ended": cancelled, or never started. */
      payment: "active" | "payment_problem" | "suspended" | "ended";
      /**
       * They can pay again on a new subscription from this page: still a member, and no other subscription in
       * PayPal. For someone who paid without a PayPal account, who has nowhere to change their card.
       */
      canPayAgain: boolean;
      /** Their membership's tier, chosen first in the pay-again list. */
      tierId: string | null;
    };

/** The subscription behind a payment update link (subscriptions.update_token). */
export async function lookUpPaymentUpdate(token: string | null): Promise<PaymentUpdateLookup> {
  if (!token) return { status: "unknown" };
  const db = createSecretClient();
  if (!db) return { status: "unread" };
  const { data, error } = await db
    .from("subscriptions")
    .select("id, status, person_id, person:people!subscriptions_person_id_fkey(first_name, deleted_at, memberships(tier_id))")
    .eq("update_token", token)
    .maybeSingle();
  if (error) {
    console.error("[payments] update link lookup failed:", error.message);
    return { status: "unread" };
  }
  if (!data) return { status: "unknown" };

  const payment = data.status === "active" || data.status === "payment_problem" || data.status === "suspended" ? data.status : "ended";
  const member = Boolean(data.person && !data.person.deleted_at && data.person.memberships);
  let canPayAgain = member && (payment === "payment_problem" || payment === "suspended");
  if (member && payment === "ended" && data.person_id) {
    // Back from PayPal without paying, after "pay again" ended this one: they can still choose a membership.
    const { count, error: liveError } = await db
      .from("subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("person_id", data.person_id)
      .in("status", LIVE_STATUSES);
    if (liveError) console.error("[payments] update link live lookup failed:", liveError.message);
    canPayAgain = !liveError && count === 0;
  }
  return {
    status: "found",
    firstName: data.person?.first_name ?? null,
    payment,
    canPayAgain,
    tierId: data.person?.memberships?.tier_id ?? null,
  };
}
