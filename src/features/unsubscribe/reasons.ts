/**
 * "Mind telling us why you are unsubscribing?" answers on the unsubscribe page: one answer, optional.
 * Nothing stores them yet, so the real page hides the question (docs/backend/unsubscribe.md).
 */
export const emailReasons = ["too-many", "not-relevant", "done"] as const;
export type EmailReason = (typeof emailReasons)[number];
