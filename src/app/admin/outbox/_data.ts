/**
 * The Outbox's model, and its demo data. With NEXT_PUBLIC_DEMO_DATA=1 the screen runs on the seed below, made from
 * the demo world (src/lib/demo/world.ts): its people, its automatic emails and the sends they made, so People's
 * activity shows the same emails as sent. Otherwise page.tsx loads the real Outbox (src/features/outbox/queries.ts)
 * into these same types.
 */

import type { JSONContent } from "@tiptap/react";
import { VARIABLES } from "@/app/design/email-editor/variables";
import { whyLines, type WhyLine } from "@/features/automatic-emails/why";
import { DEMO_DATA } from "@/lib/demoData";
import { automaticEmailHref as emailHref } from "@/lib/links";
import { GIFTED_MEMBERSHIP, GIFTED_TIER_ID } from "@/features/tiers/gifted";
import { CAST, DEMO_EMAILS, DEMO_SENDS, DEMO_TODAY, currentTier, diffDays, latestJoin, nameOf, paymentsOf, tierById, type WorldEmail } from "@/lib/demo/world";
import { docToPlainText, fillDoc, templateDocs } from "./_emailDoc";

/** An automatic email's id (the demo's are "thanks", "big", ...). */
export type TemplateKey = string;

/** Where an automatic email opens. */
export const automaticEmailHref = (key: TemplateKey) => emailHref(key);

/*
 * An automatic email's rule, in the Automatic Emails editor's words (gaurav/design-automatic-emails):
 * When = what starts it (a member joins, a tag is added, a monthly schedule, a one-off) plus a delay;
 * Who = audience conditions. "only" is OR (any one tag), "require" is AND (every tag), "never" subtracts last.
 * Simplified: the editor's "joined between" condition isn't modelled here.
 */
export type Trigger =
  /** referral: the real "joins with / without a referral" triggers; the demo leaves it out. */
  | { kind: "joins"; referral?: "any" | "with" | "without" }
  | { kind: "tag"; tag: string }
  | { kind: "monthly"; day: number }
  | { kind: "one_off"; by: string }
  | { kind: "refers" }
  | { kind: "referral_joins" }
  /** Sends once, on a set date (the automatic email's `on_date` trigger). */
  | { kind: "date" }
  /** Starts when someone cancels their membership. */
  | { kind: "cancelled" };
export type DelayUnit = "days" | "weeks" | "months" | "years";
export interface Rule {
  trigger: Trigger;
  /** How long after the trigger it sends; null sends within 24 hours. Monthly and one-off emails have none. */
  delay: { n: number; unit: DelayUnit } | null;
  /** `tiers`: on any of these tier names, "Gifted membership" included. Demo only: real rules have no tiers yet. */
  audience: { only: string[]; require: string[]; never: string[]; tiers?: string[] };
}

export interface Template {
  key: TemplateKey;
  name: string;
  /** The subject as plain text ("Welcome, [First name]"). */
  subject: string;
  /** The demo's message as plain text with bracketed labels; empty for a real email, which has `bodyDoc`. */
  body: string;
  /** A real email's subject and message as the Email Editor stored them. The demo builds them from the text. */
  subjectDoc?: JSONContent;
  bodyDoc?: JSONContent;
  rule: Rule;
}

/** A template's subject and message as Email Editor documents. */
export const docsOf = (t: Template): { subject: JSONContent; body: JSONContent } =>
  t.subjectDoc && t.bodyDoc ? { subject: t.subjectDoc, body: t.bodyDoc } : templateDocs(t);

export interface Member {
  id: string;
  name: string;
  first: string;
  /** Real data: the last name on file. The demo derives it from `name`. */
  last?: string;
  email: string;
  tags: string[];
  /** Demo only: their tier's name, and whether they pay for a gifted membership, for "Why this email". */
  tier?: string;
  gifted?: boolean;
  /** When they joined, in days from today (negative: in the past); null when it isn't on file. Demo emails that react to joining override this. */
  since: number | null;
  /** State lab Partial data: no name on file, so `name` holds the email address and `first` is "there". */
  unnamed?: boolean;
}

/** review: waiting for an admin. scheduled/pending: going out on its day. couldnt: failed. sent/removed: history. */
export type SendStatus = "review" | "scheduled" | "pending" | "couldnt" | "sent" | "removed";

/** Why a send failed: nobody approved it in time, our system failed, or the address bounced. */
export type FailReason = "admin" | "platform" | "bounce";

export interface Send {
  id: string;
  /** Real data: the occurrence and person this send is (the id is `${occurrenceId}:${personId}`). */
  occurrenceId?: string;
  personId?: string;
  /** Real data: when the trigger happened for this member (joined, tag added), in days from today; null when unknown. */
  eventDay?: number | null;
  member: number;
  template: TemplateKey;
  /** Days from today: negative is past, 0 is today. */
  day: number;
  status: SendStatus;
  fail?: FailReason;
  /** Set once the email is edited for this person; null means it follows the template. The Email Editor's own documents (TipTap JSON), so formatting is kept. */
  subject: JSONContent | null;
  body: JSONContent | null;
}

/** The demo's "today". Every send's day is counted from here. */
export const TODAY = new Date(Number(DEMO_TODAY.slice(0, 4)), Number(DEMO_TODAY.slice(5, 7)) - 1, Number(DEMO_TODAY.slice(8, 10)));

/** Real data: the server's today (YYYY-MM-DD), which every send's `day` was counted from. Set by the Outbox screen. */
let serverToday: string | null = null;

/** The Outbox screen hands over its server's today (on every render, before its rows), so row dates match the calendar's instead of following this device's clock. */
export function setServerToday(today: string | null) {
  serverToday = today;
}

const midnightOf = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** Today as a local midnight: the demo's TODAY, or for real data the server's today (Waterloo Region). Every send's `day` counts from it. */
export function todayDate(): Date {
  if (DEMO_DATA) return new Date(TODAY);
  if (serverToday) return midnightOf(serverToday);
  return midnightOf(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date()));
}
/** State lab "Today is a Sunday": the same demo, with today moved to the Sunday before. */
export const SUNDAY_TODAY = new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() - TODAY.getDay());
/** Every email goes out together, once a day. */
export const SEND_TIME = "10:30 AM";
/** The Outbox shows this many days ahead. */
export const LAST_DAY = 30;

/** A demo world automatic email as an Outbox rule. */
function ruleOf(e: WorldEmail): Rule {
  const trigger: Trigger =
    e.trigger === "tag" ? { kind: "tag", tag: e.tag ?? "" }
    : e.trigger === "ref_joins" ? { kind: "referral_joins" }
    : e.trigger === "join_ref" ? { kind: "joins", referral: "with" }
    : { kind: "joins" };
  return {
    trigger,
    delay: e.delay ? { n: e.delay.n, unit: e.delay.unit } : null,
    audience: {
      only: e.audience.only ?? [],
      require: e.audience.require ?? [],
      never: e.audience.never ?? [],
      tiers: (e.audience.tiers ?? []).map((id) => (id === GIFTED_TIER_ID ? GIFTED_MEMBERSHIP : (tierById(id)?.name ?? id))),
    },
  };
}

/** The world writes a paragraph a line; the Outbox's text has a blank line between paragraphs. */
const paragraphs = (text: string) => text.split("\n").join("\n\n");

/** The published automatic emails, keyed by the Automatic emails id: every Outbox row opens one that exists. */
export const TEMPLATES: Record<TemplateKey, Template> = Object.fromEntries(
  DEMO_EMAILS.filter((e) => e.state === "published").map((e): [TemplateKey, Template] => [
    e.id,
    { key: e.id, name: e.name, subject: e.subject, body: paragraphs(e.body), rule: ruleOf(e) },
  ]),
);

export const TEMPLATE_KEYS = Object.keys(TEMPLATES) as TemplateKey[];

/* State lab filler tags (Many items): none of them is in an automatic email's rule, so "Why this email" still holds. */
const FILLER_TAGS = [
  "Newsletter", "Gala 2025", "Food bank", "Youth program", "Mentor", "New member", "Corporate partner", "Speaker",
  "Committee: Events", "Committee: Finance", "Waterloo", "Kitchener", "Cambridge", "French speaker", "Monthly donor", "Ride for Refuge",
];

/** A member has 5 to 10 tags: the rule-relevant ones they already have, topped up from the filler vocabulary. Same result every time for the same index. */
export function withDemoTags(index: number, tags: string[]): string[] {
  const target = Math.max(tags.length, 5 + ((index * 7 + 3) % 6));
  const out = [...tags];
  for (let k = 0; out.length < target && k < FILLER_TAGS.length * 2; k++) {
    const t = FILLER_TAGS[(index * 5 + k * 3) % FILLER_TAGS.length];
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

/** The demo world's cast, in its order: a send's `member` is the index here. */
export const MEMBERS: Member[] = CAST.map((p) => {
  const tier = tierById(currentTier(p)?.tierId);
  return {
    id: p.id,
    name: nameOf(p),
    first: p.first,
    last: p.last,
    email: p.email,
    tags: Object.keys(p.tags ?? {}),
    ...(tier ? { tier: tier.name } : {}),
    ...(paymentsOf(p).some((x) => x.kind === "gift") ? { gifted: true } : {}),
    since: -diffDays(latestJoin(p), DEMO_TODAY),
  };
});

/** Days of sent history the demo keeps, so past days on the calendar have counts. */
const HISTORY_DAYS = 30;

/** The world's sends: everything still to go out, and the last month of sent ones. */
export function seedSends(): Send[] {
  const index = new Map(CAST.map((p, i) => [p.id, i]));
  return DEMO_SENDS.flatMap((s): Send[] => {
    const day = diffDays(DEMO_TODAY, s.date);
    const member = index.get(s.personId);
    if (member === undefined || !TEMPLATES[s.emailId]) return [];
    if (s.status === "sent" && day < -HISTORY_DAYS) return [];
    return [{ id: s.id, member, template: s.emailId, day, status: s.status, fail: s.fail, subject: null, body: null }];
  });
}

export const isLive = (s: Send) => s.status !== "sent" && s.status !== "removed";
/** Going out inside the Outbox's window: today up to LAST_DAY. */
export const isUpcoming = (s: Send) => s.day >= 0 && s.day <= LAST_DAY;
export const isPastDue = (s: Send) => s.status === "review" && s.day < 0;

/** The status tint a send gets in the list. */
export function sendTone(s: Send): "danger" | "warning" | undefined {
  if (s.status === "couldnt") return "danger";
  if (isPastDue(s)) return "warning";
  return undefined;
}

export const isEdited = (s: Send) => s.subject != null || s.body != null;
/** The subject and message this send will go out with, as Email Editor documents: its own edit, or the template's. */
export const subjectOf = (s: Send, templates: Record<TemplateKey, Template>): JSONContent => s.subject ?? docsOf(templates[s.template]).subject;
export const bodyOf = (s: Send, templates: Record<TemplateKey, Template>): JSONContent => s.body ?? docsOf(templates[s.template]).body;
/**
 * The fields of an email being edited, starting from what it is now, as plain text with this member's details in it.
 * A send is stored without personalized text: the backend fills it in when the send is created, so an edit is
 * always of the member's own words ("Hi Dev,"), never of "@First name".
 */
export const draftOf = (s: Send, m: Member, templates: Record<TemplateKey, Template>) => ({
  draftSubject: fillFor(subjectOf(s, templates), m),
  draftBody: fillFor(bodyOf(s, templates), m),
});

/** What a personalized-text chip says for this member. Join date counts back from `since`; referral details use the editor's examples (the demo has no referrals). */
function memberValue(id: string, m: Member): string {
  switch (id) {
    case "first_name":
      return m.first;
    case "full_name":
      return m.name;
    case "last_name":
      if (m.last !== undefined) return m.last;
      return m.unnamed ? "" : m.name.slice(m.first.length).trim();
    case "email":
      return m.email;
    case "join_date": {
      if (m.since == null) return "";
      const d = dayDate(m.since);
      return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
    }
    default:
      return VARIABLES.find((v) => v.id === id)?.example ?? "";
  }
}

/** The document with the member's details where it has personalized text. */
export const fillFor = (doc: JSONContent, m: Member) => fillDoc(doc, (id) => memberValue(id, m));
/** The template's subject and message as this member would get them: what an edit is compared with (and Reset goes back to). */
export const templateFor = (template: Template, m: Member) => {
  const docs = docsOf(template);
  return { subject: fillFor(docs.subject, m), body: fillFor(docs.body, m) };
};
/** The document as plain text with the member's details filled in (Gmail's compose link, subject length). */
export const plainFor = (doc: JSONContent, m: Member) => docToPlainText(doc, (id) => memberValue(id, m));

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The date n days from `today` (todayDate() unless the state lab moves it). */
export function dayDate(n: number, today: Date = todayDate()) {
  const d = new Date(today);
  d.setDate(d.getDate() + n);
  return d;
}

function ordinal(n: number) {
  const v = n % 100;
  return n + (v >= 11 && v <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
}

export function longDate(d: Date) {
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${ordinal(d.getDate())}`;
}

export const fmtDay = (n: number) => longDate(dayDate(n));
export const shortWeekdays = WEEKDAYS.map((w) => ({ full: w, short: w.slice(0, 3) }));

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "5 days", "3 weeks", "2 months". */
export function span(days: number) {
  if (days < 14) return plural(days, "day", "days");
  if (days < 60) return plural(Math.round(days / 7), "week", "weeks");
  return plural(Math.round(days / 30), "month", "months");
}

const ago = (days: number) => (days === 0 ? "today" : `${span(days)} ago`);

/** Day heading in the All tab: "Today (Tuesday, November 3rd)". */
export function dayLabel(n: number) {
  if (n === 0) return `Today (${fmtDay(0)})`;
  if (n === 1) return `Tomorrow (${fmtDay(1)})`;
  return fmtDay(n);
}

/** Opens Gmail's compose window with this email filled in, for sending by hand when our system fails. */
export function gmailComposeUrl(to: string, subject: string, body: string) {
  const q = new URLSearchParams({ view: "cm", fs: "1", to, su: subject, body });
  return `https://mail.google.com/mail/?${q.toString()}`;
}

/** The line under a recipient's name in the open email. */
export function timingLabel(s: Send) {
  if (s.status === "couldnt") return `Couldn't send ${ago(-s.day)}`;
  if (s.day < 0) return `${plural(-s.day, "day", "days")} past due`;
  if (s.day === 0) return "Sends today";
  return `Sends ${fmtDay(s.day)}`;
}

const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));

/** "Oct 3". */
export const shortDate = (d: Date) => `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;
/** "Oct 3, 2026". */
export const dateWithYear = (d: Date) => `${shortDate(d)}, ${d.getFullYear()}`;
/** "October 2026". */
export const monthYear = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

const DELAY_DAYS: Record<DelayUnit, number> = { days: 1, weeks: 7, months: 30, years: 365 };
/** Days between the trigger and the send (the demo counts a month as 30 days); within 24 hours counts as 1. */
const delayDays = (r: Rule) => (r.delay ? r.delay.n * DELAY_DAYS[r.delay.unit] : 1);

/**
 * The day (from today) this member joined, or null when it isn't on file. Real data has the join date itself;
 * in the demo an email that follows the join sets it, otherwise the member's own.
 */
export function joinedDay(m: Member, member: number, sends: Send[], templates: Record<TemplateKey, Template>): number | null {
  if (!DEMO_DATA) return m.since;
  for (const s of sends) {
    if (s.member !== member) continue;
    const rule = templates[s.template]?.rule;
    if (rule?.trigger.kind === "joins") return s.day - delayDays(rule);
  }
  return m.since;
}

const delayText = (r: Rule) => (r.delay ? `${plural(r.delay.n, r.delay.unit.slice(0, -1), r.delay.unit)} after` : "Within 24 hours after");

/** One audience condition, and the member's own tags that satisfy it (none for the every-member reason). */
export type WhoLine = WhyLine;
export interface Why {
  who: WhoLine[];
  /** The trigger, from the rule: "1 day after joining". */
  rule: string;
  /** The member's value for that trigger, and when it sends: "Joined Oct 8, 2026 · Sends Oct 9". */
  detail: string;
}

/**
 * Why this member got this email, derived from the automatic email's rule and the member's own data
 * (tags, join date, the date a tag was added). The rule is the template's, so a personalized email still shows it.
 */
export function whyOf(s: Send, m: Member, rule: Rule): Why {
  const { trigger, audience } = rule;
  // The same reasons as every screen that explains a send (features/automatic-emails/why.ts): what the person
  // matched, never what they lack (exclusions), and nothing for a tag they no longer have (PM, 27 Nov).
  const who: WhoLine[] = whyLines(audience, { tags: m.tags, tier: m.tier, gifted: m.gifted });

  const verb = s.status === "sent" ? "Sent" : s.status === "couldnt" || s.day < 0 ? "Due" : "Sends";
  const send = `${verb} ${shortDate(dayDate(s.day))}`;
  // Real data says when the trigger happened (null: not known, so only the send day shows); the demo counts back from the delay.
  const eventDay = s.eventDay !== undefined ? s.eventDay : s.day - delayDays(rule);
  const event = (label: string) => (eventDay == null ? send : `${label} ${dateWithYear(dayDate(eventDay))} · ${send}`);
  switch (trigger.kind) {
    case "joins": {
      const how = trigger.referral === "with" ? " through a referral" : trigger.referral === "without" ? " without a referral" : "";
      return { who, rule: `${delayText(rule)} joining${how}`, detail: event("Joined") };
    }
    case "tag":
      return { who, rule: `${delayText(rule)} the ${trigger.tag} tag is added`, detail: event("Tag added") };
    case "monthly":
      return { who, rule: `Monthly, on the ${ordinal(trigger.day)}`, detail: send };
    case "one_off":
      return { who, rule: "One-off email", detail: `Set up by ${trigger.by} · ${send}` };
    case "refers":
      return { who, rule: `${delayText(rule)} they refer someone`, detail: event("Referred someone") };
    case "referral_joins":
      return { who, rule: `${delayText(rule)} someone they referred joins`, detail: event("Their referral joined") };
    case "date":
      return { who, rule: "On a set date", detail: send };
    case "cancelled":
      return { who, rule: `${delayText(rule)} they cancel`, detail: event("Cancelled") };
  }
}

const STATUS_WORD: Record<SendStatus, string | null> = {
  sent: "Sent",
  scheduled: "Scheduled",
  pending: "Scheduled",
  review: "To review",
  couldnt: "Couldn't send",
  removed: null,
};

export interface OtherEmail {
  id: string;
  template: TemplateKey;
  day: number;
  /** "Oct 29", or "Today". */
  date: string;
  /** "Sent", "Scheduled", "To review", "Couldn't send". */
  status: string;
}

/** The member's other emails from the last and next 30 days, the 5 nearest to today in date order, and how many more there are. */
export function otherEmails(open: Send, sends: Send[]) {
  const all = sends
    .filter((s) => s.member === open.member && s.id !== open.id && STATUS_WORD[s.status] && s.day >= 0 && s.day <= 30)
    .sort((a, b) => a.day - b.day);
  const shown = all.slice(0, 5).sort((a, b) => a.day - b.day);
  return {
    items: shown.map((s): OtherEmail => ({ id: s.id, template: s.template, day: s.day, date: s.day === 0 ? "Today" : shortDate(dayDate(s.day)), status: STATUS_WORD[s.status]! })),
    more: all.length - shown.length,
  };
}
