import "server-only";
import { createHash } from "node:crypto";
import { createSecretClient } from "@/lib/supabase/secret";
import type { UnsubscribePerson } from "./UnsubscribeFlow";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A token from a URL, or null if it isn't a UUID (so it never reaches the database). */
export function parseToken(value: unknown): string | null {
  return typeof value === "string" && UUID.test(value) ? value.toLowerCase() : null;
}

/** YYYY-MM-DD in Waterloo Region, the calendar memberships.ends_at is kept in. */
const torontoParts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" });
const torontoIso = {
  format(date: Date) {
    const part = (type: string) => torontoParts.formatToParts(date).find((p) => p.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  },
};
const longDate = new Intl.DateTimeFormat("en-CA", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
/** "April 15, 2027", the way the design writes dates. */
const formatIso = (iso: string) => longDate.format(new Date(`${iso}T00:00:00Z`));

export type UnsubscribeLookup =
  /** No person has this token: the "This link doesn't work" page. */
  | { status: "unknown" }
  /** The record couldn't be read (no secret key, or the database failed). The buttons still work. */
  | { status: "unread" }
  | { status: "found"; person: UnsubscribePerson };

/**
 * What the unsubscribe page shows for a person token (people.unsubscribe_token). Read-only: opening
 * the page never changes anything, because email scanners open links. No RPC returns this yet, so it
 * reads with the secret key on the server, and only these columns (docs/backend/unsubscribe.md).
 */
export async function lookUpUnsubscribe(token: string | null): Promise<UnsubscribeLookup> {
  if (!token) return { status: "unknown" };
  const db = createSecretClient();
  if (!db) return { status: "unread" };

  const { data: person, error } = await db
    .from("people")
    .select("id, unsubscribed_at, memberships(ends_at, tiers(name))")
    .eq("unsubscribe_token", token)
    .maybeSingle();
  if (error) {
    console.error("unsubscribe page lookup failed:", error.message);
    return { status: "unread" };
  }
  if (!person) return lookUpInvite(db, token);

  const membership = person.memberships;
  const base = { unsubscribed: person.unsubscribed_at !== null };
  if (!membership) return { status: "found", person: { ...base, membership: null } };

  // "Renews" only when PayPal will actually renew it: an active subscription. Manual adds and
  // imported members have none, so the page doesn't promise a renewal for them.
  const { data: subscription, error: subscriptionError } = await db
    .from("subscriptions")
    .select("next_billing_at")
    .eq("person_id", person.id)
    .eq("status", "active")
    .maybeSingle();
  if (subscriptionError) console.error("unsubscribe page subscription lookup failed:", subscriptionError.message);

  const today = torontoIso.format(new Date());
  let renewsOn: string | null = null;
  if (subscription) {
    const next = subscription.next_billing_at ? torontoIso.format(new Date(subscription.next_billing_at)) : membership.ends_at;
    // A date in the past would be false ("renews on" last spring): leave the date out instead.
    if (next >= today) renewsOn = formatIso(next);
  }

  return {
    status: "found",
    person: { ...base, membership: { tierName: membership.tiers?.name?.trim() || null, renewsOn } },
  };
}

/**
 * A referral invite's own unsubscribe link. A friend who has joined since is the person they now are;
 * otherwise they're unsubscribed when their address is on the suppression list.
 */
async function lookUpInvite(db: NonNullable<ReturnType<typeof createSecretClient>>, token: string): Promise<UnsubscribeLookup> {
  const invite = await db.from("referrals").select("referred_email").eq("invite_token", token).maybeSingle();
  if (invite.error) {
    console.error("unsubscribe page invite lookup failed:", invite.error.message);
    return { status: "unread" };
  }
  if (!invite.data) return { status: "unknown" };
  const email = invite.data.referred_email;
  const [suppressed, person] = await Promise.all([
    db.from("suppressed_emails").select("email_hash").eq("email_hash", createHash("sha256").update(email).digest("hex")).maybeSingle(),
    db.from("people").select("unsubscribed_at").eq("email", email).maybeSingle(),
  ]);
  const error = suppressed.error ?? person.error;
  if (error) {
    console.error("unsubscribe page invite lookup failed:", error.message);
    return { status: "unread" };
  }
  const unsubscribed = person.data ? person.data.unsubscribed_at !== null : suppressed.data !== null;
  return { status: "found", person: { unsubscribed, membership: null } };
}
