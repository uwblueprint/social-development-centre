import type { ReactNode } from "react";
import type { MembershipReason } from "./reasons";

/*
 * Every user-facing string for the cancel-membership flow (/cancel/<token> and /design/cancel-membership).
 * Strings shared with the email flow (Unsubscribe, Resubscribe, Cancel membership, "You can close this tab
 * now") are in ../unsubscribe/copy.tsx. Copy is from "SDC Unsubscribe & Cancel Membership — Step Copy"
 * (https://claude.ai/artifact/9oi6VCBrW5R1xkz3uA9DzV) or from Shallot where marked; strings marked
 * "Not in doc" are placeholders: confirm them with SDC before build.
 */

export const cancelCopy = {
  pageTitle: "Cancel your membership", // Not in doc.
  // The name in the card header on every step, so each step reads as part of cancelling. Shallot.
  flowName: "Cancel membership",
  progressLabel: "Cancellation progress", // The bar's name for screen readers. Not in doc.

  /* The emoji over the heading once someone accepts an offer (Shallot). Drafts. */
  emoji: {
    switched: "🎉", // You've switched to [tier]
    unsubscribed: "📭", // You're unsubscribed (membership kept)
  },


  /* "Your membership is kept active": after "Keep membership" (with confetti). */
  active: {
    heading: "Your membership is kept active", // Shallot.
    thanks: "Thank you for your support!", // Shallot.
  },

  /* Step 1, the survey: one question, no follow-ups on this page. */
  reasons: {
    heading: "Before you go", // Shallot.
    question: "What's the main reason you're cancelling?", // Shallot.
    options: {
      emails: "I get too many emails",
      budget: "It's too expensive right now", // Shallot.
      done: "I don't want to be involved with SDC anymore",
    } satisfies Record<MembershipReason, string>,
    continue: "Continue", // Not in doc.
  },

  /* Every step of cancelling offers this, bottom left (Shallot: "at each stage user should be able to keep membership"). */
  keepMembership: "Keep membership", // Shallot.

  /*
   * Step 2, the retention offer: one page per answer that has something to offer, each offer in a card
   * whose button accepts it (Shallot). "No longer involved" (or no answer) skips it.
   */
  offer: {
    // Too many emails → unsubscribe from emails instead (FigJam).
    emails: {
      heading: "Unsubscribe from emails instead?", // Shallot.
      line: "You'll stop getting emails from SDC and stay a member.", // Shallot.
      action: "Unsubscribe from emails", // Not in doc.
    },
    // Too expensive → a card per lower tier (Shallot: title, price, "Choose [tier] instead"). Prices are per year.
    budget: {
      heading: "Pay less instead", // Not in doc.
      // The date on its own line (Shallot).
      line: (date: ReactNode) => (
        <>
          A lower tier starts at your next renewal on
          <br />
          <strong>{date}</strong>.
        </>
      ), // Not in doc.
      current: "Current plan", // Not in doc. The badge on the member's own tier.
      price: (amount: string) => `${amount} a year`,
      choose: "Continue", // Shallot.
      // The accessible name, so screen readers can tell the cards' Continue buttons apart. Starts with the visible label (WCAG 2.5.3).
      chooseLabel: (tier: string) => `Continue with ${tier}`,
      notConfirmed:
        "PayPal hasn't confirmed your plan change. If you approved it, reload this page in a minute. If not, go back to try again or cancel.", // Not in doc.
      goBack: "Go back", // Not in doc.
    },
    continueToCancel: "Continue to cancel", // Not in doc.
  },

  /*
   * After Continue on a Pay less card: what's left of this year, then confirm (after Dribbble's
   * "Confirm your cancellation"). Continue on the current plan's card confirms keeping it.
   */
  plan: {
    daysLeft: (days: number, tier: string) => (
      <>
        You still have <strong>{days} days</strong> left on your {tier} plan.
      </>
    ), // Not in doc.
    heading: "Confirm your plan change", // Shallot.
    change: (tier: string, date: ReactNode, amount: ReactNode) => (
      <>
        From <strong>{date}</strong>, you{"'"}ll be a {tier} member for <strong>{amount}</strong> a year. You{"'"}ll have
        access to:
      </>
    ), // Not in doc.
    confirm: "Confirm plan change", // Not in doc.
    changeTo: (tier: string, date: ReactNode, amount: ReactNode) => (
      <>
        From <strong>{date}</strong>, your membership will be <strong>{tier}</strong> at <strong>{amount}</strong> a year.
      </>
    ), // Not in doc.
    paypalNext: "Next, PayPal will ask you to approve this change.", // Not in doc.
    failed: "We couldn't change your plan. Check your connection and try again.", // Not in doc.
    keepHeading: "Keep your plan", // Not in doc.
    keep: (tier: string, amount: ReactNode) => (
      <>
        You{"'"}ll stay a {tier} member for <strong>{amount}</strong> a year, with access to:
      </>
    ), // Not in doc.
    confirmKeep: (tier: string) => `Stay a ${tier}`, // Not in doc.
  },

  /* End screen after switching tier. */
  switched: {
    heading: (tier: string) => `You've switched to ${tier}`, // Shallot.
    body: (date: ReactNode, amount: ReactNode) => (
      <>
        From <strong>{date}</strong>, you{"'"}ll pay <strong>{amount}</strong> a year.
      </>
    ), // Not in doc.
    undoQuestion: "Changed your mind?", // Not in doc.
    undo: (tier: string) => `Stay a ${tier}`, // Not in doc.
    stayed: (tier: string) => `You'll stay a ${tier} member`, // Not in doc. The heading after the undo.
  },

  /* End screen after "Unsubscribe from emails instead": the heading after Resubscribe. */
  resubscribed: "You're subscribed again", // Not in doc.

  /*
   * Confirm: cancelling takes effect now (27 Nov meeting). Memberships are yearly and non-refundable (Shallot).
   * The design lists the member's own benefits here; the real page can't yet (it doesn't load their tier),
   * so the first sentence names them instead.
   */
  confirm: {
    heading: "Cancel your membership?",
    whatEnds:
      "Your voting rights and member benefits end immediately. Memberships are yearly and non-refundable. Once you confirm your cancellation, you won't be charged again.", // Shallot, after the first sentence.
    confirm: "Confirm cancellation", // Shallot.
    failed: "We couldn't cancel your membership. Check your connection and try again.", // Not in doc.
  },

  /* A link that isn't anyone's. The heading is the unsubscribe page's. */
  brokenLink: {
    line: "Open Cancel membership from your latest SDC email.",
    help: "Still stuck? Email sdcwr@waterlooregion.org and we'll cancel it for you.",
  },

  cancelled: {
    heading: "Your membership has been cancelled", // Shallot. Above the photo card.
    // The photo card (Shallot, after the referral page's banner): this over the photo, then the words under it.
    overlay: "Thank you for being a part of SDC", // Shallot.
    // How long they were a member: whole years, or months under a year.
    length: (years: number, months: number) =>
      years >= 1 ? `${years} ${years === 1 ? "year" : "years"}` : `${months} ${months === 1 ? "month" : "months"}`,
    // Under a month as a member, or with no dates, only the first sentence (Shallot).
    sorry: "We're sorry to see you go.", // Shallot.
    // Shallot. Someone whose membership had already ended gets the from–to form, so it doesn't read as if they're still a member.
    membership: (since: string, length: string, until?: string) => (
      <>
        {until ? (
          <>
            You{"'"}ve been an SDC member from <strong>{since}</strong> to <strong>{until}</strong>.
          </>
        ) : (
          <>
            You{"'"}ve been an SDC member since <strong>{since}</strong>.
          </>
        )}{" "}
        That{"'"}s {length} of support!
      </>
    ),
    // Shallot; "rejoin" is the link (rejoin in the sentence, not a separate button).
    thanks: (link: ReactNode) => (
      <>
        SDC runs on the generosity of members like you, so thank you for being part of it. You{"'"}re welcome to {link}{" "}
        anytime.
      </>
    ),
    rejoinLink: "rejoin",
  },
};
