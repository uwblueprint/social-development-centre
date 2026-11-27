/*
 * Demo data for the email flow (/design/unsubscribe) and the cancel-membership flow
 * (/design/cancel-membership), all in memory. The types are the contract the real
 * feature fills from the member's record (via the per-recipient token in the email link); every value
 * below is made up. The flow follows the "Unsub flow" FigJam board:
 * https://www.figma.com/board/jvbGjJ6Wb3CZIOjTB6x81Z/Unsub-flow
 */

/** "What's the main reason you're cancelling?" answers. Too many emails and too expensive each have a retention offer. */
export const membershipReasons = ["emails", "budget", "done"] as const;
export type MembershipReason = (typeof membershipReasons)[number];

export type MembershipStatus = "active" | "cancelled" | "none";

export interface Tier {
  id: string;
  name: string;
  /** Dollars a year: membership is one annual payment that renews at 12 months. */
  yearlyPrice: number;
}

export const tiers: Tier[] = [
  { id: "friend", name: "Friend", yearlyPrice: 5 },
  { id: "supporter", name: "Supporter", yearlyPrice: 25 },
  { id: "sustainer", name: "Sustainer", yearlyPrice: 60 },
];

export interface DemoMember {
  firstName: string;
  /**
   * A paying member. Comes from the member's record (looked up from the email link's token), never
   * from the URL. The demo person is always a member; set this to false to preview a subscriber.
   */
  isMember: boolean;
  email: string;
  tierId: string;
  /** ISO dates (YYYY-MM-DD). The membership renews 12 months after the join date, then every 12 months. */
  renewsOn: string;
  memberSince: string;
}

export const demoMember: DemoMember = {
  firstName: "Priya",
  isMember: true,
  email: "priya.shah@example.com",
  tierId: "sustainer",
  renewsOn: "2027-04-15",
  memberSince: "2023-04-15",
};

/** Fixed so screenshots and reviews show the same dates every day. */
export const DEMO_TODAY = "2026-11-11";

/** "Mind telling us why you are unsubscribing?" answers on the unsubscribe page: one answer, optional. Stored with the unsubscribe. */
export const emailReasons = ["too-many", "not-relevant", "done"] as const;
export type EmailReason = (typeof emailReasons)[number];

/* ---- Dates and money, written the way the copy reads them ---- */

const parse = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const toIso = (date: Date) => date.toISOString().slice(0, 10);

export function addMonths(iso: string, months: number): string {
  const date = parse(iso);
  date.setUTCMonth(date.getUTCMonth() + months);
  return toIso(date);
}

export function addDays(iso: string, days: number): string {
  const date = parse(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}

const dateFormat = new Intl.DateTimeFormat("en-CA", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
export const formatDate = (iso: string) => dateFormat.format(parse(iso));

const monthYearFormat = new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });
/** "April 2023": how long someone has been a member. */
export const formatMonthYear = (iso: string) => monthYearFormat.format(parse(iso));

/** Days from one ISO date to another (20 from November 11 to December 1). */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((parse(toIso).getTime() - parse(fromIso).getTime()) / 86_400_000);
}

/**
 * What each tier gets, for "Confirm your plan change". Placeholders: SDC hasn't said what the tiers
 * include. Each tier has everything the tier below it has.
 */
export const tierBenefits: Record<string, string[]> = {
  friend: ["Voting rights at SDC's annual meeting", "The member update"],
  supporter: ["Voting rights at SDC's annual meeting", "The member update", "Invitations to member events"],
  sustainer: [
    "Voting rights at SDC's annual meeting",
    "The member update",
    "Invitations to member events",
    "Early access to SDC's research reports",
  ],
};

/** Whole months from one ISO date to another (43 for April 15, 2023 to November 11, 2026). */
export function wholeMonths(fromIso: string, toIso: string): number {
  const from = parse(fromIso);
  const to = parse(toIso);
  // UTC throughout, like parse(): local getters would shift a day near midnight and differ between server and browser.
  return (
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    (to.getUTCMonth() - from.getUTCMonth()) -
    (to.getUTCDate() < from.getUTCDate() ? 1 : 0)
  );
}

const moneyFormat = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 2, minimumFractionDigits: 0 });
export const formatMoney = (dollars: number) => moneyFormat.format(dollars);

export const tierById = (id: string) => tiers.find((t) => t.id === id) ?? tiers[0];
