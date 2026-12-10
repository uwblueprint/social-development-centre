/*
 * Demo data and rules for the automatic emails design, ported from Justin's prototype
 * (https://claude.ai/artifact/2cVQKQ7tmiNCGGewqRd1i6). The demo's emails, tags, tiers and members come from the demo
 * world (src/lib/demo/world.ts), so they match People, Tags and the Outbox.
 */

import type { JSONContent } from "@tiptap/react";
import type { TagColor } from "@/components/ui/Tag";
import { sortTagNames } from "@/lib/sortTags";
import { VARIABLES, isAvailable, variableById, type EmailMoment } from "@/app/design/email-editor/variables";
import { DELAY_MAX } from "@/features/automatic-emails/model";
import type { StoredAttachment } from "@/features/automatic-emails/files";
import { DEMO_DATA } from "@/lib/demoData";
import { GIFTED_MEMBERSHIP, GIFTED_TIER_ID } from "@/features/tiers/gifted";
import {
  CAST,
  DEMO_EMAILS,
  DEMO_SENDS,
  DEMO_TAGS,
  DEMO_TIERS,
  DEMO_TODAY,
  diffDays,
  isCancelled,
  latestJoin,
  nameOf,
  paymentsOf,
  tierById,
  currentTier,
  type WorldEmail,
} from "@/lib/demo/world";

export type Trigger = "join_any" | "join_noref" | "join_ref" | "refers" | "ref_joins" | "tag" | "on_date" | "cancelled";
export type Delay = "same" | "days";
export type Unit = "days" | "weeks" | "months" | "years";
export type JoinedOp = "any" | "before" | "after" | "between";
export type EmailState = "published" | "draft" | "trash";
export type Mode = "auto" | "review";

/*
 * Who gets the email. The logic is fixed, so there's nothing to set and nothing to get wrong:
 * - Same kind of condition = OR. Tags in "only" widen the audience: Volunteer or Board.
 * - Different kinds = AND. "Only Volunteer" and "joined after Jan 1" narrow each other.
 * - "require" (Must have) is AND within itself: the member needs every tag in it.
 * - "never" subtracts last.
 * - Tiers work like tags: "tier" is "on any of these tiers", "notTier" subtracts, like "never". A person has one
 *   tier (or none, who "notTier" never leaves out). "Gifted membership" is one more choice in the tier lists: it
 *   matches people who pay for a gifted membership, whatever their tier.
 * The admin adds conditions one kind at a time; each kind appears once, so rows never need merging.
 * More kinds (interests) can be added as rows later. Mistakes are read for intent,
 * never flagged: an empty condition is no filter, a tag lives in one list only (picking it in the
 * other moves it), swapped dates are swapped back, and a range with one date is open on that side.
 */
export type CondKind = "only" | "require" | "never" | "joined" | "tier" | "notTier";
export interface JoinedRule {
  op: JoinedOp;
  from: string;
  to: string;
}
export interface Audience {
  /** The conditions the admin added, in the order they added them. */
  rows: CondKind[];
  only: string[];
  /** Must have: the member needs every one of these tags. */
  require: string[];
  never: string[];
  joined: JoinedRule;
  /** On any of these tiers (names). Optional, so emails saved before tiers (the demo keeps its emails for the tab) still read. */
  tiers?: string[];
  /** Not on any of these tiers. */
  notTiers?: string[];
}
export const EVERYONE: Audience = { rows: [], only: [], require: [], never: [], joined: { op: "any", from: "", to: "" }, tiers: [], notTiers: [] };

export interface AutomaticEmail {
  id: string;
  name: string;
  trigger: Trigger;
  tag: string;
  delay: Delay;
  days: string;
  unit?: Unit;
  /** The day an on_date email sends ("2026-12-15"), or empty until one is picked. */
  sendOn?: string;
  /** True once the admin has typed in the delay number; after that, changing the unit keeps their number. */
  daysEdited?: boolean;
  audience: Audience;
  mode: Mode;
  state: EmailState;
  /** The subject as plain text ("Welcome, [First name]"), for the list and checks. Mirrors subjectDoc. */
  subject: string;
  /** Subject and message as Email Editor JSON. A seed without subjectDoc builds it from `subject`. */
  subjectDoc?: JSONContent;
  body?: JSONContent;
  /** How many files are attached (the editor owns the files themselves). */
  attachments?: number;
  /** Real data: the attachments saved on the email, for the editor to open with. */
  files?: StoredAttachment[];
  /** Outbox emails someone edited, approved, or that are waiting for review. Drives the unpublish warning. */
  edited: number;
  approved: number;
  waiting: number;
  wasPublished?: boolean;
  /** What the email is, in a line: shown under the name on the list. */
  description?: string;
  /** Legally required emails can also go to people who unsubscribed (they're still members). */
  sendToUnsubscribed?: boolean;
  /**
   * The id this email had before its first save (a new email is only created in the database once it changes).
   * The screen keys the editor by it, so getting the real id doesn't rebuild the editor mid-typing.
   */
  clientKey?: string;
  /** Real data: the tier ids the email loaded with, so a save writes the same ids back for the names still chosen. */
  tierIds?: { tiers: string[]; notTiers: string[] };
}

/** The demo clock: today at noon, so send dates and the Join date default agree. Seed data is relative to it. On demo
 * data it's the demo world's today; otherwise the real today. */
export const TODAY = (() => {
  const d = DEMO_DATA ? new Date(`${DEMO_TODAY}T00:00:00`) : new Date();
  d.setHours(12, 0, 0, 0);
  return d;
})();

/** Member tags and their colours: the demo world's. */
const TAG_COLORS: Record<string, TagColor> = Object.fromEntries(DEMO_TAGS.flatMap((t) => (t.color ? [[t.name, t.color]] : [])));

/** Tags for dropdowns, in the one tag order (src/lib/sortTags.ts). */
export const TAGS = sortTagNames(DEMO_TAGS.map((t) => t.name), TAG_COLORS);

/** The demo's membership tiers, cheapest first (the same as the Payments demo), then "Gifted membership", chosen like a tier. */
export const TIERS = [...DEMO_TIERS.map((t) => t.name), GIFTED_MEMBERSHIP];

export function tagColor(tag: string): TagColor | undefined {
  return TAG_COLORS[tag];
}

export interface Member {
  n: string;
  d: number;
  tags: string[];
  /** Their membership tier; none for someone who hasn't chosen one. */
  tier?: string;
  /** Their payment included a gifted membership, and it went through. */
  gifted?: boolean;
  ref?: boolean;
  /** Demo events, in days ago: when this member last referred someone, when that referral joined, and when each tag was added. */
  referredDaysAgo?: number;
  referralJoinedDaysAgo?: number;
  tagsAdded?: Record<string, number>;
  /** Their address; derived from the name when missing. */
  email?: string;
}

/**
 * The people automatic emails can reach today: the demo world's members who haven't cancelled, unsubscribed or
 * bounced. Days are counted from their latest join (a rejoin counts).
 */
export const MEMBERS: Member[] = CAST.filter((p) => !isCancelled(p) && !p.unsubscribedAt && !p.bouncedAt).map((p) => {
  const ago = (date: string) => diffDays(date, DEMO_TODAY);
  const referrals = CAST.filter((r) => r.referredBy === p.id).map((r) => r.joinedAt).sort();
  const latest = referrals.at(-1);
  const tier = tierById(currentTier(p)?.tierId);
  return {
    n: nameOf(p),
    email: p.email,
    d: ago(latestJoin(p)),
    tags: Object.keys(p.tags ?? {}),
    ...(tier ? { tier: tier.name } : {}),
    ...(paymentsOf(p).some((x) => x.kind === "gift") ? { gifted: true } : {}),
    ...(p.referredBy ? { ref: true } : {}),
    ...(latest ? { referredDaysAgo: ago(latest), referralJoinedDaysAgo: ago(latest) } : {}),
    tagsAdded: Object.fromEntries(Object.entries(p.tags ?? {}).map(([t, d]) => [t, ago(d)])),
  };
});

export const TRIGGER_OPTIONS: { value: Trigger; label: string; group: string }[] = [
  { value: "join_any", label: "a member joins (any way)", group: "Joining" },
  { value: "join_noref", label: "a member joins without a referral", group: "Joining" },
  { value: "join_ref", label: "a member joins through a referral", group: "Joining" },
  { value: "refers", label: "a member refers someone", group: "Referrals" },
  { value: "ref_joins", label: "a member's referral joins", group: "Referrals" },
  { value: "tag", label: "a tag is added to a member", group: "Tags" },
  { value: "on_date", label: "a set date", group: "Date" },
  { value: "cancelled", label: "a member cancels", group: "Cancelling" },
];



const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Which personalized text an email can use depends on what starts it (Email Editor PRD). */
export function momentFor(trigger: Trigger): EmailMoment {
  if (trigger === "join_ref") return "joins_referral";
  if (trigger === "refers") return "refers";
  if (trigger === "ref_joins") return "referral_joins";
  if (trigger === "cancelled") return "cancelled";
  return "one_off";
}

const chip = (id: string): JSONContent => ({ type: "personalizedText", attrs: { id } });

/** "Hi [First name]," as editor JSON: each line is a paragraph, and a bracketed label becomes personalized text. */
export function textToDoc(text: string): JSONContent {
  return {
    type: "doc",
    content: text.split("\n").map((line) => ({
      type: "paragraph",
      content: line
        .split(/(\[[^\]]+\])/)
        .filter(Boolean)
        .map((part) => {
          const v = VARIABLES.find((x) => `[${x.label}]` === part);
          return v ? chip(v.id) : { type: "text", text: part };
        }),
    })),
  };
}

/** Editor JSON back to "Hi [First name],": the plain-text mirror used by the list and the checks. */
export function docToText(doc: JSONContent | undefined): string {
  if (!doc) return "";
  if (doc.type === "text") return doc.text ?? "";
  if (doc.type === "personalizedText") return `[${variableById(String(doc.attrs?.id))?.label ?? "?"}]`;
  const sep = doc.type === "doc" || doc.type === "bulletList" || doc.type === "orderedList" ? "\n" : "";
  return (doc.content ?? []).map(docToText).join(sep);
}

function chipIds(doc: JSONContent | undefined): string[] {
  if (!doc) return [];
  const own = doc.type === "personalizedText" ? [String(doc.attrs?.id)] : [];
  return [...own, ...(doc.content ?? []).flatMap(chipIds)];
}

const TRIG: Partial<Record<Trigger, string>> = {
  join_any: "a member joins",
  join_noref: "a member joins without a referral",
  join_ref: "a member joins through a referral",
  refers: "a member refers someone (sent to the referrer)",
  ref_joins: "a member's referral joins (sent to the referrer)",
  cancelled: "a member cancels their membership",
};

function daysAgo(d: number) {
  return new Date(TODAY.getTime() - d * 86400000);
}
export function iso(dt: Date) {
  return dt.toISOString().slice(0, 10);
}
export function pretty(dt: Date) {
  return `${MONTHS[dt.getMonth()]} ${dt.getDate()}`;
}
function prettyIso(value: string) {
  return pretty(new Date(`${value}T12:00:00`));
}

/** "Volunteer or Board". Used in the pickers and the summary, so both read the same way. */
export function orList(tags: string[]) {
  return tags.length <= 2 ? tags.join(" or ") : `${tags.slice(0, -1).join(", ")} or ${tags[tags.length - 1]}`;
}

/**
 * The rule as it will run: what the admin meant, worked out from what they entered. Nothing here
 * is ever an error. A tag that starts the email can't also keep people out of it (the trigger is
 * the clearer intent, so it wins). Dates entered back to front are swapped. A "between" with one
 * date is open on the other side, and a date rule with no date is no rule.
 */
export function effectiveAudience(e: AutomaticEmail): Audience {
  const { rows } = e.audience;
  const triggerTag = e.trigger === "tag" ? e.tag : null;
  const never = rows.includes("never") ? e.audience.never.filter((t) => t !== triggerTag) : [];
  const require = rows.includes("require") ? e.audience.require.filter((t) => t !== triggerTag && !never.includes(t)) : [];
  const only = rows.includes("only") ? e.audience.only.filter((t) => t !== triggerTag && !never.includes(t) && !require.includes(t)) : [];
  // A tier lives in one list only, as a tag does; leaving out wins.
  const notTiers = rows.includes("notTier") ? (e.audience.notTiers ?? []) : [];
  const tiers = rows.includes("tier") ? (e.audience.tiers ?? []).filter((t) => !notTiers.includes(t)) : [];
  let { op, from, to } = e.audience.joined;
  if (!rows.includes("joined")) op = "any";
  if (op === "between" && from && to && from > to) [from, to] = [to, from];
  if (op === "between" && !from && !to) op = "any";
  if ((op === "before" || op === "after") && !from) op = "any";
  return { rows, only, require, never, joined: { op, from, to }, tiers, notTiers };
}

/** "a, b and c". */
function andList(parts: string[]) {
  return parts.length <= 2 ? parts.join(" and ") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** "the Friend tier" / "the Friend or Supporter tier". */
export function tierPhrase(tiers: string[]) {
  return `the ${orList(tiers)} tier`;
}

/**
 * A tier condition in words, for "Members who ...": "are on the Friend tier", "pay for a gifted membership", or
 * "are on the Friend tier or pay for a gifted membership".
 */
export function onTiersPhrase(tiers: string[]) {
  const named = tiers.filter((t) => t !== GIFTED_MEMBERSHIP);
  return [named.length ? `are on ${tierPhrase(named)}` : "", tiers.includes(GIFTED_MEMBERSHIP) ? "pay for a gifted membership" : ""].filter(Boolean).join(" or ");
}

/** The people an Exclude tier leaves out: "anyone on the Friend tier", "anyone who pays for a gifted membership". */
function leftOutByTiers(tiers: string[], who: "anyone" | "members") {
  const named = tiers.filter((t) => t !== GIFTED_MEMBERSHIP);
  const gifted = tiers.includes(GIFTED_MEMBERSHIP) ? `${who} who ${who === "anyone" ? "pays" : "pay"} for a gifted membership` : "";
  return [named.length ? `${who} on ${tierPhrase(named)}` : "", gifted].filter(Boolean);
}

export function joinedText({ op, from, to }: JoinedRule) {
  if (op === "any" || (!from && !to) || (op !== "between" && !from)) return "";
  if (op === "before" || op === "after") return `joined ${op} ${prettyIso(from)}`;
  if (op === "between") {
    if (from && to) return `joined between ${prettyIso(from)} and ${prettyIso(to)}`;
    return from ? `joined on or after ${prettyIso(from)}` : `joined on or before ${prettyIso(to)}`;
  }
  return "";
}

export function unitOf(e: AutomaticEmail): Unit {
  return e.unit === "weeks" || e.unit === "months" || e.unit === "years" ? e.unit : "days";
}
/** The number a unit starts with: 30 days, or 1 week, month or year. */
export function defaultFor(unit: Unit) {
  return unit === "days" ? "30" : "1";
}
export function daysNum(e: AutomaticEmail) {
  const s = String(e.days).trim();
  return /^\d+$/.test(s) && +s >= 1 ? +s : null;
}
/** A delay the save leaves out (patchFromEmail), so the database keeps the one before it. */
export function delayRefused(e: AutomaticEmail) {
  if (e.trigger === "on_date" || e.delay !== "days") return false;
  const n = daysNum(e);
  return n === null || n > DELAY_MAX[unitOf(e)];
}
// Calendar days until the send; weeks, months and years are approximated as 7, 30 and 365 days for the preview.
function delayDays(e: AutomaticEmail) {
  const n = daysNum(e);
  return n === null ? null : n * { days: 1, weeks: 7, months: 30, years: 365 }[unitOf(e)];
}

export function summarize(e: AutomaticEmail) {
  const n = daysNum(e);
  const unit = unitOf(e);
  const d =
    e.delay === "same"
      ? "Within 24 hours after "
      : `${n === null ? `[N] ${unit}` : `${n} ${n === 1 ? unit.slice(0, -1) : unit}`} after `;
  const t = e.trigger === "tag" ? `the tag ${e.tag} is added to a member` : TRIG[e.trigger];
  const a = effectiveAudience(e);
  const jt = joinedText(a.joined);
  const tiers = a.tiers ?? [];
  const notTiers = a.notTiers ?? [];
  const conds = [
    tiers.length ? onTiersPhrase(tiers) : "",
    a.only.length ? `have the tag ${orList(a.only)}` : "",
    a.require.length ? `${a.only.length ? "also have" : "have"} ${requireTags(a.require)}` : "",
    jt,
  ].filter(Boolean);
  let s: string;
  if (e.trigger === "on_date") {
    s = `On ${sendOnText(e)}, ${conds.length ? `to members who ${conds.join(" and ")}` : "to every member"}`;
  } else {
    s = d + t;
    if (conds.length) s += `, if they ${conds.join(" and ")}`;
  }
  const except = [a.never.length ? `members with the tag ${orList(a.never)}` : "", ...leftOutByTiers(notTiers, "members")].filter(Boolean);
  if (except.length) s += `, except ${andList(except)}`;
  return `${s}.`;
}

const withYear = (value: string) => `${prettyIso(value)}, ${new Date(`${value}T12:00:00`).getFullYear()}`;

/** An on_date email's day with its year, "Dec 15, 2026", or "[date]" until one is picked. */
function sendOnText(e: AutomaticEmail) {
  return e.sendOn ? withYear(e.sendOn) : "[date]";
}

/** Today as "2026-11-28": the demo world's today, or Waterloo Region's, the day publish_automatic_email checks a send date against. */
export function todayIso() {
  return DEMO_DATA ? iso(TODAY) : new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());
}

/** The Joined rule in words with years, as the Joined pill shows it: "between Nov 1 and Nov 30, 2026". */
export function joinedPhrase({ op, from, to }: JoinedRule) {
  if (op === "before" || op === "after") return from ? `${op} ${withYear(from)}` : "";
  if (op !== "between" || (!from && !to)) return "";
  if (from && to) {
    const [a, b] = from <= to ? [from, to] : [to, from];
    return `between ${a.slice(0, 4) === b.slice(0, 4) ? prettyIso(a) : withYear(a)} and ${withYear(b)}`;
  }
  return from ? `after ${withYear(from)}` : `before ${withYear(to)}`;
}

/** The whole Who gets it block in plain words, for any mix of tags, tiers, Joined rule and Exclude. */
export function audienceSentence(a: Audience) {
  const tiers = a.tiers ?? [];
  const notTiers = a.notTiers ?? [];
  const when = joinedPhrase(a.joined);
  const quals = [
    when ? `joined ${when}` : "",
    tiers.length ? onTiersPhrase(tiers) : "",
    a.only.length ? `have the ${orList(a.only)} tag` : "",
    a.require.length ? `${a.only.length ? "also have" : "have"} ${requireTags(a.require)}` : "",
  ].filter(Boolean);
  let s = quals.length ? `Members who ${andList(quals)}` : "Every member";
  const except = [a.never.length ? `anyone with the ${orList(a.never)} tag` : "", ...leftOutByTiers(notTiers, "anyone")].filter(Boolean);
  if (except.length) s += `, except ${andList(except)}`;
  return `${s}.`;
}

function matches(e: AutomaticEmail, m: Member) {
  const joined = iso(daysAgo(m.d));
  const { only, require, never, joined: j, tiers = [], notTiers = [] } = effectiveAudience(e);
  // "Gifted membership" sits beside their tier, so it's one more tier they can be on.
  const on = [...(m.tier ? [m.tier] : []), ...(m.gifted ? [GIFTED_MEMBERSHIP] : [])];
  if (on.some((t) => notTiers.includes(t))) return false;
  if (tiers.length && !on.some((t) => tiers.includes(t))) return false;
  if (never.some((t) => m.tags.includes(t))) return false;
  if (!require.every((t) => m.tags.includes(t))) return false;
  if (only.length && !only.some((t) => m.tags.includes(t))) return false;
  if (j.op === "before") return joined < j.from;
  if (j.op === "after") return joined > j.from;
  if (j.op === "between") return (!j.from || joined >= j.from) && (!j.to || joined <= j.to);
  return true;
}

const emailOf = (m: Member) => m.email ?? `${m.n.toLowerCase().split(" ").join(".")}@example.org`;

export interface EligibleMember {
  name: string;
  email: string;
  joined: string;
  sendDate: string;
  /** The send date as an ISO day, for sorting. */
  sendIso: string;
}

/**
 * Who will still get this email, as of now: they match the audience AND their send is upcoming.
 * The send time is the trigger's event time plus the timing; a send that already passed doesn't count.
 */
export function upcomingRecipients(e: AutomaticEmail, now: Date = TODAY): EligibleMember[] {
  if (e.trigger === "on_date") return e.sendOn && e.sendOn >= iso(now) ? dateRecipients(e) : [];
  // The demo members haven't cancelled, so nobody is waiting for a cancellation email.
  if (e.trigger === "cancelled") return [];
  const offset = e.delay === "same" ? 1 : delayDays(e);
  if (offset === null) return [];
  const out: EligibleMember[] = [];
  for (const m of MEMBERS) {
    if (e.trigger === "join_noref" && m.ref) continue;
    if (e.trigger === "join_ref" && !m.ref) continue;
    const age =
      e.trigger === "refers" ? m.referredDaysAgo
      : e.trigger === "ref_joins" ? m.referralJoinedDaysAgo
      : e.trigger === "tag" ? m.tagsAdded?.[e.tag]
      : m.d;
    if (age === undefined || age >= offset) continue;
    if (!matches(e, m)) continue;
    const send = new Date(now.getTime() + (offset - age) * 86400000);
    out.push({ name: m.n, email: emailOf(m), joined: iso(daysAgo(m.d)), sendDate: pretty(send), sendIso: iso(send) });
  }
  return out;
}

/** A date email goes once, on its day, to every member who matches then. */
function dateRecipients(e: AutomaticEmail): EligibleMember[] {
  const day = e.sendOn ?? "";
  const send = new Date(`${day}T12:00:00`);
  return MEMBERS.filter((m) => matches(e, m)).map((m) => ({ name: m.n, email: emailOf(m), joined: iso(daysAgo(m.d)), sendDate: pretty(send), sendIso: day }));
}

/** "30 days after a member joins" for the publish confirmation. */
export function timingPhrase(e: AutomaticEmail) {
  if (e.trigger === "on_date") return `on ${sendOnText(e)}`;
  const t = e.trigger === "tag" ? `the tag ${e.tag} is added to a member` : (TRIG[e.trigger] ?? "").replace(/ \(sent to the referrer\)/, "");
  const n = daysNum(e);
  const unit = unitOf(e);
  const d = e.delay === "same" ? "within 24 hours after " : `${n === null ? `[N] ${unit}` : `${n} ${n === 1 ? unit.slice(0, -1) : unit}`} after `;
  return d + t;
}

export function displayName(e: AutomaticEmail) {
  return e.name || "Untitled automatic email";
}

/** Everything that stops the email publishing. Who-gets-it never does: effectiveAudience reads it for intent. */
export function checkEmail(e: AutomaticEmail) {
  const blockers: string[] = [];
  if (!e.name.trim()) blockers.push("add a name");
  // A tag email whose tag was never picked (the server makes the same check).
  if (e.trigger === "tag" && !e.tag) blockers.push("pick a tag");
  if (e.trigger === "on_date" && !e.sendOn) blockers.push("pick a date");
  if (e.trigger === "on_date" && e.sendOn && e.sendOn < todayIso()) blockers.push("pick a date that hasn't passed");
  // The database's longest delay per unit (DELAY_MAX). Longer isn't clamped or saved, so it blocks instead.
  const n = daysNum(e);
  const unit = unitOf(e);
  if (e.trigger !== "on_date" && e.delay === "days" && n !== null && n > DELAY_MAX[unit]) blockers.push(`shorten the delay to ${DELAY_MAX[unit]} ${unit} or less`);
  if (!e.subject.trim()) blockers.push("add a subject");
  if (!docToText(e.body).trim()) blockers.push("write the message");
  // Switching the trigger can strand personalized text, e.g. a referrer's name on a plain join email.
  const moment = momentFor(e.trigger);
  if ([...chipIds(e.subjectDoc), ...chipIds(e.body)].some((id) => !isAvailable(id, moment))) {
    blockers.push("remove the personalized text this email can't fill");
  }

  return { blockers };
}

/** A demo world email in this screen's shape. Approved and waiting count its review sends in the Outbox. */
function fromWorld(w: WorldEmail): AutomaticEmail {
  const a = w.audience;
  const rows: CondKind[] = [];
  if (a.joinedAfter) rows.push("joined");
  if (a.tiers?.length) rows.push("tier");
  if (a.only?.length) rows.push("only");
  if (a.require?.length) rows.push("require");
  if (a.never?.length) rows.push("never");
  const sends = DEMO_SENDS.filter((s) => s.emailId === w.id);
  return {
    id: w.id,
    name: w.name,
    description: w.description,
    trigger: w.trigger,
    tag: w.tag ?? "Leadership donor",
    delay: w.delay ? "days" : "same",
    days: w.delay ? String(w.delay.n) : "1",
    ...(w.delay && w.delay.unit !== "days" ? { unit: w.delay.unit } : {}),
    audience: {
      ...EVERYONE,
      rows,
      only: a.only ?? [],
      require: a.require ?? [],
      never: a.never ?? [],
      joined: a.joinedAfter ? { op: "after", from: a.joinedAfter, to: "" } : EVERYONE.joined,
      tiers: (a.tiers ?? []).map((id) => (id === GIFTED_TIER_ID ? GIFTED_MEMBERSHIP : (tierById(id)?.name ?? id))),
    },
    mode: w.mode,
    state: w.state,
    ...(w.wasPublished ? { wasPublished: true } : {}),
    subject: w.subject,
    edited: 0,
    approved: w.mode === "review" ? sends.filter((s) => s.status === "sent").length : 0,
    waiting: sends.filter((s) => s.status === "review").length,
  };
}

const SEED_EMAILS: AutomaticEmail[] = DEMO_EMAILS.map(fromWorld);
const SEED_BODIES: Record<string, string> = Object.fromEntries(DEMO_EMAILS.map((e) => [e.id, e.body]));

/** A draft that has never been published is discarded: it goes to trash on the server like any other,
 *  but the Trash tab only lists emails that were published at least once, so a discarded draft just
 *  disappears. Once an email has been published, even if unpublished since, it's "Move to trash". */
export function isDiscardable(e: AutomaticEmail) {
  return e.state === "draft" && !e.wasPublished;
}

export const SEED: AutomaticEmail[] = SEED_EMAILS.map((e) => ({ ...e, body: textToDoc(SEED_BODIES[e.id] ?? "") }));

export function newEmail(id: string): AutomaticEmail {
  return { id, name: "", trigger: "join_any", tag: TAGS[0] ?? "", delay: "same", days: "30", audience: EVERYONE, mode: "auto", state: "draft", subject: "", edited: 0, approved: 0, waiting: 0 };
}


/** The message talks about an attachment ("attached", "attaching") but nothing is attached: worth a second look. */
export function missingAttachment(e: AutomaticEmail) {
  const text = `${e.subject} ${docToText(e.body)}`;
  return /\battach(ed|ing|ment|ments)?\b/i.test(text) && !e.attachments;
}

/** "the Housing tag" / "the Seniors and Housing tags" / "all of the Seniors, Housing and Youth tags": every tag is needed. */
export function requireTags(tags: string[]) {
  if (tags.length === 1) return `the ${tags[0]} tag`;
  const head = tags.slice(0, -1).join(", ");
  const last = tags[tags.length - 1];
  return tags.length === 2 ? `the ${head} and ${last} tags` : `all of the ${head} and ${last} tags`;
}


/** Who this email already went to: their trigger happened and its send date has passed. Newest first. */
export function sentRecipients(e: AutomaticEmail, now: Date = TODAY): EligibleMember[] {
  if (e.trigger === "on_date") return e.state === "published" && e.sendOn && e.sendOn < iso(now) ? dateRecipients(e) : [];
  if (e.trigger === "cancelled") return [];
  const offset = e.delay === "same" ? 1 : delayDays(e);
  if (offset === null || e.state !== "published") return [];
  const out: EligibleMember[] = [];
  for (const m of MEMBERS) {
    if (e.trigger === "join_noref" && m.ref) continue;
    if (e.trigger === "join_ref" && !m.ref) continue;
    const age =
      e.trigger === "refers" ? m.referredDaysAgo
      : e.trigger === "ref_joins" ? m.referralJoinedDaysAgo
      : e.trigger === "tag" ? m.tagsAdded?.[e.tag]
      : m.d;
    if (age === undefined || age < offset) continue;
    if (!matches(e, m)) continue;
    const sent = new Date(now.getTime() - (age - offset) * 86400000);
    out.push({ name: m.n, email: emailOf(m), joined: iso(daysAgo(m.d)), sendDate: pretty(sent), sendIso: iso(sent) });
  }
  return out.sort((a, b) => b.sendIso.localeCompare(a.sendIso));
}

/** Days after the trigger that the email arrives; "within 24 hours" is day 0. Orders a journey. */
export function dayOf(e: AutomaticEmail) {
  // Date emails sort by their day.
  if (e.trigger === "on_date") return e.sendOn ? Date.parse(`${e.sendOn}T12:00:00`) / 86400000 : 0;
  return e.delay === "same" ? 0 : (delayDays(e) ?? 0);
}

/** "Within 24 hours" or "After 3 months": the heading an email sits under in the list. */
export function timingLabel(e: AutomaticEmail) {
  if (e.trigger === "on_date") return e.sendOn ? withYear(e.sendOn) : "Timing not set";
  if (e.delay === "same") return "Within 24 hours";
  const n = daysNum(e);
  const unit = unitOf(e);
  return n === null ? "Timing not set" : `After ${n} ${n === 1 ? unit.slice(0, -1) : unit}`;
}
