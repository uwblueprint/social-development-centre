import "server-only";
import { dayKey, SDC_TIME_ZONE } from "@/lib/date";
import { createClient } from "@/lib/supabase/server";
import { isRecordedByAdmin } from "@/features/payments/editRules";
import { isBilling } from "@/features/payments/types";
import type { Payment, PaymentsData, Person, Status, Tier } from "./data";

/*
 * The real Payments page data, mapped into the design's shapes. Reads only what exists today: `payments`,
 * `subscriptions`, `memberships`, `people` and `tiers`. What the design shows that the backend can't answer yet
 * (signup links, declined cards) is left out here and hidden on the
 * page; docs/launch/backend-needed.md, section 6 lists each one.
 */

/** PostgREST returns at most 1,000 rows a request; every list is read in pages of this size. */
const PAGE = 1000;
/** Ids per `.in()` request, so a long list never makes an oversized URL. */
const CHUNK = 200;
/** Every amount on the page is in Canadian dollars. Rows in another currency are left out (see the gaps file). */
const CURRENCY = "CAD";
/** Subscriptions that still exist in PayPal (as LIVE_STATUSES in src/features/payments/types.ts). */
const LIVE_STATUSES = ["pending", "active", "payment_problem", "suspended", "cancelling"];

export type LoadResult = { status: "ok"; data: PaymentsData } | { status: "failed" };

type Db = Awaited<ReturnType<typeof createClient>>;

async function allPages<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await read(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

type Method = NonNullable<Payment["method"]>;

const dayAfter = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

const timeFormat = new Intl.DateTimeFormat("en-CA", { timeZone: SDC_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

async function loadTiers(db: Db): Promise<Tier[]> {
  const { data, error } = await db.from("tiers").select("id, name, price_cad, position, archived_at").order("position");
  if (error) throw new Error(error.message);
  // The order members see, then deleted tiers below them.
  return [...data]
    .sort((a, b) => Number(a.archived_at !== null) - Number(b.archived_at !== null) || a.position - b.position)
    .map((t) => ({ id: t.id, name: t.name, price: t.price_cad, ...(t.archived_at ? { archived: true } : {}) }));
}

async function loadCore(db: Db, tiers: Tier[], today: string) {
  const [payments, subscriptions, members, cancellations] = await Promise.all([
    allPages((from, to) =>
      db
        .from("payments")
        .select("id, kind, person_id, subscription_id, tier_id, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id, payer_email, method, created_at")
        .order("paid_at")
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    allPages((from, to) =>
      db
        .from("subscriptions")
        .select("id, person_id, status, created_at, cancelled_at, cancel_at, next_billing_at, person:people!person_id(full_name, email, deleted_at)")
        .not("person_id", "is", null)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    allPages((from, to) =>
      db
        .from("memberships")
        .select("person_id, tier_id, ends_at, joined_at, person:people!person_id(full_name, email, deleted_at)")
        .order("person_id")
        .range(from, to),
    ),
    allPages((from, to) =>
      db.from("membership_cancellations").select("id, person_id, tier_id, joined_at, cancelled_at, source, ends_at").order("cancelled_at", { ascending: false }).order("id").range(from, to),
    ),
  ]);

  // A deleted person is left out, so their payments show as from a deleted person.
  const named = new Map<string, { name: string; email: string }>();
  const remember = (id: string | null, person: { full_name: string | null; email: string; deleted_at: string | null } | null) => {
    if (id && person && !person.deleted_at) named.set(id, { name: person.full_name ?? "", email: person.email });
  };
  for (const s of subscriptions) remember(s.person_id, s.person);
  for (const m of members) remember(m.person_id, m.person);

  // People with payments but no membership or subscription (someone matched by hand who has since left).
  const missing = [...new Set(payments.map((p) => p.person_id).filter((id): id is string => id !== null && !named.has(id)))];
  for (let i = 0; i < missing.length; i += CHUNK) {
    const { data, error } = await db.from("people").select("id, full_name, email").in("id", missing.slice(i, i + CHUNK)).is("deleted_at", null);
    if (error) throw new Error(error.message);
    for (const p of data) named.set(p.id, { name: p.full_name ?? "", email: p.email });
  }

  const tierPrice = new Map(tiers.map((t) => [t.id, t.price]));
  const tierOf = new Map(members.map((m) => [m.person_id, m.tier_id]));
  const membershipOf = new Map(members.map((m) => [m.person_id, m]));
  // Their latest cancellation (read newest first).
  const cancellationOf = new Map<string, (typeof cancellations)[number]>();
  for (const c of cancellations) if (!cancellationOf.has(c.person_id)) cancellationOf.set(c.person_id, c);
  const memberIds = new Set(members.map((m) => m.person_id));

  // A live subscription wins; otherwise the newest one (they're read newest first).
  const subscriptionOf = new Map<string, (typeof subscriptions)[number]>();
  for (const s of subscriptions) {
    const current = subscriptionOf.get(s.person_id!);
    if (!current || (LIVE_STATUSES.includes(s.status) && !LIVE_STATUSES.includes(current.status))) subscriptionOf.set(s.person_id!, s);
  }

  const cad = payments.filter((p) => p.currency === CURRENCY);
  const firstPaidOn = new Map<string, string>();
  const lastPaidOn = new Map<string, string>();
  // When each person's manual payments were recorded: a membership counts only the ones recorded during it.
  const recordedByHand = new Map<string, string[]>();
  for (const p of cad) {
    if (p.kind !== "payment") continue;
    if (p.person_id && isRecordedByAdmin(p.method as Method)) recordedByHand.set(p.person_id, [...(recordedByHand.get(p.person_id) ?? []), p.created_at]);
    if (p.subscription_id && !firstPaidOn.has(p.subscription_id)) firstPaidOn.set(p.subscription_id, dayKey(p.paid_at));
    if (p.person_id) lastPaidOn.set(p.person_id, dayKey(p.paid_at));
  }

  const personIds = new Set([...memberIds, ...subscriptionOf.keys(), ...cad.map((p) => p.person_id).filter((id): id is string => id !== null)]);
  const people: Person[] = [...personIds]
    .filter((id) => named.has(id))
    .map((id) => {
      const who = named.get(id)!;
      const sub = subscriptionOf.get(id);
      const started = sub ? firstPaidOn.get(sub.id) : undefined;
      // Paying is counted from the subscription's first payment. One that ended before it ever paid never counted,
      // and someone with no subscription isn't paying: both are "pending", which no count includes.
      // "cancelling" (they cancelled; PayPal is paused until cancel_at and charges nothing) has stopped paying, so it
      // counts as "cancelled" from cancelled_at, the day they cancelled. If they resubscribe it comes back as active.
      const subStatus = sub?.status === "cancelling" ? "cancelled" : sub?.status;
      const status: Status = !sub || (subStatus === "cancelled" && !started) ? "pending" : (subStatus as Status);
      const tierId = tierOf.get(id) ?? "";
      // Someone who pays by hand (cash, cheque or e-transfer) and isn't billed by PayPal counts from the day their
      // membership started: a member until memberships.ends_at, someone who cancelled until the day they cancelled.
      const recorded = recordedByHand.get(id) ?? [];
      const billed = !!sub && isBilling(sub);
      const membership = membershipOf.get(id);
      const cancellation = cancellationOf.get(id);
      const byHand = (from: string, until?: string) => recorded.some((at) => Date.parse(at) >= Date.parse(from) && (!until || Date.parse(at) <= Date.parse(until)));
      const manual = { id, name: who.name, email: who.email, giftsMembership: false, sourceId: null, lastPaidAt: lastPaidOn.get(id) ?? null };
      // A payment belongs to the current membership when it was recorded after their last cancellation (as in SQL).
      if (!billed && membership && byHand(cancellation?.cancelled_at ?? "1970-01-01T00:00:00Z")) {
        const active = membership.ends_at >= today;
        return {
          ...manual,
          tierId,
          pays: tierPrice.get(tierId) ?? 0,
          status: active ? "active" : "cancelled",
          member: true,
          joinedAt: dayKey(membership.joined_at),
          nextPaymentAt: active ? membership.ends_at : null,
          cancelledAt: active ? null : dayAfter(membership.ends_at),
        };
      }
      if (!billed && !membership && cancellation && byHand(cancellation.joined_at, cancellation.cancelled_at)) {
        const cancelledTier = cancellation.tier_id ?? "";
        return {
          ...manual,
          tierId: cancelledTier,
          pays: tierPrice.get(cancelledTier) ?? 0,
          status: "cancelled",
          member: false,
          joinedAt: dayKey(cancellation.joined_at),
          nextPaymentAt: null,
          // An expired membership stopped counting the day after its end date, 30 days or more before it was ended.
          cancelledAt: cancellation.source === "expired" && cancellation.ends_at ? dayAfter(cancellation.ends_at) : dayKey(cancellation.cancelled_at),
        };
      }
      return {
        id,
        name: who.name,
        email: who.email,
        tierId,
        pays: tierPrice.get(tierId) ?? 0,
        giftsMembership: false,
        sourceId: null,
        status,
        member: memberIds.has(id),
        payPalLive: billed,
        joinedAt: started ?? (sub ? dayKey(sub.created_at) : ""),
        lastPaidAt: lastPaidOn.get(id) ?? null,
        // A cancelled or cancelling one has no next payment, whatever PayPal last said.
        nextPaymentAt: sub?.next_billing_at && subStatus !== "cancelled" ? dayKey(sub.next_billing_at) : null,
        cancelledAt: sub?.cancelled_at ? dayKey(sub.cancelled_at) : null,
      };
    });

  const rows: Payment[] = cad.map((p) => ({
    id: p.id,
    kind: p.kind as Payment["kind"],
    chargeId: p.paypal_transaction_id ?? p.id,
    personId: p.person_id,
    tierId: p.person_id ? p.tier_id : null,
    amount: p.amount_cents / 100,
    // A sale's fee is null until PayPal sends it, and the webhook doesn't back-fill it yet (gaps file). NaN marks
    // it: only a range holding that sale shows Raised as a dash with the reason, and the spreadsheets leave the
    // cell empty. PayPal keeps its fee on a refund or a chargeback, and the webhook stores none for them, so
    // nothing comes back to SDC beyond the amount.
    fee: p.fee_cents !== null ? p.fee_cents / 100 : p.kind === "payment" || (p.kind === "gift" && p.amount_cents > 0) ? NaN : 0,
    paidAt: dayKey(p.paid_at),
    payerEmail: p.payer_email ?? "",
    paypalId: p.paypal_transaction_id ?? undefined,
    method: p.method as Method,
    time: timeFormat.format(new Date(p.paid_at)),
    currency: p.currency,
  }));
  if (rows.length < payments.length) console.warn(`[payments] left out ${payments.length - rows.length} payments not in ${CURRENCY}`);
  // Sorted by day in SDC's time zone (paid_at is UTC), oldest first.
  rows.sort((a, b) => a.paidAt.localeCompare(b.paidAt) || (a.time ?? "").localeCompare(b.time ?? ""));
  return { people, payments: rows };
}

/**
 * Everything the page draws, read on the server. A failing tiers query only fails the Tiers tab; a failing
 * payments or people query fails the page (nothing on it can be drawn without them).
 */
export async function loadPayments(): Promise<LoadResult> {
  const db = await createClient();
  const today = dayKey(new Date().toISOString());
  let tiers: Tier[] = [];
  let tiersFailed = false;
  try {
    tiers = await loadTiers(db);
  } catch (cause) {
    console.error("[payments] couldn't load tiers:", cause);
    tiersFailed = true;
  }
  try {
    const { people, payments } = await loadCore(db, tiers, today);
    return { status: "ok", data: { today, tiers, sources: [], people, payments, live: { tiersFailed } } };
  } catch (cause) {
    console.error("[payments] couldn't load payments:", cause);
    return { status: "failed" };
  }
}
