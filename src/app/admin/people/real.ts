/*
 * Real data in the design's shapes. The page reads the list on the server (listDirectory) and each person's panel
 * on open (loadPerson); these turn both into the `Member` the screens already read. Anything the backend doesn't
 * store yet (how they joined, intake answers, address, gifted payments) is left empty, and the screen hides it.
 * What's missing: docs/backend/launch-gaps/people.md.
 */

import type { TagColor as KitTagColor } from "@/components/ui/Tag";
import type { DirectoryPerson, DirectoryTag, PersonDetail, PersonPayment, SendStatus, TimelineEntry } from "@/features/members/types";
import type { ActivityItem, Member, Payment, TagColor } from "./data";

/** What the server hands the People page. A part that failed to load is null; the screen shows that part's error. */
export interface PeopleInitial {
  members: Member[] | null;
  tags: DirectoryTag[] | null;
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

function toPayment(p: PersonPayment): Payment {
  return { id: p.id, amount: p.amountCents / 100, date: localDay(p.paidAt), method: "online" };
}

const byNewestDate = (a: Payment, b: Payment) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

export function toMembers(people: DirectoryPerson[], payments: PersonPayment[]): Member[] {
  const paid = new Map<string, Payment[]>();
  for (const p of payments) {
    const list = paid.get(p.personId) ?? [];
    list.push(toPayment(p));
    paid.set(p.personId, list);
  }
  return people.map((p) => ({
    id: p.id,
    firstName: p.firstName ?? "",
    lastName: p.lastName ?? "",
    email: p.email,
    joinedAt: localDay(p.joinedAt),
    subscribed: !p.unsubscribedAt,
    tags: p.tags.map((t) => t.name),
    tagAddedAt: Object.fromEntries(p.tags.map((t) => [t.name, localDay(t.addedAt)])),
    payments: (paid.get(p.id) ?? []).sort(byNewestDate),
    activity: [],
    howJoined: "",
    referredBy: p.referredBy ?? undefined,
    referrals: [],
    tier: p.tier ?? undefined,
  }));
}

const sendStatus: Record<SendStatus, string> = {
  scheduled: "Scheduled",
  waiting_for_review: "Waiting for review",
  sent: "Sent",
  not_sent: "Not sent",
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
  const by = t.by ? `By ${t.by}` : undefined;
  const referral = d.referrals.find((r) => r.id === t.referralId);
  const friend = referral ? (referral.name ?? referral.email) : "someone";
  switch (t.kind) {
    case "joined":
      return {
        id,
        kind: "joined",
        title: "Joined",
        at,
        detail: d.referredBy ? `Referred by ${d.referredBy.name ?? d.referredBy.email}` : undefined,
      };
    case "referred_someone":
      return { id, kind: "referral", title: `Referred ${friend}`, at };
    case "referral_joined":
      return { id, kind: "referral", title: `${friend} joined from their invite`, at };
    case "tag_added":
      return { id, kind: "tag", title: `Tagged ${t.tagName ?? ""}`, at, detail: by };
    case "tag_removed":
      return { id, kind: "tag", title: `Removed tag ${t.tagName ?? ""}`, at, detail: by };
    case "tier_chosen":
      return { id, kind: "status", title: t.body ? `Chose ${t.body}` : "Chose a tier", at };
    case "email":
      return {
        id,
        kind: "email",
        title: t.body ?? "Email",
        at,
        detail: t.emailStatus && t.emailStatus !== "sent" ? sendStatus[t.emailStatus] : undefined,
      };
    case "unsubscribed":
      return { id, kind: "status", title: "Unsubscribed from emails", at, detail: t.body ? unsubscribeHow[t.body] : undefined };
    case "resubscribed":
      return { id, kind: "status", title: "Resubscribed", at };
    case "bounced":
      return { id, kind: "status", title: "An email bounced", at, detail: t.body ?? undefined };
    case "bounce_cleared":
      return { id, kind: "status", title: "Email address fixed", at };
    default:
      return null;
  }
}

/** The list row with its panel's details: activity, the latest note, payments and referrals. */
export function withDetail(m: Member, detail: PersonDetail): Member {
  const d = detail.member;
  const note = d.notes[0];
  return {
    ...m,
    note: note ? { id: note.id, text: note.body, updatedAt: localDay(note.editedAt ?? note.createdAt), by: note.createdBy ?? "" } : undefined,
    payments: detail.payments.map(toPayment).sort(byNewestDate),
    activity: d.timeline
      .filter((t) => t.kind !== "note")
      .map((t, i) => toActivity(t, i, d))
      .filter((a): a is ActivityItem => a !== null),
    referredBy: d.referredBy ? (d.referredBy.name ?? d.referredBy.email) : undefined,
    referrals: d.referrals.map((r) => r.name ?? r.email),
  };
}
