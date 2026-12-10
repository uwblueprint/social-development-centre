/*
 * Real data in the design's shapes. The page reads the list on the server (listDirectory) and each person's panel
 * on open (loadPerson); these turn both into the `Member` the screens already read. Anything the backend doesn't
 * store yet (how they joined, intake answers, address) is left empty, and the screen hides it.
 * What's missing: docs/launch/gaps/people.md.
 */

import type { TagColor as KitTagColor } from "@/components/ui/Tag";
import type { DirectoryPerson, DirectoryTag, PersonDetail, PersonPayment, SendStatus, TimelineEntry } from "@/features/members/types";
import type { ResponseDetail } from "@/features/community-survey/model";
import { NOT_SENT_LABEL } from "@/features/emails/model";
import { joinedTitle, newestFirst, tagLine, type ActivityItem, type Member, type Payment, type TagColor, type TierRef } from "./data";

/** What the server hands the People page. A part that failed to load is null; the screen shows that part's error. */
export interface PeopleInitial {
  members: Member[] | null;
  tags: DirectoryTag[] | null;
  /** The tiers still offered, in order, with their yearly price: what Record payment offers. Null when they couldn't load. */
  tiers: (TierRef & { price: number })[] | null;
  /** Today in Waterloo Region (YYYY-MM-DD), from the request, so server and browser render the same dates. */
  today: string;
}

const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" });

/** A timestamp as its day in Waterloo Region, YYYY-MM-DD, the way the design's dates are written. */
export const localDay = (iso: string) => day.format(new Date(iso));

/** The database stores every tag with a colour, `stone` being the grey; the screen's grey is no colour. */
export function tagColorOf(color: string | null): TagColor {
  if (!color || color === "stone") return undefined;
  return color as KitTagColor;
}

/** Back to the database: no colour is the grey, `stone`. */
export const dbTagColor = (color: TagColor): string => color ?? "stone";

/** The PayPal charges that include a gifted membership: their rows keep the charge id, so Activity pairs them. */
const giftedCharges = (payments: PersonPayment[]) =>
  new Set(payments.filter((p) => p.kind === "gift" && p.paypalTransactionId).map((p) => p.paypalTransactionId!));

function toPayment(p: PersonPayment, gifted: Set<string>): Payment {
  const charge = p.paypalTransactionId && gifted.has(p.paypalTransactionId) ? p.paypalTransactionId : null;
  return {
    id: p.id,
    amount: p.amountCents / 100,
    date: localDay(p.paidAt),
    time: p.method !== "online" && localDay(p.recordedAt) === localDay(p.paidAt) ? p.recordedAt : p.paidAt,
    method: p.method,
    ...(p.note ? { note: p.note } : {}),
    ...(p.tier ? { tier: p.tier } : {}),
    ...(p.kind === "gift" ? { gift: true } : {}),
    ...(p.kind === "refund" || p.kind === "reversal" || (p.kind === "gift" && p.amountCents < 0) ? { chargeback: true } : {}),
    ...(p.kind === "refund" ? { refund: true } : {}),
    ...(charge ? { chargeId: charge } : {}),
  };
}

const byNewestDate = (a: Payment, b: Payment) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

export function toMembers(people: DirectoryPerson[], payments: PersonPayment[]): Member[] {
  const paid = new Map<string, Payment[]>();
  const gifted = giftedCharges(payments);
  for (const p of payments) {
    const list = paid.get(p.personId) ?? [];
    list.push(toPayment(p, gifted));
    paid.set(p.personId, list);
  }
  return people.map((p) => ({
    id: p.id,
    firstName: p.firstName ?? "",
    lastName: p.lastName ?? "",
    email: p.email,
    joinedAt: localDay(p.joinedAt),
    ...(p.endsAt ? { endsAt: p.endsAt } : {}),
    ...(p.renewsOn ? { renewsOn: p.renewsOn } : {}),
    ...(p.cancelledAt ? { cancelledAt: localDay(p.cancelledAt) } : {}),
    subscribed: !p.unsubscribedAt,
    tags: p.tags.map((t) => t.name),
    tagAddedAt: Object.fromEntries(p.tags.map((t) => [t.name, localDay(t.addedAt)])),
    payments: (paid.get(p.id) ?? []).sort(byNewestDate),
    activity: [],
    howJoined: "",
    referredBy: p.referredBy ?? undefined,
    referrals: [],
    tier: p.tier ?? undefined,
    ...(p.paymentProblem ? { paymentProblem: p.paymentProblem } : {}),
    payPalLive: p.payPalLive,
  }));
}

const sendStatus: Record<SendStatus, string> = {
  scheduled: "Scheduled",
  waiting_for_review: "Waiting for review",
  sent: "Sent",
  not_sent: "Not sent",
};

/** Why an email didn't go, for the reasons the Outbox already has words for. Any other reason shows "Not sent" alone. */
const notSentWhy: Record<string, string> = {
  unsubscribed: NOT_SENT_LABEL.unsubscribed,
  bounced: NOT_SENT_LABEL.bounced,
  no_longer_matched: NOT_SENT_LABEL["no-longer-matched"],
  removed: NOT_SENT_LABEL["removed-by-admin"],
};

const unsubscribeHow: Record<string, string> = {
  self: "From an email’s unsubscribe link",
  admin: "By an admin",
  complaint: "Marked an email as spam",
  imported: "Imported from another tool",
};

/** One timeline entry in the design's activity words. Notes have their own section, so they never reach here. */
function toActivity(t: TimelineEntry, i: number, d: PersonDetail["member"]): ActivityItem | null {
  const id = `${t.kind}-${t.sendId ?? t.referralId ?? t.noteId ?? ""}-${t.at}-${i}`;
  const at = localDay(t.at);
  const time = t.at;
  const referral = d.referrals.find((r) => r.id === t.referralId);
  const friend = referral ? (referral.name ?? referral.email) : "someone";
  switch (t.kind) {
    /* How they joined (signup link, added, imported) isn't stored yet: docs/launch/gaps/people.md. */
    case "joined":
      return { id, kind: "joined", title: joinedTitle({ howJoined: "", referredBy: d.referredBy ? (d.referredBy.name ?? d.referredBy.email) : undefined }), at, time };
    case "referred_someone":
      return { id, kind: "referral", title: `Referred ${friend}`, at, time };
    case "referral_joined":
      return { id, kind: "referral", title: `${friend} joined from their invite`, at, time };
    /* Not in Activity (PM, 28 Nov): the tier shows on each payment and in the header. */
    case "tier_chosen":
      return null;
    case "email": {
      const reason = t.emailStatus === "not_sent" ? d.emails.find((e) => e.sendId === t.sendId)?.notSentReason : null;
      const why = reason ? notSentWhy[reason] : undefined;
      return {
        id,
        kind: "email",
        title: t.body ?? "Email",
        at,
        time,
        detail: t.emailStatus && t.emailStatus !== "sent" ? [sendStatus[t.emailStatus], ...(why ? [why] : [])].join(" · ") : undefined,
      };
    }
    case "cancelled":
      return { id, kind: "cancelled", title: "Cancelled membership", at, time };
    case "unsubscribed":
      return { id, kind: "status", title: "Unsubscribed from emails", at, time, detail: t.body ? unsubscribeHow[t.body] : undefined };
    case "resubscribed":
      return { id, kind: "status", title: "Resubscribed", at, time };
    case "bounced":
      return { id, kind: "status", title: "An email bounced", at, time, detail: t.body ?? undefined };
    /* Not in Activity (PM, 28 Nov): an admin editing the email shows as "Email edited" instead. */
    case "bounce_cleared":
      return null;
    case "name_edited":
      return { id, kind: "status", title: "Name edited", at, time, detail: `Was ${t.body || "blank"}${t.by ? ` · By ${t.by}` : ""}` };
    case "email_edited":
      return { id, kind: "status", title: "Email edited", at, time, detail: `Was ${t.body ?? ""}${t.by ? ` · By ${t.by}` : ""}` };
    default:
      return null;
  }
}

/*
 * A tag save is one Activity line. The backend writes one row per tag (`tag_added`, `tag_removed`), so rows next to
 * each other by the same admin within TAG_SAVE_MS are read as one save. A save id on the rows would make this exact
 * (docs/launch/gaps/people.md).
 */
const TAG_SAVE_MS = 2 * 60 * 1000;
const isTag = (t: TimelineEntry) => t.kind === "tag_added" || t.kind === "tag_removed";

const sameMoment = (t: TimelineEntry) => [t.kind, t.tagName, t.sendId, t.referralId, t.body].map((v) => v ?? "").join("\u0000");

/** Newest first. Rows written at the same moment come in one fixed order, whatever order the database returned them in. */
function byMoment(a: TimelineEntry, b: TimelineEntry): number {
  const later = Date.parse(b.at) - Date.parse(a.at);
  if (later) return later;
  const x = sameMoment(a);
  const y = sameMoment(b);
  return x < y ? 1 : x > y ? -1 : 0;
}

/** The timeline (newest first) in Activity's words. Notes have their own section. */
function activityOf(d: PersonDetail["member"]): ActivityItem[] {
  const out: ActivityItem[] = [];
  const rows = d.timeline.filter((t) => t.kind !== "note").sort(byMoment);
  for (let i = 0; i < rows.length; i++) {
    const t = rows[i];
    if (!isTag(t)) {
      const a = toActivity(t, i, d);
      if (a) out.push(a);
      continue;
    }
    const added: string[] = [];
    const removed: string[] = [];
    let j = i;
    while (j < rows.length && isTag(rows[j]) && rows[j].by === t.by && Date.parse(t.at) - Date.parse(rows[j].at) <= TAG_SAVE_MS) {
      (rows[j].kind === "tag_added" ? added : removed).push(rows[j].tagName ?? "");
      j++;
    }
    out.push({ id: `tags-${t.at}-${i}`, kind: "tag", title: tagLine(added.reverse(), removed.reverse()), at: localDay(t.at), time: t.at, detail: t.by ? `By ${t.by}` : undefined });
    i = j - 1;
  }
  return out;
}

/** One Activity line per survey response; the answers are on the Community survey tab. */
const surveyLines = (responses: ResponseDetail[]): ActivityItem[] =>
  responses.map((r) => ({
    id: `survey-${r.id}`,
    kind: "survey",
    title: r.completedAt ? "Filled in the community survey" : "Answered part of the community survey",
    at: localDay(r.completedAt ?? r.lastActivityAt),
    time: r.completedAt ?? r.lastActivityAt,
    detail: `Version ${r.versionNumber}`,
  }));

/** The list row with its panel's details: activity, the latest note, payments, survey answers and referrals. */
export function withDetail(m: Member, detail: PersonDetail): Member {
  const d = detail.member;
  const note = d.notes[0];
  const gifted = giftedCharges(detail.payments);
  return {
    ...m,
    endsAt: d.endsAt ?? undefined,
    note: note ? { id: note.id, text: note.body, updatedAt: localDay(note.editedAt ?? note.createdAt), by: (note.editedAt ? note.editedBy : note.createdBy) ?? "" } : undefined,
    payments: detail.payments.map((p) => toPayment(p, gifted)).sort(byNewestDate),
    activity: [...activityOf(d), ...surveyLines(detail.survey ?? [])].sort(newestFirst),
    survey: detail.survey ?? undefined,
    referredBy: d.referredBy ? (d.referredBy.name ?? d.referredBy.email) : undefined,
    referrals: d.referrals.map((r) => r.name ?? r.email),
  };
}
