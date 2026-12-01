/*
 * "Why this email": why one person is in an automatic email's audience, in plain lines. Shared by every screen that
 * explains a send (the Outbox's person panel), on demo and real data alike.
 *
 * A reason names what the person matched: "Joined Nov 3, 2026", "On the Champion tier", "Pays for a gifted
 * membership" (chosen like a tier, see src/features/tiers/gifted.ts), "Has Monthly donor". Being
 * left out of something (Exclude, Exclude tier) is never why someone gets an email, so it isn't listed: "doesn't
 * have $1,000+" explains nothing. With no conditions the email goes to every member, and the reason says so.
 */

import { GIFTED_MEMBERSHIP } from "@/features/tiers/gifted";

/** An email's audience in names (tags and tiers), as the screen has it. */
export interface WhyAudience {
  /** Has any of these tags. */
  only: readonly string[];
  /** Has every one of these tags. */
  require: readonly string[];
  /** Has none of these tags. Never a reason; here so callers can pass the whole audience. */
  never?: readonly string[];
  /** On any of these tiers. "Gifted membership" among them matches people who pay for one. */
  tiers?: readonly string[];
  /** On none of these tiers. Never a reason. */
  notTiers?: readonly string[];
  /** The email has a join-date condition. */
  joined?: boolean;
}

/** What's known about the person. */
export interface WhyPerson {
  tags: readonly string[];
  tier?: string | null;
  /** Their payment included a gifted membership, and it went through. */
  gifted?: boolean;
  /** "Nov 3, 2026": shown only when the email has a join-date condition. */
  joinedOn?: string | null;
}

export const EVERY_MEMBER_REASON = "Every member gets this email";
const GIFT_REASON = "Pays for a gifted membership";

const andList = (items: readonly string[]) =>
  items.length <= 2 ? items.join(" and ") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const orList = (items: readonly string[]) =>
  items.length <= 2 ? items.join(" or ") : `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;

/** One reason, and the person's own tags it names (for the tag pills beside it). */
export interface WhyLine {
  text: string;
  tags: string[];
}

/**
 * One line per condition the person met, in the editor's order: join date, tier, tags. With no conditions, the
 * every-member reason. A tag condition the person no longer meets (a tag removed since the send was scheduled) gives
 * no line: "Has Monthly donor" would be untrue, so it can come back empty.
 */
export function whyLines(a: WhyAudience, p: WhyPerson): WhyLine[] {
  const lines: WhyLine[] = [];
  if (a.joined && p.joinedOn) lines.push({ text: `Joined ${p.joinedOn}`, tags: [] });

  const tiers = a.tiers ?? [];
  if (tiers.length) {
    // Their tier when it's one of them, or their gifted membership; otherwise (it changed since the email was
    // scheduled) the rule itself.
    const named = tiers.filter((t) => t !== GIFTED_MEMBERSHIP);
    const gifted = tiers.includes(GIFTED_MEMBERSHIP);
    const rule = [named.length ? `On the ${orList(named)} tier` : "", gifted ? `${named.length ? "pays" : "Pays"} for a gifted membership` : ""].filter(Boolean).join(" or ");
    const text = p.tier && named.includes(p.tier) ? `On the ${p.tier} tier` : gifted && p.gifted ? GIFT_REASON : rule;
    lines.push({ text, tags: [] });
  }

  const hasConditions = a.joined || tiers.length > 0 || a.require.length > 0 || a.only.length > 0;
  if (a.require.length || a.only.length) {
    const has = [...a.require, ...a.only.filter((t) => !a.require.includes(t))].filter((t) => p.tags.includes(t));
    if (has.length) lines.push({ text: `Has ${andList(has)}`, tags: has });
  }

  return lines.length || hasConditions ? lines : [{ text: EVERY_MEMBER_REASON, tags: [] }];
}

/** whyLines as plain text. */
export function whoReasons(a: WhyAudience, p: WhyPerson): string[] {
  return whyLines(a, p).map((l) => l.text);
}
