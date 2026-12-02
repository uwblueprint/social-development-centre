import "server-only";
import { dayKey, SDC_TIME_ZONE } from "@/lib/date";
import { createClient } from "@/lib/supabase/server";
import { isRecordedByAdmin } from "@/features/payments/editRules";
import type { Payment, PaymentsData, Person, Status, Tier } from "./data";

/*
 * The real Payments page data, mapped into the design's shapes. Reads only what exists today: `payments`,
 * `subscriptions`, `memberships`, `people` and `tiers`. What the design shows that the backend can't answer yet
 * (signup links, gifted memberships, declined cards) is left out here and hidden on the
 * page; docs/launch/gaps/payments.md lists each one.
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
  const [payments, subscriptions, members] = await Promise.all([
    allPages((from, to) =>
      db
        .from("payments")
        .select("id, kind, person_id, subscription_id, tier_id, amount_cents, fee_cents, currency, paid_at, paypal_transaction_id, payer_email, method")
        .order("paid_at")
        .order("id")
        .range(from, to),
    ),
    allPages((from, to) =>
      db
        .from("subscriptions")
        .select("id, person_id, status, created_at, cancelled_at, next_billing_at, person:people!person_id(full_name, email, deleted_at)")
        .not("person_id", "is", null)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    allPages((from, to) =>
      db.from("memberships").select("person_id, tier_id, ends_at, person:people!person_id(full_name, email, deleted_at)").order("person_id").range(from, to),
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
  const endsOn = new Map(members.map((m) => [m.person_id, m.ends_at]));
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
  const firstPaidByHand = new Map<string, string>();
  for (const p of cad) {
    if (p.kind !== "payment") continue;
    if (p.person_id && isRecordedByAdmin(p.method as Method) && !firstPaidByHand.has(p.person_id)) firstPaidByHand.set(p.person_id, dayKey(p.paid_at));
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
      // A member who pays by hand (cash, cheque or e-transfer) and isn't on a live subscription is active until
      // memberships.ends_at, counted from their first such payment.
      const byHand = firstPaidByHand.get(id);
      const ends = endsOn.get(id);
      if (byHand && ends && memberIds.has(id) && !(sub && LIVE_STATUSES.includes(sub.status))) {
        const active = ends >= today;
        return {
          id,
          name: who.name,
          email: who.email,
          tierId,
          pays: tierPrice.get(tierId) ?? 0,
          giftsMembership: false,
          sourceId: null,
          status: active ? "active" : "cancelled",
          member: true,
          joinedAt: started && started < byHand ? started : byHand,
          lastPaidAt: lastPaidOn.get(id) ?? null,
          nextPaymentAt: active ? ends : null,
          cancelledAt: active ? null : dayAfter(ends),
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
    fee: p.fee_cents !== null ? p.fee_cents / 100 : p.kind === "payment" ? NaN : 0,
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
