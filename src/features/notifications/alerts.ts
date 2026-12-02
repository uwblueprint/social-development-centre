import type { NotificationType } from "./types";

/*
 * Email alerts: one per kind of notification, each a list of admins (none = off). Settings shows them; the
 * daily run emails each admin what's new for theirs (digest.ts). Labels and wording from the Settings design
 * (#77). Backend: docs/backend/notifications.md, "Email alerts".
 */

export type AlertGroup = "Outbox" | "Payments" | "Members";

export interface Alert {
  key: NotificationType;
  group: AlertGroup;
  label: string;
  /** Finishes "We'll email … when" in the confirmation, and the field's label. */
  when: string;
}

/** Not listed: `pausesOrTierChanges`. Nothing writes it yet, so an alert for it would never send. */
export const ALERTS: Alert[] = [
  { key: "outboxWaiting", group: "Outbox", label: "Email waiting for review", when: "an email is waiting for review in the Outbox" },
  { key: "outboxPastDue", group: "Outbox", label: "Email past due", when: "a review email is past due and won't send until it's approved" },
  { key: "outboxFailed", group: "Outbox", label: "Emails couldn't send", when: "an email couldn't send after 3 tries" },
  { key: "paymentDeclined", group: "Payments", label: "Card declined", when: "someone's card is declined" },
  { key: "paymentsStopped", group: "Payments", label: "Payments stopped", when: "someone's payments stop after 2 declined cards" },
  { key: "paymentUnmatched", group: "Payments", label: "Payment not matched", when: "a payment comes in that we can't match to a person" },
  // The key stays "refunds": the backend owns it. SDC never gives money back, so the alert is for chargebacks.
  { key: "refunds", group: "Payments", label: "Chargeback", when: "a payer's bank takes a payment back" },
  { key: "paymentReceived", group: "Payments", label: "Payment received", when: "a payment comes in" },
  { key: "memberJoins", group: "Members", label: "Someone joins", when: "someone joins" },
  { key: "cancels", group: "Members", label: "Membership cancelled", when: "someone cancels their membership" },
  { key: "unsubscribes", group: "Members", label: "Unsubscribes from emails", when: "someone unsubscribes from emails" },
  { key: "referralJoins", group: "Members", label: "Referral joins", when: "someone joins from a referral" },
];

/**
 * The digest's To do, in its order: listed every day while still open, however old. Every other kind is listed once,
 * under New notifications. admin_alert_digests() has the same list (20261202001300_alert_digest_todo.sql).
 */
export const TODO_TYPES = ["outboxWaiting", "outboxPastDue", "outboxFailed", "paymentsStopped", "paymentUnmatched"] as const satisfies readonly NotificationType[];

export const ALERT_GROUPS: AlertGroup[] = ["Outbox", "Payments", "Members"];

/** Each group is its own section on the page. */
export const ALERT_GROUP_TITLES: Record<AlertGroup, string> = {
  Outbox: "Outbox alerts",
  Payments: "Payment alerts",
  Members: "Member alerts",
};

/** Admin person ids per alert. Every listed alert is present; an empty list is off. */
export type AlertRecipients = Record<NotificationType, string[]>;

/** Someone an alert can go to: the people on the Admins page. */
export interface AlertAdmin {
  id: string;
  name: string | null;
  email: string;
}
