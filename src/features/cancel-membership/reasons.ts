/** The answers to "What's the main reason you're cancelling?". */
export const membershipReasons = ["emails", "budget", "done"] as const;
export type MembershipReason = (typeof membershipReasons)[number];
