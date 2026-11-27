/**
 * Signup links, as the design screen receives them. Demo data only: the real list, creation and
 * counts are specified in docs/backend/signup-links.md.
 */

import { DEMO_LINKS, linkStats } from "@/lib/demo/world";

export interface SignupLink {
  id: string;
  /** The event the link was made for, as the admin typed it. */
  name: string;
  /** What the link carries as `?source=`: lowercase and hyphenated, unique across links. */
  slug: string;
  /** Times the join page was opened from this link. */
  clicks: number;
  /** Times Join was clicked after opening this link. */
  joins: number;
  /** What the people who joined through this link have paid, after PayPal fees, in whole dollars. */
  raised: number;
}

const JOIN_URL = "https://join.socialdevelopmentcentre.ca/join";

export function signupLinkUrl(slug: string): string {
  return `${JOIN_URL}?source=${slug}`;
}

/** "Fall community fair" becomes "fall-community-fair". */
export function slugify(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "link";
}

/** The slug for a name, with -2, -3 and so on added when another link already has it. */
export function uniqueSlug(name: string, taken: string[]): string {
  const base = slugify(name);
  let slug = base;
  for (let n = 2; taken.includes(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}

const percent = new Intl.NumberFormat("en-CA", { style: "percent", maximumFractionDigits: 0 });

/** Joins as a share of clicks, or an en dash when nobody has clicked yet. */
export function conversion(link: Pick<SignupLink, "clicks" | "joins">): string {
  return link.clicks === 0 ? "–" : percent.format(link.joins / link.clicks);
}

/** Newest first: the demo world's links, with joins and money from the people who joined through each. */
export const demoSignupLinks: SignupLink[] = DEMO_LINKS.map((l) => ({ ...l, ...linkStats(l.id) }));
