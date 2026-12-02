/*
 * Placeholder plans for the membership join page. Names, prices and features are stand-ins until SDC
 * confirms them; the layout is what's under review. Backend needs: docs/backend/join.md.
 */

export type PlanId = "supporter" | "member" | "sustainer";

export interface Plan {
  id: PlanId;
  name: string;
  /** Two short lines under the name in the comparison table. */
  summary: [string, string];
  /** Yearly price in dollars. */
  price: number;
  badge?: string;
}

export const PLANS: Plan[] = [
  { id: "supporter", name: "Supporter", summary: ["Placeholder line", "Placeholder line"], price: 5 },
  { id: "member", name: "Member", summary: ["Placeholder line", "Placeholder line"], price: 25 },
  { id: "sustainer", name: "Sustainer", summary: ["Placeholder line", "Placeholder line"], price: 60, badge: "Most support" },
];

/** A tier the join page offers: published on /admin/join-page (get_join_page). */
export interface JoinTier {
  id: string;
  name: string;
  /** Whole dollars a year. */
  price: number;
}

const DOLLARS = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 0, maximumFractionDigits: 0 });

/** Whole dollars as the rest of the app writes Canadian dollars: "$25", "$1,000". */
export const dollars = (amount: number) => DOLLARS.format(amount);

/**
 * The published tiers, or these placeholder plans when there are none (nothing set up, or the read failed).
 * Used by the join form (choices, price range, the total), the PayPal stand-in and the thank-you page.
 */
export function offeredTiers(tiers: JoinTier[]): JoinTier[] {
  return tiers.length > 0 ? tiers : PLANS.map(({ id, name, price }) => ({ id, name, price }));
}

/** A cell is either included (check), not included, or a short value. */
export type FeatureValue = boolean | string;

export interface Feature {
  label: string;
  description?: string;
  values: Record<PlanId, FeatureValue>;
}

export const FEATURES: Feature[] = [
  {
    label: "Feature with a description",
    description: "A sentence that explains this feature in a little more detail.",
    values: { supporter: "1", member: "2", sustainer: "6" },
  },
  { label: "Feature that differs", values: { supporter: false, member: true, sustainer: true } },
  { label: "Feature everyone gets", values: { supporter: true, member: true, sustainer: true } },
  {
    label: "Another feature with a description",
    description: "One more line of supporting text.",
    values: { supporter: true, member: true, sustainer: true },
  },
  { label: "Feature everyone gets", values: { supporter: true, member: true, sustainer: true } },
];

/**
 * How the person reached the page, read from the link: `/join?via=referral&ref=<code>`, `?via=event`
 * (the QR code at an SDC table), `?via=social`. Anything else, or nothing, is the website.
 */
export type Channel = "website" | "referral" | "event" | "social";

export function channelFrom(via: string | string[] | undefined): Channel {
  return via === "referral" || via === "event" || via === "social" ? via : "website";
}

/** Demo stand-ins for what the link would look up: the referrer's first name and the event's name. */
// The demo world's referrer and a signup link (src/lib/demo/world.ts), as on the referral page (/design/referrals).
export const DEMO_REFERRER = "Dan";
export const DEMO_EVENT = "Fall community fair";

/** The referral link's welcome, naming the member who sent it. */
export function referralWelcome(referrer: string) {
  return {
    title: `${referrer} invited you to join SDC`,
    lede: `Members like ${referrer} help decide what SDC works on in Waterloo Region, from housing and poverty to climate. Join for {range}, whatever you can afford.`,
  };
}

/** The welcome screen's heading and opening line for each channel. `{range}` is the price range. */
export const WELCOME: Record<Channel, { title: string; lede: string }> = {
  website: {
    title: "Your community, your say",
    lede: "SDC members shape local work on housing, poverty and climate. Join for {range}, whatever you can afford.",
  },
  referral: referralWelcome(DEMO_REFERRER),
  event: {
    title: `Welcome to the ${DEMO_EVENT}`,
    lede: "Become an SDC member while you're here. Join for {range}, whatever you can afford.",
  },
  social: {
    title: "Saw us online? Make it official",
    lede: "SDC members shape local work on housing, poverty and climate. Join for {range}, whatever you can afford.",
  },
};
