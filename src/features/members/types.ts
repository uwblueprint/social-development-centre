import type { ResponseDetail } from "@/features/community-survey/model";
import type { PersonRow } from "@/features/people/person";

/**
 * The Member Directory's data, as the screens receive it. Written against the database in
 * docs/backend/member-directory.md; the design screens in src/app/design/ build against these types.
 */

/** Why no email reaches them. Unsubscribe always wins; a bounce clears when their address changes. */
export type Subscription = "subscribed" | "unsubscribed" | "bounced";

export interface Tag {
  id: string;
  name: string;
}

/** A row on the members list. */
export interface MemberRow extends PersonRow {
  firstName: string | null;
  lastName: string | null;
  joinedAt: string;
  /** YYYY-MM-DD: 12 months after joining unless an admin moved it (a renewal). */
  endsAt: string;
  tags: Tag[];
  subscription: Subscription;
}

/** A tag with how many members have it, for the tag manager. */
export interface TagSummary extends Tag {
  memberCount: number;
}

export interface Note {
  id: string;
  body: string;
  createdAt: string;
  createdBy: string | null;
  /** When it was last edited; earlier versions are in getNoteRevisions(). */
  editedAt: string | null;
  /** Who last edited it, when it has been edited and they're still on the list. */
  editedBy: string | null;
}

export interface NoteRevision {
  body: string;
  writtenBy: string | null;
  writtenAt: string;
}

export interface Referral {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
  /** Set once they became a member. */
  joinedAt: string | null;
  personId: string | null;
}

export type SendStatus = "scheduled" | "waiting_for_review" | "sent" | "not_sent";

/** One email in a member's history: every send, upcoming ones included. */
export interface EmailHistoryEntry {
  sendId: string;
  emailName: string;
  /** What started it: a member event kind for automatic emails, null for one-off emails. */
  startedBy: string | null;
  startedByTag: string | null;
  status: SendStatus;
  notSentReason: string | null;
  sendAt: string;
  sentAt: string | null;
  couldNotSend: boolean;
  subject: string | null;
  edited: boolean;
}

export type TimelineKind =
  | "joined"
  | "referred_someone"
  | "referral_joined"
  | "tag_added"
  | "tier_chosen"
  | "cancelled"
  | "tag_removed"
  | "note"
  | "email"
  | "unsubscribed"
  | "resubscribed"
  | "bounced"
  | "bounce_cleared"
  | "name_edited"
  | "email_edited";

/** One line on a member's timeline, newest first. */
export interface TimelineEntry {
  at: string;
  kind: TimelineKind;
  tagName: string | null;
  referralId: string | null;
  noteId: string | null;
  sendId: string | null;
  emailStatus: SendStatus | null;
  /** Note text, email name, chosen tier's name, unsubscribe reason, bounce detail, or the name or email before an edit, depending on kind. */
  body: string | null;
  /** Who did it, by name or email, when it was an admin. */
  by: string | null;
  edited: boolean;
}

/** Everything on one member's page. */
export interface MemberDetail {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  joinedAt: string;
  /** YYYY-MM-DD. Null once they've cancelled. */
  endsAt: string | null;
  joinEmails: boolean;
  hasSignedIn: boolean;
  subscription: Subscription;
  unsubscribeReason: string | null;
  bounceDetail: string | null;
  tags: Tag[];
  referredBy: { id: string; name: string | null; email: string } | null;
  referrals: Referral[];
  notes: Note[];
  timeline: TimelineEntry[];
  emails: EmailHistoryEntry[];
}

/** One person on the People page's list. Dates are timestamps; tags are in the order an admin put them, then the order they were added. */
export interface DirectoryPerson {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  joinedAt: string;
  /** YYYY-MM-DD (`memberships.ends_at`). Null for someone who isn't a member now. */
  endsAt: string | null;
  /** Their active PayPal subscription's next billing day in Waterloo Region (YYYY-MM-DD), today or later. Null without one. */
  renewsOn: string | null;
  unsubscribedAt: string | null;
  tags: { id: string; name: string; addedAt: string }[];
  /** The referrer's name, or their email when there's no name. */
  referredBy: string | null;
  /** Their membership tier (`memberships.tier_id`), deleted tiers included; null when they have none. */
  tier: { id: string; name: string } | null;
  /** When they cancelled, for someone who isn't a member now. */
  cancelledAt: string | null;
  /**
   * Set when their PayPal payment failed: "payment_problem" (PayPal is retrying) or "suspended" (paused after two
   * failures), with the token for the link they use to fix it (/update-payment/<token>). Null otherwise.
   */
  paymentProblem: { status: "payment_problem" | "suspended"; updateToken: string } | null;
  /** PayPal holds a subscription of theirs it can bill (not pending, not cancelled): their tier is PayPal's. */
  payPalLive: boolean;
}

/** A payment matched to a person (PayPal). */
export interface PersonPayment {
  id: string;
  personId: string;
  /**
   * Negative for money taken back: "reversal" is a chargeback; "refund" is a payment reversed in PayPal (SDC doesn't refund, but PayPal can still send one).
   * "gift": a gifted membership's share of a PayPal charge (negative when that share went back).
   */
  kind: "payment" | "gift" | "refund" | "reversal";
  /** PayPal's transaction id: a charge with a gift is a payment row and a gift row sharing it. */
  paypalTransactionId: string | null;
  amountCents: number;
  currency: string;
  paidAt: string;
  /** When the row was written: for a payment an admin recorded, when they recorded it. */
  recordedAt: string;
  /** "online" is PayPal; cash, cheque and e-transfer were recorded by an admin. */
  method: "online" | "cash" | "cheque" | "etransfer";
  note: string | null;
  tier: { id: string; name: string } | null;
}

export interface DirectoryTag {
  id: string;
  name: string;
  /** One of the kit's tag colours; null where the tag colours migration hasn't run. */
  color: string | null;
}

/** One person's panel: everything getMember reads, plus their payments. */
export interface PersonDetail {
  member: MemberDetail;
  payments: PersonPayment[];
  /** Their community survey responses, newest first. Null when they couldn't load: the rest of the panel still shows. */
  survey: ResponseDetail[] | null;
}
