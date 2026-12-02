/**
 * "Mind telling us why you are unsubscribing?" answers on the unsubscribe page: one answer, optional.
 * Saved to people.unsubscribe_why (give_unsubscribe_reason, docs/backend/unsubscribe.md).
 */
export const emailReasons = ["too-many", "not-relevant", "done"] as const;
export type EmailReason = (typeof emailReasons)[number];
