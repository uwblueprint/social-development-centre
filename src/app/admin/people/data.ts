/*
 * Demo data and the typed contract the member directory screens read. The demo people come from the demo world
 * (src/lib/demo/world.ts); the real feature replaces `demoMembers` with queries (see docs/backend/member-directory.md).
 */

import type { TagColor as KitTagColor } from "@/components/ui/Tag";
import { DEMO_DATA } from "@/lib/demoData";
import { demoSurveyForMember } from "@/features/community-survey/demo/responses";
import type { ResponseDetail } from "@/features/community-survey/model";
import { locationChoices, timeChoices, topicChoices, wayChoices } from "@/features/intake/copy";
import {
  AUTOMATIC_EMAILS_SINCE,
  CAST,
  DEMO_LINKS,
  DEMO_SENDS,
  DEMO_TAGS,
  DEMO_TIERS,
  DEMO_TODAY,
  castById,
  currentTier,
  emailText,
  fillText,
  isCancelled,
  paymentsOf,
  periodsOf,
  tierById,
  type CastPerson,
  type SurveyAnswers,
} from "@/lib/demo/world";
import {
  DEMO_EVENTS,
  agmMail,
  annualReportMail,
  endedMail,
  eventReminderMail,
  inviteMail,
  monthlyMail,
  mulberry32,
  personalMail,
  receiptMail,
  renewalReminderMail,
  thanksMail,
  volunteerAskMail,
  welcomeBackMail,
  welcomeMail,
  type Mail,
} from "./demoHistory";

export type PaymentMethod = "etransfer" | "cash" | "cheque" | "online";

/** A membership tier: what someone pays for. Real data reads it from `memberships.tier_id` → `tiers`. */
export interface TierRef {
  id: string;
  name: string;
}

/** What People shows for someone without a tier (added by hand, a prospect). */
export const NO_TIER = "No tier";

/** Their tier's name, or "No tier". */
export const tierLabel = (m: Pick<Member, "tier">) => m.tier?.name ?? NO_TIER;

/**
 * An amount as typed: "$25", "25.00", "1,200" or " 25 ". Strips the dollar sign and spaces (a client typed "$25" and it
 * was refused). Commas only count as thousands separators ("1,200"); "12,50" is refused rather than read as 1250. Null
 * when what's left isn't a positive amount with at most two decimals.
 */
export function parseAmount(text: string): number | null {
  const typed = text.replace(/[$\s]/g, "");
  if (typed.includes(",") && !/^\d{1,3}(,\d{3})*(\.\d{1,2})?$/.test(typed)) return null;
  const plain = typed.replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$|^\.\d{1,2}$/.test(plain)) return null;
  const n = Number(plain);
  return n > 0 ? n : null;
}

/** The kit's tag colours; `undefined` is the neutral grey tag. */
export type TagColor = KitTagColor | undefined;

/** The one running note on a member: staff edit it in place. */
export interface Note {
  /** The stored note's id (real data only), so saving edits it in place. */
  id?: string;
  text: string;
  updatedAt: string;
  by: string;
}

export interface Payment {
  id: string;
  amount: number;
  date: string;
  method: PaymentMethod;
  /** Real data: the moment it was paid or, for one an admin recorded on the day it was paid, recorded. Orders Activity within a day. */
  time?: string;
  note?: string;
  /**
   * A gifted membership: the extra amount a member chose to pay at sign-up. It goes into one pot that covers free
   * memberships for people from SDC's programs, never to a named person.
   */
  gift?: boolean;
  /** The tier a recorded payment was for, so Payments counts it under that tier. */
  tier?: TierRef;
  /**
   * Money that went back: a chargeback (their bank took a payment back) or, with `refund`, a payment reversed in
   * PayPal. Negative, as in Payments, so the lifetime contribution matches its total.
   */
  chargeback?: boolean;
  /** With `chargeback`: the payment was reversed in PayPal, not taken by their bank. Counted the same. */
  refund?: boolean;
  /** The PayPal charge it belongs to: a gifter's charge is two rows (their own membership and the gift), shown as two lines, the gift under the payment. */
  chargeId?: string;
  /** Came in not linked to anyone (another PayPal email); an admin matched it to them later. */
  matched?: { by: string; on: string };
}

/** The payment rows in a person's history: paid, a gifted membership, a chargeback. */
export const paymentKind = (p: Payment) => (p.chargeback ? "chargeback" : p.gift ? "gift" : "payment");

/**
 * What a person's Activity shows, and nothing else (PM, 28 Nov): emails sent to them, payments (rows of their own,
 * from `Member.payments`; "payment" items here are the attempts that moved no money: a declined card, payments
 * stopped), how they joined, referrals, one line per saved tag change, and community survey answers. Also (PM, 28 Nov):
 * "cancelled", and "status" for unsubscribed, resubscribed, an email bounced, name edited and email edited.
 */
export type ActivityKind = "email" | "referral" | "joined" | "tag" | "payment" | "survey" | "cancelled" | "status";

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  title: string;
  at: string;
  /** Real data: the moment it happened (a timestamp), which orders the rows within a day. */
  time?: string;
  detail?: string;
  /** Emails only: the message as sent, without the footer. */
  body?: string;
  /** Emails only: which email SDC sends this is (e.g. "monthly-update"), so repeats can be folded together. */
  template?: string;
}

/**
 * Newest first. Within a day the stored times decide; without them (demo data), or at the same moment, "Joined" goes
 * last since everything else follows it.
 */
export function newestFirst(a: Pick<ActivityItem, "kind" | "at" | "time">, b: Pick<ActivityItem, "kind" | "at" | "time">): number {
  if (a.at !== b.at) return a.at < b.at ? 1 : -1;
  const later = a.time && b.time ? Date.parse(b.time) - Date.parse(a.time) : 0;
  return later || (a.kind === "joined" ? 1 : 0) - (b.kind === "joined" ? 1 : 0);
}

/** "A", "A and B", "A, B and C". */
export function listWords(items: string[]): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/**
 * One saved tag change as one Activity line: "Tagged Volunteer and Board", "Removed tag Board", or both on one line.
 * Written only when the editing session commits (Save tags), never while editing.
 */
export function tagLine(added: string[], removed: string[]): string {
  const off = removed.length === 1 ? `tag ${removed[0]}` : `tags ${listWords(removed)}`;
  if (added.length && removed.length) return `Tagged ${listWords(added)}, removed ${off}`;
  if (added.length) return `Tagged ${listWords(added)}`;
  return `Removed ${off}`;
}

export interface Member {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  /** When they started. */
  joinedAt: string;
  /** `memberships.ends_at`. Unset for someone who isn't a member now. */
  endsAt?: string;
  /** Real data: the day PayPal charges their active subscription next. */
  renewsOn?: string;
  /** Set when they cancelled: they leave the members list but stay findable. */
  cancelledAt?: string;
  /** Their PayPal payment failed (real data): the status and the token for the link that fixes it. */
  paymentProblem?: { status: "payment_problem" | "suspended"; updateToken: string };
  /** Real data: PayPal holds a subscription it can bill, so their tier is PayPal's. Unset on demo data. */
  payPalLive?: boolean;
  /** Their membership tier; none for people added by hand without one (prospects). */
  tier?: TierRef;
  /** False once they unsubscribe from member emails. They are still a member. */
  subscribed: boolean;
  /** In the order an admin put them (drag in the panel): the list shows the first two. New tags go last. */
  tags: string[];
  /** When each tag was added (ISO date), by tag name. */
  tagAddedAt?: Record<string, string>;
  note?: Note;
  payments: Payment[];
  activity: ActivityItem[];
  howJoined: string;
  address?: string;
  /** Intake form answers, worded as the form's choices. Every question is optional. */
  intake?: { interests?: string[]; ways?: string[]; location?: string; time?: string; hopes?: string; answeredAt: string };
  /** Every community survey response: their intake form answers (version 1) and any since. The panel shows these; the filters read `intake`. */
  survey?: ResponseDetail[];
  referredBy?: string;
  referrals: string[];
}

/**
 * The demo's "today", fixed so server and client render the same dates. With real data this is only a fallback, read
 * when the module loads: the People screen takes today from the request instead (`PeopleInitial.today`, page.tsx).
 */
export const TODAY = DEMO_DATA
  ? DEMO_TODAY
  : new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export const methodLabel: Record<PaymentMethod, string> = {
  etransfer: "E-transfer",
  cash: "Cash",
  cheque: "Cheque",
  online: "Online",
};


/* ---------- dates and money ---------- */

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);

export function addMonths(iso: string, months: number): string {
  const d = toDate(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return toIso(d);
}

export function addDays(iso: string, days: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

/** Days from `a` to `b`. */
export const diffDays = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);

export function formatDate(iso: string, withYear = true): string {
  return toDate(iso).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: withYear ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

export function formatMoney(n: number): string {
  const cents = n % 1 !== 0;
  return `$${n.toLocaleString("en-CA", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
}

export const fullName = (m: Pick<Member, "firstName" | "lastName" | "email">) =>
  [m.firstName, m.lastName].filter(Boolean).join(" ") || m.email;

/** True for someone paying through PayPal: still a member with a subscription PayPal can bill (on demo data, their latest payment was online). The server enforces the same rule. */
export function paysThroughPayPal(m: Member): boolean {
  if (m.cancelledAt) return false;
  if (m.payPalLive !== undefined) return m.payPalLive;
  const latest = m.payments.reduce<Member["payments"][number] | undefined>((a, p) => (!a || p.date > a.date ? p : a), undefined);
  return latest?.method === "online";
}

/** "Renews" with PayPal's next billing day for an active subscription (demo: whoever pays online), else "Ends" with the membership's end date. */
export function membershipDateLine(m: Member): string | null {
  if (!m.endsAt || m.cancelledAt) return null;
  const renewsOn = m.payPalLive === undefined ? (paysThroughPayPal(m) ? m.endsAt : undefined) : m.renewsOn;
  return renewsOn ? `Renews ${formatDate(renewsOn)}` : `Ends ${formatDate(m.endsAt)}`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;


/**
 * The date of the most recent email actually sent to this person (automatic or one-off), or undefined if none.
 * Read from the same send log the person's Activity shows, so the column and the panel always agree.
 * Emails dated after the demo's today are scheduled, not sent, so they don't count.
 */
export function lastEmailedAt(m: Pick<Member, "activity">): string | undefined {
  let last: string | undefined;
  for (const a of m.activity) if (a.kind === "email" && a.at <= TODAY && (!last || a.at > last)) last = a.at;
  return last;
}

/** Lifetime contribution: everything they have paid, gifted memberships included. */
export const totalPaid = (m: Pick<Member, "payments">) => m.payments.reduce((sum, p) => sum + p.amount, 0);

/** The payments for gifted memberships. */
export const giftsGiven = (m: Pick<Member, "payments">) => m.payments.filter((p) => p.gift);

/**
 * Pays for a gifted membership: a payment of theirs included one, and it went through. Shown beside their tier and
 * chosen like one (src/features/tiers/gifted.ts). A pending or declined payment is never in `payments`, so it doesn't
 * count. Real data records no gifts yet, so on real data this is always false and the screens show nothing.
 */
export const hasGiftedMembership = (m: Pick<Member, "payments">) => m.payments.some((p) => p.gift && !p.chargeback && p.amount > 0);

/**
 * The join line, with its source when known: "Joined through <signup link>", "Joined through a referral from
 * <person>", "Added by an admin", "Imported" (a spreadsheet or the old list), or plain "Joined".
 */
export function joinedTitle(o: { howJoined: string; link?: string; referredBy?: string }): string {
  if (o.referredBy) return `Joined through a referral from ${o.referredBy}`;
  if (o.link) return `Joined through ${o.link}`;
  if (o.howJoined === "Added by an admin") return "Added by an admin";
  if (o.howJoined === "Imported" || o.howJoined === "Existing list") return "Imported";
  return "Joined";
}


/** The demo's tiers: the world's (src/lib/demo/world.ts), the same names, ids and costs as Payments. */
export const demoTiers: (TierRef & { price: number })[] = DEMO_TIERS.map((t) => ({ id: t.id, name: t.name, price: t.price }));

/* ---------- demo members ----------
 * Built once at module load from the demo world's cast (src/lib/demo/world.ts): the same people, tiers, tags,
 * payments and automatic emails every other screen shows. A seeded generator (no Math.random) only adds the routine
 * history the world doesn't track (old monthly updates, event invitations, receipts), the same on server and browser.
 */

export const demoTags: { name: string; color: TagColor }[] = DEMO_TAGS;

const rand = mulberry32(20261024);
const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
const chance = (p: number) => rand() < p;

const minD = (a: string, b: string) => (a < b ? a : b);

type Intake = NonNullable<Member["intake"]>;

const labelOf = (choices: { id: string; label: string }[], id: string | undefined) => choices.find((c) => c.id === id)?.label;

/** What they've answered in the survey and the intake form, latest answers first, worded as the form's choices. */
function intakeOf(p: CastPerson): Intake | undefined {
  if (!p.survey?.length) return undefined;
  const byDate = [...p.survey].sort((a, b) => a.on.localeCompare(b.on));
  const a: SurveyAnswers = Object.assign({}, ...byDate.map((r) => r.answers));
  const out: Intake = { answeredAt: byDate[byDate.length - 1].on };
  const topics = (a.topics ?? []).map((id) => labelOf(topicChoices, id)).filter((x): x is string => !!x);
  if (a.topicOther) topics.push(`Other: ${a.topicOther}`);
  if (topics.length) out.interests = topics;
  const ways = (a.ways ?? []).map((id) => labelOf(wayChoices, id)).filter((x): x is string => !!x);
  if (a.wayOther) ways.push(`Other: ${a.wayOther}`);
  if (ways.length) out.ways = ways;
  const location = labelOf(locationChoices, a.location);
  if (location) out.location = location;
  const time = labelOf(timeChoices, a.time);
  if (time) out.time = time;
  if (a.hopes) out.hopes = a.hopes;
  return out;
}

/** Items the generator may drop to keep a short history short. Everything else stays. */
const droppable = new Set<string>();
let activityCount = 0;
const aid = () => `a${++activityCount}`;

function nextAnniversary(joinedAt: string): string {
  let end = addMonths(joinedAt, 12);
  while (end < TODAY) end = addMonths(end, 12);
  return end;
}

function build(p: CastPerson): Member {
  const first = p.first;
  const periods = periodsOf(p);
  const canMail = (d: string) => (!p.unsubscribedAt || d < p.unsubscribedAt) && (!p.bouncedAt || d < p.bouncedAt);

  const items: ActivityItem[] = [];
  const add = (k: ActivityKind, title: string, at: string, o: { detail?: string; body?: string; template?: string; drop?: boolean } = {}) => {
    if (at > TODAY) return;
    const item: ActivityItem = { id: aid(), kind: k, title, at };
    if (o.detail) item.detail = o.detail;
    if (o.body) item.body = o.body;
    if (o.template) item.template = o.template;
    if (o.drop) droppable.add(item.id);
    items.push(item);
  };
  const mail = (m: Mail, at: string, o: { detail?: string; drop?: boolean } = {}) => add("email", m.title, at, { body: m.body, template: m.template, ...o });
  /* Before automatic emails started, the old system sent the welcome and the monthly update; since then the Outbox does. */
  const oldSystem = (d: string) => d < AUTOMATIC_EMAILS_SINCE;

  periods.forEach((period, pi) => {
    const wEnd = minD(period.end ?? TODAY, TODAY);
    if (pi === 0) {
      const referrer = castById(p.referredBy);
      add("joined", joinedTitle({ howJoined: p.howJoined, link: DEMO_LINKS.find((l) => l.id === p.source)?.name, referredBy: referrer && `${referrer.first} ${referrer.last}` }), period.start);
      if (oldSystem(period.start)) mail(welcomeMail(first, int(0, 2)), period.start);
    } else {
      /* Rejoining is joining again: the backend records another join, not a separate kind of event. */
      add("joined", joinedTitle({ howJoined: "Website" }), period.start);
      mail(welcomeBackMail(first), period.start);
    }

    let cur = addMonths(`${period.start.slice(0, 7)}-01`, 1);
    while (cur <= wEnd && oldSystem(cur)) {
      if (canMail(cur) && chance(0.85)) mail(monthlyMail(first, Number(cur.slice(0, 4)), Number(cur.slice(5, 7)) - 1), cur, { drop: true });
      cur = addMonths(cur, 1);
    }

    for (let y = Number(period.start.slice(0, 4)); y <= Number(wEnd.slice(0, 4)); y++) {
      const agm = `${y}-10-01`;
      if (agm > period.start && agm <= wEnd && canMail(agm)) mail(agmMail(first, y, int(0, 1)), agm, { drop: true });
      const report = `${y}-06-12`;
      if (report > period.start && report <= wEnd && canMail(report) && chance(0.6)) mail(annualReportMail(first), report, { drop: true });
    }

    for (const e of DEMO_EVENTS) {
      if (e.date > wEnd) break;
      if (e.date < period.start) continue;
      const when = formatDate(e.date, false);
      const inviteAt = addDays(e.date, -12);
      const invited = inviteAt > period.start && canMail(inviteAt) && chance(0.6);
      if (invited) mail(inviteMail(first, e, when, int(0, 2)), inviteAt, { drop: true });
      if (invited && chance(0.5)) mail(eventReminderMail(first, e, when, int(0, 3)), addDays(e.date, -1), { drop: true });
      const askAt = addDays(e.date, -21);
      /* Invitations only: SDC doesn't record who came to an event, so there is no "attended" activity (client, 27 Nov). */
      if (e.ask && askAt > period.start && canMail(askAt) && chance(0.35)) mail(volunteerAskMail(first, e, when, int(0, 1)), askAt, { drop: true });
    }

    if (period.end && period.end <= TODAY) {
      add("cancelled", "Cancelled membership", period.end);
      mail(endedMail(first, formatDate(period.end)), period.end, { drop: true });
    }
  });

  /* Payments: the world's, the same rows Payments shows. A declined card brought no money, so it isn't a payment: it's
     an Activity line, and so is PayPal giving up (payments stopped). */
  const payments: Payment[] = [];
  const all = paymentsOf(p);
  const declined = all.filter((x) => x.kind === "declined");
  const stopped = p.renewal?.then === "stopped";
  if (stopped && declined.length) {
    /* Pushed first so it sits above the last declined card on the same day. */
    add("payment", "Payments stopped", declined[declined.length - 1].date, { detail: `PayPal won't try again after ${plural(declined.length, "declined card")}` });
  }
  declined.forEach((x, i) => {
    const last = stopped && i === declined.length - 1;
    add("payment", "Card declined", x.date, { detail: last ? "No money received" : "No money received · PayPal will try again" });
  });
  const own = all.filter((x) => x.kind !== "declined");
  own.forEach((x) => {
    const t = tierById(x.tierId);
    payments.push({
      id: x.id,
      amount: x.amount,
      date: x.date,
      method: x.method,
      chargeId: x.chargeId,
      ...(x.kind === "gift" ? { gift: true } : {}),
      // A chargeback is a negative row, as in Payments, so the lifetime contribution matches its total.
      ...(x.kind === "reversal" ? { chargeback: true } : {}),
      ...(x.matched ? { matched: x.matched } : {}),
      ...(t ? { tier: { id: t.id, name: t.name } } : {}),
    });
  });
  own.filter((x) => x.kind === "payment").forEach((x, k) => {
    const charged = own.filter((y) => y.chargeId === x.chargeId).reduce((s, y) => s + y.amount, 0);
    mail(receiptMail(first, formatMoney(charged), formatDate(x.date), int(0, 1)), x.date, { drop: k > 0 });
    if (k > 0) {
      mail(thanksMail(first, k, int(0, 2)), x.date, { drop: true });
      mail(renewalReminderMail(first, formatMoney(charged), formatDate(x.date)), addDays(x.date, -14), { drop: true });
    }
  });
  payments.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const lastDay = minD(p.cancelledAt ?? TODAY, TODAY);
  const span = diffDays(p.joinedAt, lastDay) - 25;
  for (let i = 0; i < (p.personal ?? 0) && span > 0; i++) {
    mail(personalMail(first, int(0, 4)), addDays(p.joinedAt, 20 + int(0, span)), { detail: "Sent by Suhanya" });
  }
  for (const x of p.extraEmails ?? []) add("email", x.title, x.at, { detail: `Sent by ${x.by}`, body: x.body });

  /* Every email the Outbox sent them: its automatic emails, with the same subject and message. */
  for (const s of DEMO_SENDS) {
    if (s.personId !== p.id || s.status !== "sent") continue;
    const text = emailText(s.emailId);
    if (!text) continue;
    const referred = castById(s.referredId);
    add("email", fillText(text.subject, p, referred), s.date, { body: fillText(text.body, p, referred), template: s.emailId });
  }

  /* One line per saved tag change: tags added on the same day were one save. */
  const tagAddedAt: Record<string, string> = {};
  const byDay = new Map<string, string[]>();
  for (const [name, date] of Object.entries(p.tags ?? {})) {
    tagAddedAt[name] = date;
    byDay.set(date, [...(byDay.get(date) ?? []), name]);
  }
  for (const [date, names] of byDay) add("tag", tagLine(names, []), date);
  for (const x of p.invited ?? []) add("referral", `Referred ${x.name}`, x.on);
  /* Community survey answers: one line per response; the answers are on the Community survey tab. */
  for (const r of demoSurveyForMember(p.id)) {
    const at = (r.completedAt ?? r.lastActivityAt).slice(0, 10);
    add("survey", r.completedAt ? "Filled in the community survey" : "Answered part of the community survey", at, { detail: `Version ${r.versionNumber}` });
  }
  if (p.unsubscribedAt) add("status", "Unsubscribed from emails", p.unsubscribedAt);
  if (p.bouncedAt) add("status", "An email bounced", p.bouncedAt);
  for (const e of p.edited ?? []) add("status", e.what === "name" ? "Name edited" : "Email edited", e.on, { detail: `Was ${e.was} · By ${e.by}` });

  const t = currentTier(p);
  const tierRef = tierById(t?.tierId);
  const member: Member = {
    id: p.id,
    firstName: p.first,
    lastName: p.last,
    email: p.email,
    joinedAt: p.joinedAt,
    endsAt: isCancelled(p) ? undefined : nextAnniversary(p.joinedAt),
    cancelledAt: isCancelled(p) ? p.cancelledAt : undefined,
    tier: tierRef ? { id: tierRef.id, name: tierRef.name } : undefined,
    subscribed: !p.unsubscribedAt,
    tags: Object.keys(p.tags ?? {}),
    tagAddedAt: Object.keys(tagAddedAt).length ? tagAddedAt : undefined,
    note: p.note,
    payments,
    activity: items,
    howJoined: p.howJoined,
    address: p.address,
    intake: intakeOf(p),
    referrals: [],
  };
  const survey = demoSurveyForMember(p.id);
  if (survey.length) member.survey = survey;
  return member;
}

const byNewest = <T extends { at: string }>(a: T, b: T) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0);

/** Keep a history to `cap` items by dropping routine emails at random, older ones first. */
function trim(m: Member, cap: number) {
  const over = m.activity.length - cap;
  if (over <= 0) return;
  const scored = m.activity.filter((a) => droppable.has(a.id)).map((a) => ({ id: a.id, score: rand() * (1 + diffDays(a.at, TODAY)) }));
  scored.sort((a, b) => b.score - a.score);
  const gone = new Set(scored.slice(0, over).map((x) => x.id));
  m.activity = m.activity.filter((a) => !gone.has(a.id));
}

/** The cast, in the world's order: Dan Petrov is m1. */
export const demoMembers: Member[] = CAST.map(build);

/* Referrals: the link on both sides, and the "joined from their invite" item. The thank-you email is the Outbox's. */
for (const p of CAST) {
  if (!p.referredBy) continue;
  const referrer = demoMembers.find((m) => m.id === p.referredBy);
  const referred = demoMembers.find((m) => m.id === p.id);
  if (!referrer || !referred) continue;
  referred.referredBy = fullName(referrer);
  referrer.referrals.push(fullName(referred));
  if (p.referredOn) referrer.activity.push({ id: aid(), kind: "referral", title: `Referred ${fullName(referred)}`, at: p.referredOn });
  referrer.activity.push({ id: aid(), kind: "referral", title: `${fullName(referred)} joined from their invite`, at: referred.joinedAt });
}

demoMembers.forEach((m, i) => {
  const cap = CAST[i].cap ?? 30;
  trim(m, cap);
  m.activity.sort(byNewest);
});
