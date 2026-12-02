/**
 * Signup links, as the screens receive them, and the helpers both the browser and the server use.
 * Backend: docs/backend/signup-links.md.
 */

export interface SignupLink {
  id: string;
  /** The event the link was made for, as the admin typed it. */
  name: string;
  /** What the link carries as `?source=`: lowercase and hyphenated, unique across links, never changed. */
  slug: string;
  /** Times the join page was opened from this link. */
  clicks: number;
  /** Times someone reached the end of the join steps after opening this link. */
  joins: number;
}

/** The longest event name the database takes. */
export const MAX_EVENT_NAME_LENGTH = 500;

/**
 * The join page every link points at. Printed QR codes carry it, so in production set NEXT_PUBLIC_JOIN_URL
 * to SDC's own address for it once that domain points at this app (docs/launch/checklist.md).
 * Until then, links use the address the admin has the portal open on: the one they know works. Not the
 * domain Vercel reports for the project, which can be one nobody uses.
 */
function joinUrl(): string {
  if (process.env.NEXT_PUBLIC_JOIN_URL) return process.env.NEXT_PUBLIC_JOIN_URL;
  // Always a full address (spreadsheets and QR codes carry it). Links are only built in the browser.
  return `${typeof window === "undefined" ? "http://localhost:3000" : window.location.origin}/join`;
}

export function signupLinkUrl(slug: string): string {
  return `${joinUrl()}?source=${slug}`;
}

/**
 * "Fall community fair" becomes "fall-community-fair": accents stripped, anything that isn't a letter or
 * digit collapsed to one hyphen. The database adds -2, -3 and so on when another link has it.
 */
/** Letters that don't decompose into a base letter and an accent. */
const PLAIN: Record<string, string> = { ß: "ss", ø: "o", ł: "l", đ: "d", æ: "ae", œ: "oe", þ: "th" };

/** The longest slug made from a name: a longer one makes a QR code too dense to scan when printed small. */
const MAX_SLUG_LENGTH = 60;

export function slugify(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[ßøłđæœþ]/g, (letter) => PLAIN[letter])
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= MAX_SLUG_LENGTH) return slug || "link";
  // Cut at the last whole word that fits, unless that would leave less than half.
  const cut = slug.slice(0, MAX_SLUG_LENGTH + 1);
  const word = cut.lastIndexOf("-");
  return cut.slice(0, word >= MAX_SLUG_LENGTH / 2 ? word : MAX_SLUG_LENGTH).replace(/-+$/g, "");
}

const percent = new Intl.NumberFormat("en-CA", { style: "percent", maximumFractionDigits: 0 });

/** Joins as a share of clicks, or an en dash when nobody has clicked yet. */
export function conversion(link: Pick<SignupLink, "clicks" | "joins">): string {
  if (link.clicks === 0) return "–";
  const share = link.joins / link.clicks;
  // One join in 300 clicks isn't "0%".
  return share > 0 && share < 0.005 ? "<1%" : percent.format(share);
}
