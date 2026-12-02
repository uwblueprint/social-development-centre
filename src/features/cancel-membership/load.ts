import "server-only";
import { createSecretClient } from "@/lib/supabase/secret";

export type CancelLookup =
  /** No person has this token, or they have never been a member: the "This link doesn't work" page. */
  | { status: "unknown" }
  /** The record couldn't be read. The flow still works; the last page just has no dates. */
  | { status: "unread" }
  /** `membership` is the current one or, for someone who isn't a member any more, the last one they cancelled. */
  | { status: "found"; member: boolean; membership: { since: string; until: string; months: number } };

const monthYear = new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "America/Toronto" });
const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "numeric", day: "numeric", timeZone: "America/Toronto" });

/** Year, month and day in Waterloo Region. */
function torontoDate(date: Date) {
  const part = (type: string) => Number(parts.formatToParts(date).find((p) => p.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

/** Whole months from one day to another: 11 from 15 January to 14 December. */
function wholeMonths(from: Date, to: Date): number {
  const a = torontoDate(from);
  const b = torontoDate(to);
  return (b.year - a.year) * 12 + (b.month - a.month) - (b.day < a.day ? 1 : 0);
}

/**
 * What the cancel page shows for a person token (people.unsubscribe_token). Read-only: opening the page
 * never changes anything, because email scanners open links.
 */
export async function lookUpCancel(token: string | null): Promise<CancelLookup> {
  if (!token) return { status: "unknown" };
  const db = createSecretClient();
  if (!db) return { status: "unread" };

  const { data: person, error } = await db
    .from("people")
    .select("memberships(joined_at), membership_cancellations!membership_cancellations_person_id_fkey(joined_at, cancelled_at)")
    .eq("unsubscribe_token", token)
    .maybeSingle();
  if (error) {
    console.error("cancel page lookup failed:", error.message);
    return { status: "unread" };
  }
  if (!person) return { status: "unknown" };

  const member = person.memberships !== null;
  const cancelled = person.membership_cancellations.sort((a, b) => b.cancelled_at.localeCompare(a.cancelled_at))[0];
  const joinedAt = person.memberships?.joined_at ?? cancelled?.joined_at;
  if (!joinedAt) return { status: "unknown" };

  const joined = new Date(joinedAt);
  const ended = new Date((!member && cancelled?.cancelled_at) || Date.now());
  return {
    status: "found",
    member,
    membership: { since: monthYear.format(joined), until: monthYear.format(ended), months: Math.max(wholeMonths(joined, ended), 0) },
  };
}
