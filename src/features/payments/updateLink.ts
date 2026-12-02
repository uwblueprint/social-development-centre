import "server-only";
import { createSecretClient } from "@/lib/supabase/secret";

/** What /update-payment/<token> shows. Read-only: opening the page changes nothing (email scanners open links). */
export type PaymentUpdateLookup =
  /** No subscription has this token. */
  | { status: "unknown" }
  /** The record couldn't be read: the page says to try again later. */
  | { status: "unread" }
  | {
      status: "found";
      firstName: string | null;
      /** "ended": cancelled, or never started. Nothing to fix. */
      payment: "active" | "payment_problem" | "suspended" | "ended";
    };

/** The subscription behind a payment update link (subscriptions.update_token). */
export async function lookUpPaymentUpdate(token: string | null): Promise<PaymentUpdateLookup> {
  if (!token) return { status: "unknown" };
  const db = createSecretClient();
  if (!db) return { status: "unread" };
  const { data, error } = await db
    .from("subscriptions")
    .select("status, person:people!subscriptions_person_id_fkey(first_name)")
    .eq("update_token", token)
    .maybeSingle();
  if (error) {
    console.error("[payments] update link lookup failed:", error.message);
    return { status: "unread" };
  }
  if (!data) return { status: "unknown" };
  const payment = data.status === "active" || data.status === "payment_problem" || data.status === "suspended" ? data.status : "ended";
  return { status: "found", firstName: data.person?.first_name ?? null, payment };
}
