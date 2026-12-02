/**
 * Every member-facing and admin-facing string for membership payments, in one place, so wording can be
 * reviewed with SDC and changed here.
 */

export const memberCopy = {
  cardTitle: "Your membership",
  status: {
    none: "Pay for your membership with PayPal. It renews automatically until you cancel.",
    pending: "We’re confirming your payment with PayPal. This usually takes less than a minute.",
    active: "Your membership is active.",
    payment_problem: "Your last membership payment didn’t go through. PayPal will try again in a few days.",
    suspended: "Your membership payments are paused because two payments didn’t go through.",
    cancelling: "You cancelled your membership payments. PayPal won’t charge you again.",
    cancelled: "Pay for your membership with PayPal. It renews automatically until you cancel.",
  },
  nextPayment: (date: string) => `Your next payment is on ${date}.`,
  cancelsOn: (date: string) => `Resubscribe before ${date} to pick up where you left off, with no new sign-up.`,
  payButton: "Pay membership",
  resubscribeButton: "Resubscribe",
  resubscribed: "You’re paying for your membership again.",
  alreadyActive: "Your payment went through. Your membership is active.",
  updatePaymentLink: "Update your payment method in PayPal",
  resumeButton: "Resume membership",
  resumeHint: "Update your payment method in PayPal first, then resume.",
  cancelButton: "Cancel membership payments",
  cancelTitle: "Cancel your membership payments?",
  cancelDescription:
    "PayPal will stop charging you. You’ll stay an SDC member, and you can resubscribe before your next payment date without signing up again.",
  cancelConfirm: "Yes, cancel payments",
  cancelKeep: "Keep paying",
  thanksTitle: "Thank you!",
  thanksConfirming: "We’re confirming your payment with PayPal. This page updates by itself.",
  thanksDone: "Your membership is active. PayPal will email you a receipt.",
  thanksSlow: "PayPal is taking longer than usual. You can leave this page; your membership updates by itself.",
  defaultPlanName: "Membership",
  perInterval: { DAY: "day", WEEK: "week", MONTH: "month", YEAR: "year" } as Record<string, string>,
  backToMembersArea: "Back to the members’ area",
  errors: {
    notConfigured: "Payments aren’t set up yet. Please try again later.",
    unknownPlan: "That membership isn’t available. Refresh the page and try again.",
    alreadyPaying: "You already have a membership subscription.",
    alreadyStarted: "You’ve already started paying in another tab. Refresh this page.",
    paypalDown: "We couldn’t reach PayPal. Try again in a few minutes.",
    nothingToCancel: "You don’t have membership payments to cancel.",
    nothingToResume: "Your membership isn’t paused.",
    resumeFailed: "PayPal couldn’t resume your membership. Check your payment method in PayPal, then try again.",
    generic: "Something went wrong. Try again.",
  },
};

/** Why a button is off, shown beside it (AGENTS.md rule 5). */
export const disabledReasons = {
  planNotSetUp: "This membership isn’t available yet.",
};

export const adminCopy = {
  pageTitle: "Payments",
  membersHeading: "Members and payments",
  unmatchedHeading: "Unmatched payments",
  unmatchedIntro: "PayPal payments we couldn’t link to a member, for example someone who paid SDC’s PayPal directly.",
  noMembers: "No members or payments yet.",
  noUnmatched: "Every payment is linked to a member.",
  status: {
    none: "Not paying",
    pending: "Confirming",
    active: "Active",
    payment_problem: "Payment problem",
    suspended: "Suspended",
    cancelling: "Cancelling",
    cancelled: "Not paying",
  },
  cancelsOn: (date: string) => `Ends ${date}`,
  cancelButton: "Cancel",
  cancelAccessible: (name: string) => `Cancel ${name}’s membership payments`,
  cancelTitle: (name: string) => `Cancel ${name}’s membership payments?`,
  cancelDescription:
    "PayPal stops charging them. They stay a member, and can resubscribe before their next payment date without signing up again.",
  cancelConfirm: "Yes, cancel payments",
  cancelKeep: "Keep paying",
  cancelDone: (name: string) => `${name}’s membership payments are cancelled.`,
  assignButton: "Assign",
  assignAccessible: (amount: string, date: string) => `Assign the ${amount} payment from ${date} to a member`,
  assignTitle: "Assign payment to a member",
  assignMemberLabel: "Member",
  assignMemberPlaceholder: "Select a member",
  assignSubmit: "Assign payment",
  assignDone: "Payment assigned.",
  errors: {
    chooseMember: "Choose a member.",
    generic: "Something went wrong. Try again.",
    paypalDown: "We couldn’t reach PayPal, so nothing changed. Try again in a few minutes.",
  },
};

/**
 * The payment update link (/update-payment/<token>) and the People panel line that copies it. Drafts:
 * confirm the wording with SDC (AGENTS.md: user-facing copy comes from the product owner).
 */
export const updatePaymentCopy = {
  pageTitle: "Update your payment",
  greeting: (firstName: string | null) => (firstName ? `Hi ${firstName},` : "Hi,"),
  problem: {
    title: "Your membership payment didn’t go through",
    description:
      "PayPal will try again in a few days. To make sure it works, update the card or bank account PayPal uses for your SDC membership.",
  },
  suspended: {
    title: "Your membership payments are paused",
    description:
      "Two payments didn’t go through, so PayPal stopped trying. Update your payment method in PayPal, then come back here and resume your membership.",
  },
  active: { title: "Your payments are up to date", description: "There’s nothing to fix. Thank you for supporting SDC." },
  ended: { title: "There’s nothing to update", description: "These membership payments have ended. Contact SDC if you have questions." },
  unknown: { title: "This link doesn’t work", description: "Ask SDC for a new link to update your payment." },
  unread: { title: "We couldn’t load this page", description: "Try again in a few minutes." },
  openPayPal: "Update your payment method in PayPal",
  payPalHint: "Opens PayPal. Find Social Development Centre under your automatic payments and change the payment method.",
  resume: "Resume membership",
  resumed: { title: "Your membership is active again", description: "PayPal will charge your updated payment method on your next billing date." },
  /* "Pay again": for someone who paid without a PayPal account, so has nowhere to change their card. */
  payAgain: {
    heading: "Paid without a PayPal account?",
    description:
      "You can pay again with a new card instead. This replaces your current membership payments and starts a new year from today. You stay a member the whole time.",
    tierLabel: "Membership",
    perYear: (amount: string) => `${amount} a year`,
    submit: "Pay again with PayPal",
  },
  /* The page for someone whose payments ended (back from PayPal without paying, after "pay again"). */
  choose: {
    title: "Pay for your membership",
    description: "Choose your membership and pay on PayPal’s page. You stay a member while you do.",
    submit: "Pay with PayPal",
  },
  errors: {
    chooseTier: "Choose a membership.",
    cantPayAgain: "This link can't be used to pay again. Ask SDC for a new link.",
  },
  /* People → a person → Payments. */
  admin: {
    problemTitle: "Last payment didn’t go through.",
    suspendedTitle: "Payments paused after two failed payments.",
    description: "Send them this link to update their payment method in PayPal. It works without signing in.",
    copy: "Copy link",
    copied: "Link copied",
    copyFailed: "Couldn't copy. Select it below to copy it yourself",
  },
};
