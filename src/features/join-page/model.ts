import type { ActionState } from "@/lib/forms";
import type { CommunityPhoto } from "./communityPhoto";

/*
 * The join page's content: the welcome heading and subheading, the membership benefits and the "What
 * happens next" steps on the thank-you page. One version for everyone (no tiers, no channels). Admins edit
 * it on Signup links › Join page; the member-facing join page reads it and falls back to DEFAULT_JOIN_PAGE
 * when nothing is stored. Backend: docs/launch/gaps/join-page.md (the limits there match LIMITS).
 */

export interface JoinPageItem {
  /** Stable within the page, so React keeps each row's inputs while rows are added and removed. */
  id: string;
  /** A lucide-react icon's name, as exported (PascalCase), e.g. "UsersRound". */
  icon: string;
  name: string;
  description: string;
}

export interface JoinPageContent {
  heading: string;
  subheading: string;
  benefits: JoinPageItem[];
  /** 0 to 3. With none, the thank-you page leaves the "What happens next" section out. */
  steps: JoinPageItem[];
}

/**
 * Lengths (characters) that fit Justin's layout (src/app/design/membership):
 * - heading: the photo panel's 16ch-wide title, at most about four lines.
 * - subheading: the 44ch lede, about four lines, shown exactly as written (it carries the price sentence).
 * - benefit and step names: one line in the 440px benefits card.
 * - descriptions: two lines in the card; steps get a little more for the email line.
 */
export const LIMITS = {
  heading: 50,
  subheading: 160,
  name: 40,
  benefitDescription: 100,
  stepDescription: 120,
  minBenefits: 3,
  maxBenefits: 5,
  maxSteps: 3,
  tierName: 60,
  minTiers: 1,
  maxTiers: 6,
  /** Whole dollars a year. */
  maxPrice: 100000,
} as const;

/** Today's copy from Justin's design, shown until something is published. */
export const DEFAULT_JOIN_PAGE: JoinPageContent = {
  heading: "Your community, your say",
  subheading: "SDC members shape local work on housing, poverty and climate. Join for $10 to $50 a year, whatever you can afford.",
  benefits: [
    { id: "vote", icon: "Vote", name: "Vote for SDC's board", description: "Elect the board, or run for it yourself." },
    { id: "shape", icon: "Megaphone", name: "Shape what SDC works on", description: "Help set SDC's direction on local issues." },
    { id: "meet", icon: "UsersRound", name: "Meet people doing the work", description: "Connect with neighbours working for social justice." },
    { id: "first", icon: "Lightbulb", name: "Hear about it first", description: "Campaigns, workshops and community events." },
  ],
  steps: [
    { id: "email", icon: "Mail", name: "Check your email", description: "We sent your receipt and a sign-in link to your email address." },
    { id: "sign-in", icon: "UsersRound", name: "Sign in to your member area", description: "See what's happening and update your details." },
    { id: "event", icon: "CalendarDays", name: "Come to an event", description: "Meet other members at an upcoming workshop or community event." },
  ],
};

/** What publishing returns (src/lib/forms.ts). */
export type ActionResult = ActionState<{ publishedAt?: string; version?: string | null }>;

/* ---------- Tiers ---------- */

/** A tier the join page offers, as stored (public.tiers). */
export interface OfferedTier {
  id: string;
  name: string;
  /** Whole Canadian dollars a year. */
  price: number;
}

/** A tier being edited. `id` is null for one added since the last publish; `price` is what's typed. */
export interface TierDraft {
  /** Stable within the page, for React and focus, whether or not the tier exists yet. */
  key: string;
  id: string | null;
  name: string;
  price: string;
}

export const tierDrafts = (tiers: OfferedTier[]): TierDraft[] =>
  tiers.map((t) => ({ key: t.id, id: t.id, name: t.name, price: String(t.price) }));

/** What publish_join_page takes: every tier to offer, in order. */
/**
 * An amount as typed: "$25", "25.00", "1,200" or " 25 " (People's parseAmount, src/app/admin/people/data.ts).
 * Null when it isn't a positive amount with at most two decimals.
 */
export function parseAmount(text: string): number | null {
  const typed = text.replace(/[$\s]/g, "");
  if (typed.includes(",") && !/^\d{1,3}(,\d{3})*(\.\d{1,2})?$/.test(typed)) return null;
  const plain = typed.replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$|^\.\d{1,2}$/.test(plain)) return null;
  const n = Number(plain);
  return n > 0 ? n : null;
}

/** A tier's yearly price as typed, in whole dollars ("25.00" is 25), or null when it isn't one. */
export function tierPrice(text: string): number | null {
  const n = parseAmount(text);
  return n !== null && Number.isInteger(n) && n <= LIMITS.maxPrice ? n : null;
}

export const tiersToPublish = (tiers: TierDraft[]) =>
  tiers.map((t) => ({ id: t.id, name: t.name.trim(), price_cad: tierPrice(t.price) ?? 0 }));

export const sameTiers = (a: TierDraft[], b: TierDraft[]) => JSON.stringify(tiersToPublish(a)) === JSON.stringify(tiersToPublish(b));

/** Everything the page publishes at once. */
export interface JoinPageDraft {
  content: JoinPageContent;
  tiers: TierDraft[];
  /** The community photo (the referral page's banner); null for none. Only where the section shows. */
  photo?: CommunityPhoto | null;
}

/** Payments' words for a tier (src/app/admin/payments/Tiers.tsx). */
export const TIER_NAME_ERROR = "Enter a name up to 60 characters";
export const TIER_PRICE_ERROR = "Enter a whole dollar amount above 0";
export const TIER_TAKEN_ERROR = "Another tier already has this name";

/* ---------- Checking ---------- */

export type FieldKey =
  | "heading"
  | "subheading"
  | `${"benefits" | "steps"}.${string}.${"name" | "description"}`
  | `tiers.${string}.${"name" | "price"}`;

export interface Issue {
  field: FieldKey;
  message: string;
}

const tooLong = (max: number) => `Keep it to ${max} characters`;

function checkText(issues: Issue[], field: FieldKey, value: string, max: number, empty: string) {
  if (!value.trim()) issues.push({ field, message: empty });
  else if (value.trim().length > max) issues.push({ field, message: tooLong(max) });
}

/** What stops a publish. The server runs the same rules (join-page.md). */
export function validate(content: JoinPageContent): Issue[] {
  const issues: Issue[] = [];
  checkText(issues, "heading", content.heading, LIMITS.heading, "Write a heading");
  checkText(issues, "subheading", content.subheading, LIMITS.subheading, "Write a subheading");
  for (const b of content.benefits) {
    checkText(issues, `benefits.${b.id}.name`, b.name, LIMITS.name, "Name the benefit");
    checkText(issues, `benefits.${b.id}.description`, b.description, LIMITS.benefitDescription, "Describe the benefit");
  }
  for (const s of content.steps) {
    checkText(issues, `steps.${s.id}.name`, s.name, LIMITS.name, "Name the step");
    checkText(issues, `steps.${s.id}.description`, s.description, LIMITS.stepDescription, "Describe the step");
  }
  return issues;
}

/** The tier rules publish_join_page applies, in the same order. */
export function validateTiers(tiers: TierDraft[]): Issue[] {
  const issues: Issue[] = [];
  const names = tiers.map((t) => t.name.trim().toLowerCase().replace(/s+/g, " "));
  tiers.forEach((t, i) => {
    const name = t.name.trim();
    if (!name || name.length > LIMITS.tierName) issues.push({ field: `tiers.${t.key}.name`, message: TIER_NAME_ERROR });
    else if (names.indexOf(names[i]) !== i) issues.push({ field: `tiers.${t.key}.name`, message: TIER_TAKEN_ERROR });
    if (tierPrice(t.price) === null)
      issues.push({ field: `tiers.${t.key}.price`, message: TIER_PRICE_ERROR });
  });
  return issues;
}

/** Trimmed, as it's stored. */
export function toPublish(content: JoinPageContent): JoinPageContent {
  const item = (i: JoinPageItem) => ({ ...i, name: i.name.trim(), description: i.description.trim() });
  return {
    heading: content.heading.trim(),
    subheading: content.subheading.trim(),
    benefits: content.benefits.map(item),
    steps: content.steps.map(item),
  };
}

export function sameContent(a: JoinPageContent, b: JoinPageContent) {
  return JSON.stringify(toPublish(a)) === JSON.stringify(toPublish(b));
}

/**
 * Stored content as the join page uses it: anything missing or out of range falls back to today's copy,
 * so a bad row never breaks the page people pay on.
 */
export function readContent(stored: unknown): JoinPageContent {
  if (!stored || typeof stored !== "object") return DEFAULT_JOIN_PAGE;
  const s = stored as Partial<JoinPageContent>;
  const items = (v: unknown) =>
    Array.isArray(v)
      ? v.filter(
          (i): i is JoinPageItem =>
            !!i && typeof i.id === "string" && typeof i.icon === "string" && typeof i.name === "string" && typeof i.description === "string",
        )
      : null;
  const benefits = items(s.benefits);
  const steps = items(s.steps);
  const content: JoinPageContent = {
    heading: typeof s.heading === "string" ? s.heading : "",
    subheading: typeof s.subheading === "string" ? s.subheading : "",
    benefits: benefits ?? [],
    steps: steps ?? [],
  };
  const ok =
    benefits &&
    steps &&
    benefits.length >= LIMITS.minBenefits &&
    benefits.length <= LIMITS.maxBenefits &&
    steps.length <= LIMITS.maxSteps &&
    validate(content).length === 0;
  return ok ? content : DEFAULT_JOIN_PAGE;
}
