/**
 * Membership payments, as the design screen receives them. Demo data only: the real data comes from
 * PayPal's webhooks (Icema's `subscriptions` and `payments` tables) and Sophia's tiers. What the screen
 * needs that doesn't exist yet is listed in docs/backend/payments-insights.md.
 */

import type { MonthRange } from "@/components/ui/MonthRangePicker";
import { CAST, DEMO_PAYMENTS, DEMO_TIERS, DEMO_TODAY, PENDING_PAYER, currentTier, isCancelled, latestJoin, nameOf, paymentsOf, type PayMethod } from "@/lib/demo/world";
import { demoSignupLinks } from "./demoSignupLinks";
import { isRecordedByAdmin } from "@/features/payments/editRules";

export type Status = "active" | "payment_problem" | "suspended" | "pending" | "cancelled";
/** The page's one date range, in whole months (null = all time). It drives the number, the chart and the transactions. */
export type Period = MonthRange | null;

export interface Tier {
  id: string;
  name: string;
  /** Whole Canadian dollars a year: membership is one annual payment that auto-renews (client meeting, 27 Nov). */
  price: number;
  /** Archived tiers can't be chosen by new people; people already on one keep it and keep paying. */
  archived?: boolean;
  /**
   * Earlier costs, oldest first: `price` was charged to people who joined before `until` (YYYY-MM-DD). A new
   * cost applies only to people who join after the change; everyone already on the tier keeps theirs.
   */
  history?: { price: number; until: string }[];
}

export interface Source {
  id: string;
  name: string;
}

export interface Person {
  id: string;
  name: string;
  email: string;
  tierId: string;
  /** What this person pays a year, in whole dollars: their tier's cost on the day they joined. An empty `tierId` is no tier. */
  pays: number;
  /**
   * Chosen at sign-up ("Gift a membership") and never changed: each yearly charge is then twice `pays`, their own
   * membership plus a gifted one of the same amount. Missing on older data; see `chargeAmounts`.
   */
  giftsMembership?: boolean;
  /** The signup link they joined through; null when they joined without one. */
  sourceId: string | null;
  status: Status;
  joinedAt: string;
  lastPaidAt: string | null;
  nextPaymentAt: string | null;
  cancelledAt: string | null;
  /** Real data only: whether they're a member now (only members can be matched to a payment). */
  member?: boolean;
  /** Real data only: PayPal holds a subscription of theirs it can bill, so their tier is PayPal's. */
  payPalLive?: boolean;
}

/**
 * What a row in Transactions is. "payment": money for the payer's own membership. "gift": money for a membership
 * the payer bought for someone else (the person is the giver; there is no tier). "declined": PayPal tried the
 * payer's card and it was declined, so no money came in. "reversal": the payer's bank took it back (a chargeback).
 * "refund": money returned in PayPal; SDC doesn't do that, but PayPal's webhook can still send one, so the screens
 * show it like a chargeback and never call it a refund. Both are negative, on the same person and tier as the
 * payment they undo, as the backend stores them (payments.kind, docs/backend/payments.md).
 */
export type PaymentKind = "payment" | "gift" | "declined" | "refund" | "reversal";

/** Money that went back: a refund or a chargeback. */
export const isMoneyBack = (p: Pick<Payment, "kind">) => p.kind === "refund" || p.kind === "reversal";

/** Payments in a range whose PayPal fee hasn't arrived yet (payments.fee_cents is null): what SDC kept can't be worked out. */
export const feesMissing = (items: Payment[]) => items.filter((p) => p.kind !== "declined" && !Number.isFinite(p.fee)).length;

export interface Payment {
  id: string;
  kind: PaymentKind;
  /**
   * PayPal's transaction id for the charge. One charge can be two rows (the payer's own membership and a gifted one):
   * both rows share it, the date and the payer.
   */
  chargeId: string;
  personId: string | null;
  /**
   * The tier this payment was for, kept on the payment so renames, cost changes and deletes don't move it. Null when
   * unmatched and for a gift. A declined payment keeps the tier it was charging for.
   */
  tierId: string | null;
  /** Dollars received. 0 for a declined payment. */
  amount: number;
  /**
   * PayPal's fee in dollars, with cents. PayPal charges one fee per charge, so a charge with two rows splits it in
   * proportion to their amounts (the cents add up to the charge's fee). 0 for a declined payment.
   */
  fee: number;
  paidAt: string;
  payerEmail: string;
  /**
   * How it was paid: "online" is PayPal; "cash", "cheque" and "etransfer" were recorded by an admin (Record payment, Add
   * person) and are the only payments an admin can edit. A missing method means PayPal.
   */
  method?: PayMethod;
  /** Real data only: PayPal's transaction id, the time it was paid (HH:MM, Toronto) and its currency. */
  paypalId?: string;
  time?: string;
  currency?: string;
}

/**
 * Set on real data (not demo data). The real backend can't answer everything the design shows yet: a tier on each
 * payment, signup links, gifted memberships, declined cards, undoing a match, restoring a tier, PayPal's status.
 * Those parts are hidden when this is set (docs/launch/backend-needed.md, section 6).
 */
export interface LiveInfo {
  /** The tiers query failed: the Tiers tab shows its error with Try again. */
  tiersFailed: boolean;
}

export interface PaymentsData {
  today: string;
  tiers: Tier[];
  sources: Source[];
  people: Person[];
  payments: Payment[];
  live?: LiveInfo;
}

/**
 * What a charge from this person pays for, as row amounts: their own membership, then (when they gift) a gifted one
 * of the same amount. Uses the person's own contracted amount, never their tier's current cost, so a tier that
 * doubles its price later isn't mistaken for a gift. Without the sign-up flag, a charge of exactly twice `pays`
 * counts as own + gift.
 */
export function chargeAmounts(person: Pick<Person, "pays" | "giftsMembership">, charged: number): number[] {
  const gifts = person.giftsMembership ?? charged === 2 * person.pays;
  return gifts ? [person.pays, person.pays] : [charged];
}

/** Recorded by an admin (cash, cheque or e-transfer), so its tier and amount can be edited. PayPal's can't. One rule with People. */
export const isManual = (p: Pick<Payment, "method">) => isRecordedByAdmin(p.method);

/** Money actually received: every row except a declined payment. */
export const received = (items: Payment[]) => items.filter((p) => p.kind !== "declined");

/** The demo's tiers: the demo world's, the same ones People and Automatic emails use. */
export const tiers: Tier[] = DEMO_TIERS.map((t) => ({ ...t }));

/** What a tier cost on a date: the cost a person joining that day signs up at. */
export function priceOn(tier: Tier, date: string): number {
  return tier.history?.find((h) => date < h.until)?.price ?? tier.price;
}

export const sources: Source[] = demoSignupLinks.map((l) => ({ id: l.id, name: l.name }));

export const NO_LINK = "none";
/** The breakdown row for money not linked to a person. */
export const UNLINKED = "unlinked";

// ---------- formatting ----------

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
const moneyCents = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneyCompact = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  notation: "compact",
  maximumFractionDigits: 0,
});

/** "$25" for a whole amount, "$10.50" for one with cents. */
export const formatMoney = (amount: number) => (Math.round(amount * 100) % 100 === 0 ? money : moneyCents).format(amount);
export const formatMoneyShort = (amount: number) => (Math.abs(amount) >= 10000 ? moneyCompact.format(amount) : formatMoney(amount));
export const formatCount = (n: number) => n.toLocaleString("en-CA");

export function formatDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
}

// ---------- demo data: the demo world (src/lib/demo/world.ts) ----------

const TODAY = DEMO_TODAY;

/** PayPal's Canadian charity-ish rate for the demo: 2.9% + $0.30. */
export const paypalFee = (amount: number) => Math.round((amount * 0.029 + 0.3) * 100) / 100;

/**
 * PayPal charges one fee per charge. When a charge pays for two things (the payer's own membership and a gift) the
 * fee is split in proportion to their amounts, in whole cents, so the shares add up to the charge's fee exactly.
 */
export function splitFee(amounts: number[]): number[] {
  const total = amounts.reduce((t, a) => t + a, 0);
  const cents = Math.round(paypalFee(total) * 100);
  const shares = amounts.map((a) => Math.round((cents * a) / total));
  shares[shares.length - 1] = cents - shares.slice(0, -1).reduce((t, c) => t + c, 0);
  return shares.map((c) => c / 100);
}

/**
 * The demo world's payers and payments in Payments' shape: the same people, tiers, amounts and dates People shows.
 * Statuses come from their latest renewal (declined and retrying, payments stopped) and cancelling.
 */
function generate(): PaymentsData {
  const people: Person[] = [];
  for (const c of CAST) {
    const rows = paymentsOf(c);
    if (!rows.length) continue;
    const paid = rows.filter((r) => r.kind !== "declined");
    const lastPaidAt = paid.at(-1)?.date ?? null;
    const t = currentTier(c);
    const status: Status = isCancelled(c) ? "cancelled" : c.renewal?.then === "retrying" ? "payment_problem" : c.renewal?.then === "stopped" ? "suspended" : "active";
    const start = latestJoin(c);
    let next: string | null = null;
    if (status === "active") for (let k = 1; !next || next <= TODAY; k++) next = addYears(start, k);
    people.push({
      id: c.id,
      name: nameOf(c),
      email: c.email,
      tierId: t?.tierId ?? "",
      pays: t?.pays ?? c.paysWithoutTier ?? 0,
      giftsMembership: !!c.gifts,
      sourceId: c.source ?? null,
      status,
      joinedAt: start,
      lastPaidAt,
      nextPaymentAt: status === "payment_problem" ? "2026-11-29" : next,
      cancelledAt: isCancelled(c) ? (c.cancelledAt ?? null) : null,
    });
  }
  // Started joining this week and hasn't approved in PayPal yet: a pending subscription, not a member (so not on
  // People, and never offered when linking a payment). The join is recorded once PayPal activates it.
  const t = tiers.find((x) => x.id === PENDING_PAYER.tierId);
  people.push({
    id: PENDING_PAYER.id,
    name: PENDING_PAYER.name,
    email: PENDING_PAYER.email,
    tierId: PENDING_PAYER.tierId,
    pays: t ? priceOn(t, PENDING_PAYER.joinedAt) : 0,
    giftsMembership: false,
    sourceId: PENDING_PAYER.source,
    status: "pending",
    joinedAt: PENDING_PAYER.joinedAt,
    lastPaidAt: null,
    nextPaymentAt: null,
    cancelledAt: null,
    member: false,
  });
  const payments: Payment[] = DEMO_PAYMENTS.map((r) => ({
    id: r.id,
    kind: r.kind,
    chargeId: r.chargeId,
    personId: r.personId,
    tierId: r.tierId,
    amount: r.amount,
    fee: r.fee,
    paidAt: r.date,
    payerEmail: r.payerEmail,
    method: r.method,
  }));
  return { today: TODAY, tiers, sources, people, payments };
}

const addYears = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-");
  return `${Number(y) + n}-${m}-${d}`;
};

/**
 * Every subscription has its own amount and every matched payment its tier. Data from before those fields
 * existed (an older save, a page kept open across a reload) gets them filled in: a person's amount is their
 * tier's cost on the day they joined, a payment's tier is its person's tier. Returns the same object when
 * nothing is missing.
 */
export function withAmounts(data: PaymentsData): PaymentsData {
  const okPeople = data.people.every((p) => Number.isFinite(p.pays));
  const okPayments = data.payments.every((p) => p.tierId !== undefined);
  if (okPeople && okPayments) return data;
  const tierOf = new Map(data.tiers.map((t) => [t.id, t]));
  const people = okPeople
    ? data.people
    : data.people.map((p) => {
        if (Number.isFinite(p.pays)) return p;
        const tier = tierOf.get(p.tierId);
        return { ...p, pays: tier ? priceOn(tier, p.joinedAt) : 0 };
      });
  const personTier = new Map(people.map((p) => [p.id, p.tierId]));
  const payments = okPayments
    ? data.payments
    : data.payments.map((p) => (p.tierId !== undefined ? p : { ...p, tierId: p.personId ? (personTier.get(p.personId) ?? null) : null }));
  return { ...data, people, payments };
}

export const demoPayments: PaymentsData = generate();

export const emptyPayments: PaymentsData = { today: TODAY, tiers, sources, people: [], payments: [] };

// ---------- periods ----------

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export interface Range {
  from: string;
  to: string;
}

const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();

const monthKey = (d: Date) => ymd(d).slice(0, 7);
const shiftMonth = (key: string, n: number) => {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + n, 1));
};
const endOfMonth = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return `${key}-${pad(lastDay(y, m))}`;
};
/** Whole months from `from` to `to`, counting both. */
export const monthCount = (p: MonthRange) => {
  const [fy, fm] = p.from.split("-").map(Number);
  const [ty, tm] = p.to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm) + 1;
};

export const thisMonth = (today: string): MonthRange => ({ from: today.slice(0, 7), to: today.slice(0, 7) });
export const thisYear = (today: string): MonthRange => ({ from: `${today.slice(0, 4)}-01`, to: today.slice(0, 7) });

/**
 * The page's default range: the last 12 months, starting no earlier than the first payment. Membership is one yearly
 * payment, so "this month" would often be nearly empty; 12 months holds exactly one payment from everyone paying.
 */
export function defaultPeriod(data: Pick<PaymentsData, "today" | "payments">): MonthRange {
  const to = data.today.slice(0, 7);
  const first = (data.payments[0]?.paidAt ?? data.today).slice(0, 7);
  const from = shiftMonth(to, -11);
  return { from: from < first ? first : from, to };
}
export const isDefaultPeriod = (period: Period, data: Pick<PaymentsData, "today" | "payments">) => {
  const d = defaultPeriod(data);
  return period !== null && period.from === d.from && period.to === d.to;
};

/**
 * The period, and the same number of months just before it (for the change). A period that runs to today
 * is compared with the same stretch of days, so the middle of a month isn't weighed against a whole one.
 */
export function ranges(period: Period, today: string): { current: Range; previous: Range | null } {
  if (!period) return { current: { from: "0000-01-01", to: today }, previous: null };
  const n = monthCount(period);
  const to = endOfMonth(period.to) < today ? endOfMonth(period.to) : today;
  const prevFromKey = shiftMonth(period.from, -n);
  const prevToKey = shiftMonth(period.to, -n);
  let prevTo = endOfMonth(prevToKey);
  if (to === today) {
    const day = Number(today.slice(8, 10));
    const [py, pm] = prevToKey.split("-").map(Number);
    prevTo = `${prevToKey}-${pad(Math.min(day, lastDay(py, pm)))}`;
  }
  return { current: { from: `${period.from}-01`, to }, previous: { from: `${prevFromKey}-01`, to: prevTo } };
}

const inRange = (date: string, r: Range) => date >= r.from && date <= r.to;

export function paymentsIn(data: PaymentsData, r: Range) {
  return data.payments.filter((p) => inRange(p.paidAt, r));
}

export const sum = (items: { amount: number }[]) => items.reduce((total, x) => total + x.amount, 0);

/** The date of the organisation's first payment (any row), or null when there is none. A comparison reaching back before it isn't real. */
export function firstPaymentDate(data: PaymentsData): string | null {
  return data.payments.reduce<string | null>((first, p) => (first === null || p.paidAt < first ? p.paidAt : first), null);
}

/** The day the first person joined (people still waiting to approve in PayPal don't count), or null. */
export function firstJoinDate(data: PaymentsData): string | null {
  return data.people.filter((p) => p.status !== "pending").reduce<string | null>((first, p) => (first === null || p.joinedAt < first ? p.joinedAt : first), null);
}

/** "Oct 22", or "Oct 22, 2025" when it isn't in today's year. */
export function dayText(iso: string, today: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString("en-CA", { month: "short", day: "numeric", ...(iso.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) });
}

/**
 * What the Raised change is measured against, written as dates: "Oct 1–22" (the same days last month), "Oct 2026"
 * (the whole month before), "Jan – Mar 2026" (the equal stretch of months before). Empty when there's no previous period.
 */
export function comparedTo(period: Period, today: string): string {
  const { previous } = ranges(period, today);
  if (!period || !previous) return "";
  const wholeMonths = previous.from.endsWith("-01") && previous.to === endOfMonth(previous.to.slice(0, 7));
  if (wholeMonths) return periodText({ from: previous.from.slice(0, 7), to: previous.to.slice(0, 7) });
  const [from, to] = [dayText(previous.from, today), dayText(previous.to, today)];
  if (previous.from.slice(0, 7) !== previous.to.slice(0, 7)) return `${from} – ${to}`;
  // Same month: "Oct 1–22", with the year once at the end when it isn't this year.
  const year = previous.to.slice(0, 4) === today.slice(0, 4) ? "" : `, ${previous.to.slice(0, 4)}`;
  return `${from.replace(/, \d{4}$/, "")}–${Number(previous.to.slice(8))}${year}`;
}

// ---------- chart ----------

export interface Bucket {
  key: string;
  /** The x-axis label, e.g. "Nov 3", "Mar 2026" or "2025". */
  label: string;
  /** The tooltip's date, e.g. "Monday, November 3, 2026". */
  title: string;
  range: Range;
  /** The bucket today falls in: still filling up. */
  current: boolean;
}

/**
 * How the chart groups the range, so it never has more than about a dozen wide columns: one month = weeks, up to a
 * year = months, up to three years = quarters, longer or all time = years.
 */
export type Unit = "week" | "month" | "quarter" | "year";
export function unitOf(period: Period): Unit {
  if (!period) return "year";
  const n = monthCount(period);
  return n === 1 ? "week" : n <= 12 ? "month" : n <= 36 ? "quarter" : "year";
}

const monthShort = (key: string) => new Date(`${key}-01T12:00:00`).toLocaleDateString("en-CA", { month: "short" });

export function periodBuckets(period: Period, data: PaymentsData): Bucket[] {
  const unit = unitOf(period);
  if (period && unit === "week") {
    // Days 1–7, 8–14, 15–21, 22–28 and what's left: whole weeks of the month, the last one short.
    const [y, m] = period.from.split("-").map(Number);
    const days = lastDay(y, m);
    const mon = monthShort(period.from);
    return Array.from({ length: Math.ceil(days / 7) }, (_, i) => {
      const first = i * 7 + 1;
      const last = Math.min(first + 6, days);
      const from = `${period.from}-${pad(first)}`;
      const to = `${period.from}-${pad(last)}`;
      return {
        key: from,
        label: `${mon} ${first}–${last}`,
        title: `${mon} ${first}–${last}, ${y}`,
        range: { from, to },
        current: data.today >= from && data.today <= to,
      };
    });
  }
  if (period && unit === "quarter") {
    // Calendar quarters, cut to the range at either end.
    const out: Bucket[] = [];
    let key = period.from;
    while (key <= period.to) {
      const [y, m] = key.split("-").map(Number);
      const quarterEnd = shiftMonth(`${y}-${pad(Math.floor((m - 1) / 3) * 3 + 1)}`, 2);
      const end = quarterEnd < period.to ? quarterEnd : period.to;
      const span = key === end ? monthShort(key) : `${monthShort(key)}–${monthShort(end)}`;
      out.push({
        key,
        label: out.length === 0 || m <= 3 ? `${span} ${y}` : span,
        title: `${span} ${y}`,
        range: { from: `${key}-01`, to: endOfMonth(end) },
        current: data.today.slice(0, 7) >= key && data.today.slice(0, 7) <= end,
      });
      key = shiftMonth(end, 1);
    }
    return out;
  }
  if (period && unit === "month") {
    const n = monthCount(period);
    return Array.from({ length: n }, (_, i) => {
      const key = shiftMonth(period.from, i);
      const [y, m] = key.split("-").map(Number);
      const d = new Date(y, m - 1, 1);
      return {
        key,
        label: d.toLocaleDateString("en-CA", { month: "short", ...(m === 1 || i === 0 ? { year: "numeric" } : {}) }),
        title: d.toLocaleDateString("en-CA", { month: "long", year: "numeric" }),
        range: { from: `${key}-01`, to: endOfMonth(key) },
        current: key === data.today.slice(0, 7),
      };
    });
  }
  const now = Number(data.today.slice(0, 4));
  const first = period ? Number(period.from.slice(0, 4)) : Number((data.payments[0]?.paidAt ?? data.today).slice(0, 4));
  const last = period ? Number(period.to.slice(0, 4)) : now;
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const year = first + i;
    return {
      key: String(year),
      label: String(year),
      title: String(year),
      range: { from: `${year}-01-01`, to: `${year}-12-31` },
      current: year === now,
    };
  });
}

/** What SDC keeps: payments minus PayPal's fees. */
export const kept = (items: Payment[]) => Math.round(received(items).reduce((t, p) => t + p.amount - p.fee, 0) * 100) / 100;
export const fees = (items: Payment[]) => Math.round(received(items).reduce((t, p) => t + p.fee, 0) * 100) / 100;

// ---------- insights: what each figure and chart is made of ----------

/** People paying on a date: joined by then and not yet cancelled. Today counts failed-but-retrying payments too. */
export function payingPeopleOn(data: PaymentsData, date: string): Person[] {
  if (date >= data.today) return data.people.filter(isPaying);
  return data.people.filter((p) => p.status !== "pending" && p.joinedAt <= date && (!p.cancelledAt || p.cancelledAt > date));
}
export const payingOn = (data: PaymentsData, date: string): number => payingPeopleOn(data, date).length;

export interface SeriesPoint extends Bucket {
  /** The bucket starts after today: nothing to show yet. */
  future: boolean;
  value: number;
}

/** The Earned chart's periods: what SDC kept in each week, month, quarter or year. */
export function keptSeries(data: PaymentsData, period: Period): SeriesPoint[] {
  return periodBuckets(period, data).map((b) => ({
    ...b,
    future: b.range.from > data.today,
    value: kept(paymentsIn(data, b.range)),
  }));
}

/** The unit after the big number: "raised in the last 12 months", "raised this month", "raised in Jan – Mar 2026", "raised in total". */
export function raisedText(period: Period, today: string): string {
  if (!period) return "raised in total";
  if (monthCount(period) === 12 && period.to === today.slice(0, 7)) return "raised in the last 12 months";
  const at = (key: string) => new Date(`${key}-01T12:00:00`);
  const from = at(period.from);
  const to = at(period.to);
  const mon = (d: Date) => d.toLocaleDateString("en-CA", { month: "short" });
  if (monthCount(period) === 1) {
    if (period.to === today.slice(0, 7)) return "raised this month";
    return `raised in ${to.toLocaleDateString("en-CA", { month: "long", year: "numeric" })}`;
  }
  if (from.getFullYear() === to.getFullYear()) return `raised in ${mon(from)} – ${mon(to)} ${to.getFullYear()}`;
  return `raised from ${mon(from)} ${from.getFullYear()} to ${mon(to)} ${to.getFullYear()}`;
}

// ---------- breakdowns ----------

const monthYear = (iso: string) =>
  iso.endsWith("-01") ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-CA", { month: "short", year: "numeric" }) : formatDate(iso);

/**
 * The tiers with their numbers for a range. People are counted on the range's last day; what they bring in each
 * month is the sum of each person's own amount, never the tier's cost times people. Earned comes from the
 * payments themselves, by the tier on each payment.
 */
export function tierRows(data: PaymentsData, r: Range) {
  const paying = payingPeopleOn(data, r.to);
  const inPeriod = paymentsIn(data, r);
  return data.tiers.map((t) => {
    const on = paying.filter((p) => p.tierId === t.id);
    const amounts = [...new Set([t.price, ...on.map((p) => p.pays)])].sort((a, b) => a - b);
    const varies = amounts.length > 1;
    return {
      ...t,
      people: on.length,
      yearly: on.reduce((total, p) => total + p.pays, 0),
      raised: kept(inPeriod.filter((p) => p.tierId === t.id)),
      /** "$25 a year", or "$20–$25 a year" when people on the tier pay different amounts. */
      priceText: varies ? `${formatMoney(amounts[0])}–${formatMoney(amounts[amounts.length - 1])} a year` : `${formatMoney(t.price)} a year`,
      /** Who pays what, e.g. "$8 for members who joined before Mar 2026, $10 since". Null when everyone pays the same. */
      priceNote: varies ? priceNote(t) : null,
    };
  });
}

function priceNote(t: Tier): string {
  const parts = (t.history ?? []).map((h, i) => `${formatMoney(h.price)} ${i === 0 ? "for members who joined " : ""}before ${monthYear(h.until)}`);
  return [...parts, `${formatMoney(t.price)} since`].join(", ");
}

/**
 * Two different reasons money isn't in a tier, kept apart (client meeting, 27 Nov: one "unmatched" line read as a
 * sponsorship pool):
 * - not linked to a person: a PayPal payment whose payer email isn't one on file. An admin links it from Transactions.
 * - no tier: linked to a person, but recorded without a tier (a cash or e-transfer payment added by hand).
 * Gifts have their own row. Refunds and chargebacks follow the payment they undo.
 */
const ownMoney = (p: Payment) => p.kind === "payment" || isMoneyBack(p);
export function unlinkedRaised(data: PaymentsData, r: Range) {
  return kept(paymentsIn(data, r).filter((p) => ownMoney(p) && !p.personId));
}
export function noTierRaised(data: PaymentsData, r: Range) {
  const ids = new Set(data.tiers.map((t) => t.id));
  return kept(paymentsIn(data, r).filter((p) => ownMoney(p) && !!p.personId && (!p.tierId || !ids.has(p.tierId))));
}

/** The words for the two, used everywhere on Payments. */
export const NOT_LINKED = "Not linked to a person";
export const NO_TIER = "No tier";
/** The Tier filter's value for "No tier" (?tier=none). */
export const NO_TIER_VALUE = "none";

/** Kept from gifted memberships: money with no tier of its own, in its own row of Earned by tier. */
export function giftedRaised(data: PaymentsData, r: Range) {
  return kept(paymentsIn(data, r).filter((p) => p.kind === "gift"));
}

export function personTotals(data: PaymentsData) {
  const totals = new Map<string, number>();
  for (const p of data.payments) if (p.personId) totals.set(p.personId, (totals.get(p.personId) ?? 0) + p.amount);
  return totals;
}

/** Paying today: active, or a failed payment PayPal is still retrying. */
export const isPaying = (p: Person) => p.status === "active" || p.status === "payment_problem";


// ---------- where the money came from ----------

export interface SourceRow {
  key: string;
  name: string;
  /** Kept after PayPal fees, in dollars with cents. */
  raised: number;
  /** How many links an "Other links" row stands for (1 for a single link). */
  links: number;
}

/**
 * Money kept in the range, by the signup link each payer joined through: every payment in the range counts, not
 * only from people who joined in it, so the rows add up to Raised. The top five links, "Other links", "No link"
 * (people who joined without one) and "Not linked to a person" (the payer isn't known, so neither is their link),
 * sorted from most to least.
 */
export function sourceRows(data: PaymentsData, r: Range): SourceRow[] {
  const sourceOf = new Map(data.people.map((p) => [p.id, p.sourceId]));
  const totals = new Map<string | null, number>();
  let unlinked = 0;
  for (const pay of received(paymentsIn(data, r))) {
    if (!pay.personId) {
      unlinked += pay.amount - pay.fee;
      continue;
    }
    const source = sourceOf.get(pay.personId) ?? null;
    totals.set(source, (totals.get(source) ?? 0) + pay.amount - pay.fee);
  }
  const cents = (n: number) => Math.round(n * 100) / 100;
  const name = new Map(data.sources.map((s) => [s.id, s.name]));
  const links = [...totals]
    .filter((entry): entry is [string, number] => entry[0] !== null)
    .map(([id, raised]) => ({ key: id, name: name.get(id) ?? "Deleted link", raised: cents(raised), links: 1 }))
    .sort((a, b) => b.raised - a.raised || a.name.localeCompare(b.name));
  const rest = links.slice(5);
  const none = cents(totals.get(null) ?? 0);
  return [
    ...links.slice(0, 5),
    ...(rest.length > 0 ? [{ key: "other", name: "Other links", raised: cents(rest.reduce((t, l) => t + l.raised, 0)), links: rest.length }] : []),
    ...(none > 0 ? [{ key: NO_LINK, name: "No link", raised: none, links: 0 }] : []),
    ...(cents(unlinked) > 0 ? [{ key: UNLINKED, name: NOT_LINKED, raised: cents(unlinked), links: 0 }] : []),
  ].sort((a, b) => b.raised - a.raised);
}

const shortMonth = (key: string) => new Date(`${key}-01T12:00:00`).toLocaleDateString("en-US", { month: "short" });

/** "Nov 2026", "Jan – Mar 2026" or "Nov 2025 – Feb 2026", as the range menu writes it. */
export function periodText(period: MonthRange): string {
  const [fy, ty] = [period.from.slice(0, 4), period.to.slice(0, 4)];
  if (period.from === period.to) return `${shortMonth(period.from)} ${fy}`;
  if (fy === ty) return `${shortMonth(period.from)} – ${shortMonth(period.to)} ${ty}`;
  return `${shortMonth(period.from)} ${fy} – ${shortMonth(period.to)} ${ty}`;
}

/** The range written out for a card's takeaway line: "in Nov 2026", "in Jan – Mar 2026", "since Mar 2023". */
export function inPeriodText(period: Period, data: PaymentsData): string {
  if (period) return `in ${periodText(period)}`;
  return `since ${monthYear(`${(data.payments[0]?.paidAt ?? data.today).slice(0, 7)}-01`)}`;
}

export interface TierEarnedRow {
  key: string;
  name: string;
  /** "$25 a year", "$20–$25 a year", with " · Deleted" after it for a deleted tier. Empty for rows that aren't tiers. */
  cost: string;
  /** Kept after PayPal fees, in dollars with cents. */
  raised: number;
}

/**
 * Earned by tier: money kept in the range from payments carrying each tier's id, in the tiers' own order (the order
 * people see when they join). A deleted tier keeps its row only if it earned something. Then "Gifted memberships"
 * (gift rows have no tier), "No tier" (linked to a person, recorded without a tier) and "Not linked to a person", each
 * when not $0, so the rows add up to Raised.
 */
export function tierEarnedRows(data: PaymentsData, r: Range): TierEarnedRow[] {
  const rows: TierEarnedRow[] = tierRows(data, r)
    .filter((t) => !t.archived || t.raised !== 0)
    .map((t) => ({ key: t.id, name: t.name, cost: t.archived ? `${t.priceText} · Deleted` : t.priceText, raised: t.raised }));
  const gifted = giftedRaised(data, r);
  const none = noTierRaised(data, r);
  const unlinked = unlinkedRaised(data, r);
  return [
    ...rows,
    ...(gifted !== 0 ? [{ key: "gifted", name: "Gifted memberships", cost: "", raised: gifted }] : []),
    ...(none !== 0 ? [{ key: "none", name: NO_TIER, cost: "", raised: none }] : []),
    ...(unlinked !== 0 ? [{ key: UNLINKED, name: NOT_LINKED, cost: "", raised: unlinked }] : []),
  ];
}
