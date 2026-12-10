import "server-only";
import { dayKey } from "@/lib/date";
import { createClient } from "@/lib/supabase/server";
import {
  type MemberPaymentRow,
  type PaymentStatus,
  type UnmatchedPayment,
  LIVE_STATUSES as LIVE,
  isPastCancelDate,
} from "./types";

/**
 * Everyone on the Payments page, A–Z: every current member, plus anyone who has a subscription or a
 * payment on record (someone an admin removed keeps their payment history here). Admins only
 * (row-level security). Someone whose subscription ended shows as "Not paying".
 */
export async function listMemberPayments(): Promise<MemberPaymentRow[]> {
  const supabase = await createClient();
  const [members, subscriptions, payments] = await Promise.all([
    supabase.from("memberships").select("person_id"),
    supabase
      .from("subscriptions")
      .select("person_id, status, failed_attempts, next_billing_at, cancel_at, created_at")
      .not("person_id", "is", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("payments")
      .select("person_id, kind, amount_cents, currency, paid_at")
      .not("person_id", "is", null)
      .order("paid_at", { ascending: false }),
  ]);
  if (members.error) throw members.error;
  if (subscriptions.error) throw subscriptions.error;
  if (payments.error) throw payments.error;

  const memberIds = new Set(members.data.map((m) => m.person_id));
  const personIds = new Set([
    ...memberIds,
    ...subscriptions.data.map((s) => s.person_id!),
    ...payments.data.map((p) => p.person_id!),
  ]);
  if (personIds.size === 0) return [];

  const people = await supabase.from("people").select("id, email, full_name").in("id", [...personIds]).is("deleted_at", null);
  if (people.error) throw people.error;

  // A live subscription wins; otherwise the newest one.
  const subscriptionOf = new Map<string, (typeof subscriptions.data)[number]>();
  for (const s of subscriptions.data) {
    const current = subscriptionOf.get(s.person_id!);
    if (!current || (LIVE.includes(s.status) && !LIVE.includes(current.status))) subscriptionOf.set(s.person_id!, s);
  }
  const paymentsOf = new Map<string, typeof payments.data>();
  for (const payment of payments.data) {
    const list = paymentsOf.get(payment.person_id!) ?? [];
    list.push(payment);
    paymentsOf.set(payment.person_id!, list);
  }
  const thisYear = dayKey(new Date().toISOString()).slice(0, 4);

  return people.data
    .map((person) => {
      const subscription = subscriptionOf.get(person.id);
      const live = subscription && LIVE.includes(subscription.status) && !isPastCancelDate(subscription) ? subscription : null;
      const history = paymentsOf.get(person.id) ?? [];
      const last = history.find((p) => p.kind === "payment");
      return {
        personId: person.id,
        name: person.full_name,
        email: person.email,
        isMember: memberIds.has(person.id),
        status: (live?.status ?? "none") as PaymentStatus,
        failedAttempts: live?.failed_attempts ?? 0,
        nextBillingAt: live && live.status !== "cancelling" ? live.next_billing_at : null,
        cancelAt: live?.status === "cancelling" ? live.cancel_at : null,
        lastPaidAt: last?.paid_at ?? null,
        lastAmountCents: last?.amount_cents ?? null,
        currency: last?.currency ?? null,
        paidThisYearCents: history
          .filter((p) => dayKey(p.paid_at).slice(0, 4) === thisYear)
          .reduce((sum, p) => sum + p.amount_cents, 0),
      };
    })
    .sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email, "en", { sensitivity: "base" }));
}

/** Payments no member is linked to, newest first. Admins only. */
export async function listUnmatchedPayments(): Promise<UnmatchedPayment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .select("id, kind, paid_at, amount_cents, currency, payer_email, paypal_transaction_id")
    .is("person_id", null)
    .order("paid_at", { ascending: false });
  if (error) throw error;
  return data.map((p) => ({
    id: p.id,
    kind: p.kind as UnmatchedPayment["kind"],
    paidAt: p.paid_at,
    amountCents: p.amount_cents,
    currency: p.currency,
    payerEmail: p.payer_email,
    paypalTransactionId: p.paypal_transaction_id,
  }));
}
