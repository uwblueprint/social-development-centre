import type { ReactNode } from "react";
import type { EmailReason } from "./reasons";

/*
 * Every user-facing string for the email flow (/unsubscribe/<token>, designed at /design/unsubscribe),
 * plus the strings the cancel-membership flow shares with it. Copy is from "SDC Unsubscribe & Cancel
 * Membership — Step Copy" (https://claude.ai/artifact/9oi6VCBrW5R1xkz3uA9DzV) where it has the string;
 * bracketed values in the doc are function arguments here.
 *
 * Strings marked "Not in doc" come from the FigJam flow, Jesse's unsubscribe page or design, and are
 * placeholders: confirm them with SDC. "Shallot" marks copy from the design review. "PM, 27 Nov" marks
 * copy from the PM after the client meeting.
 */

export const unsubscribeCopy = {
  pageTitle: "Unsubscribe from SDC emails", // Not in doc.

  /* Shared with the cancel-membership flow. */
  undoUnsubscribe: "Unsubscribed by mistake?",
  resubscribe: "Resubscribe",
  resubscribed: "You're subscribed again. You'll get emails from SDC again.", // Not in doc (Jesse's).
  // Says what happened (27 Nov meeting: "You're unsubscribed" alone isn't clear to the public).
  unsubscribed: "You're unsubscribed from emails",
  cancelMembership: "Cancel membership",
  back: "Back", // The top-left arrow's name for screen readers.

  emails: {
    // The unsubscribe page (footer link 1): a one-answer survey, optional, then the button. Shallot.
    heading: "Unsubscribe from SDC emails",
    // The first two answers are from the first version of this page; placeholders until SDC confirms them.
    question: "Mind telling us why you are unsubscribing?", // Shallot.
    reasons: {
      "too-many": "I get too many emails",
      "not-relevant": "The emails aren't relevant to me",
      done: "I don't want to be involved with SDC anymore", // Shallot.
    } satisfies Record<EmailReason, string>,
    unsubscribe: "Unsubscribe", // Shallot.

    // Under "You're unsubscribed from emails", for everyone. Shallot.
    stopped: "You won't get emails from SDC anymore.",

    /**
     * After unsubscribing, for members: what didn't change (PM, 27 Nov). The heading says what happened.
     * Says only what the record supports: "renews" only with a renewal date, the tier only when it has
     * one (a manual add may have neither).
     */
    membership: (tier: string | null, date: ReactNode | null) => {
      const which = tier ? `Your ${tier} membership` : "Your membership";
      if (date === null) return <>{which} is still active.</>; // Not in doc.
      return (
        <>
          {which} is still active and renews on <strong>{date}</strong>.
        </>
      );
    },
  },

  /* The real page only: a link that isn't anyone's, and actions that fail. Not in doc. */
  brokenLink: {
    // The referral page's words for the same case (src/features/referrals/copy.ts).
    heading: "This link doesn’t work",
    line: "It might be incomplete. Open Unsubscribe from your latest SDC email.",
    help: "Still stuck? Email sdcwr@waterlooregion.org and we'll unsubscribe you.",
  },
  unsubscribeFailed: "We couldn't unsubscribe you. Check your connection and try again.",
  resubscribeFailed: "We couldn't resubscribe you. Check your connection and try again.",
};
