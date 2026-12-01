/*
 * "Gifted membership": someone who ticked "Support gifted memberships" when they joined and paid for it. Screens treat
 * it like a tier (People's tier filter, an automatic email's tiers), but it sits beside a person's tier rather than
 * replacing it: a Supporter who gifts is on the Supporter tier and has a gifted membership.
 *
 * It counts only once the payment went through: a pending or declined payment isn't a gift. Real data doesn't
 * record gifts yet (docs/launch/backend-needed.md, Gifted memberships), so on real data nobody has one and every screen
 * hides it.
 */

/** The label, shown as written wherever a tier name would be. */
export const GIFTED_MEMBERSHIP = "Gifted membership";

/** The id an automatic email's audience stores in its tier list. */
export const GIFTED_TIER_ID = "gifted";

/** "Gifted $25": the gift's share of a payment, as its own Activity line. */
export const giftedLine = (amount: string) => `Gifted ${amount}`;
