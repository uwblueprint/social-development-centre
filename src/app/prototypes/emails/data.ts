/**
 * Every email the platform sends, could send or shouldn't send, as of 26 Nov 2026 (the
 * preview/all-merged-2026-11-26 branch). Demo data: names, amounts and links are made up.
 */

export type Audience = "members" | "admins";

/** Where the email stands today. */
export type Status = "sends" | "built" | "recommended" | "skip";

export const STATUS_LABEL: Record<Status, string> = {
  sends: "Sends now",
  built: "Built, not sending",
  recommended: "Recommended",
  skip: "Don't send",
};

export const STATUS_VARIANT = {
  sends: "success",
  built: "warning",
  recommended: "info",
  skip: "neutral",
} as const;

export type Footer = "member" | "admin" | "sign-in" | "digest";

export type Email = {
  id: string;
  audience: Audience;
  status: Status;
  /** Short name for the jump list. */
  name: string;
  /** Finishes "Sends when …". */
  when: string;
  /** What exists today, or why we'd add or skip it. */
  note: string;
  to: string;
  subject: string;
  title: string;
  body: string[];
  action?: string;
  /** A link to copy when the button doesn't work, shown under it. */
  copyLink?: string;
  footer: Footer;
  /** Facts shown as a small table in the email, e.g. tier and amount. */
  facts?: [string, string][];
  /** The morning summary for admins: drawn by its own layout instead of title, body and action. */
  digest?: Digest;
};

/** A notification someone has to act on: what, the one fact that matters, and the button that does it. */
export type DigestTodo = { title: string; detail: string; action: string };

export type Digest = {
  /** The day it's sent: "Thursday 26 November". Absolute, because it may be read days later. */
  date: string;
  /** When the last digest went out. No action needed lists what's new since then; To do lists everything still open. */
  since: string;
  todo: DigestTodo[];
  /** Everything else, one line per kind. */
  fyi: string[];
};

const MEMBER = "Amara Okafor <amara.okafor@example.org>";
const ADMIN = "Suhanya Ketheeswaran <suhanya@waterlooregion.org>";

export const EMAILS: Email[] = [
  // ---------- Sends now ----------
  {
    id: "admin-sign-in",
    audience: "admins",
    status: "sends",
    name: "Sign-in link",
    when: "an admin asks to sign in, is added on the Admins page, or someone presses Resend link",
    note: "Supabase sends it from supabase/templates/sign-in.html. One template does three jobs: signing in, the invite when you add an admin, and Resend link.",
    to: ADMIN,
    subject: "Sign in to Potluck",
    title: "Sign in to Potluck",
    body: [
      "Click the button below to sign in. The link works once and expires in 1 hour.",
    ],
    action: "Sign in to Potluck",
    copyLink:
      "https://sdc.waterlooregion.org/auth/confirm?token_hash=pkce_8f2c41d9a7e3",
    footer: "sign-in",
  },
  {
    id: "automatic",
    audience: "members",
    status: "sends",
    name: "Automatic emails SDC writes",
    when: "someone joins (with or without a referral), refers someone, their referral joins, or gets a tag",
    note: "SDC writes these on the Automatic emails page; the daily run sends them by SMTP with the shared footer. This one is an example. Outside production, only allowlisted addresses really get mail.",
    to: MEMBER,
    subject: "Welcome to SDC, Amara",
    title: "Welcome to SDC",
    body: [
      "Hi Amara, thank you for joining us. Your membership helps us research and speak up on poverty, housing and inclusion across Waterloo Region.",
      "Our next members’ meeting is on 10 December at the Kitchener Public Library. We’d love to see you there.",
    ],
    footer: "member",
  },

  // ---------- Built, not sending ----------
  {
    id: "one-off",
    audience: "members",
    status: "built",
    name: "One-off emails",
    when: "an admin writes an email on the Emails page and sends it to a group",
    note: "The compose screen and Outbox exist, but nothing sends one-off emails yet. They need the same sender as automatic emails.",
    to: MEMBER,
    subject: "Our 2027 budget submission",
    title: "Our 2027 budget submission",
    body: [
      "Hi Amara, the Region votes on its 2027 budget on 3 December. We’ve written a submission on affordable housing and would love your name on it.",
    ],
    action: "Read the submission",
    footer: "member",
  },

  // ---------- Notifications digest (replaces the 13 alert emails) ----------
  {
    id: "digest",
    audience: "admins",
    status: "recommended",
    name: "Notifications digest",
    when: "at 10:30 each morning, if any notification you turned on in Settings came in since the last one",
    note: "To do lists everything still open, however old. New notifications lists what’s new since the last digest. Every line comes from the facts a notification already stores, the same ones the panel words from. Email Amara also looks up Amara’s address. Everything here is written today except cancellations, which wait on cancelling by link.",
    to: ADMIN,
    subject: "3 things to do · 4 people joined",
    title: "",
    body: [],
    footer: "digest",
    digest: {
      date: "Thursday 26 November",
      since: "Wednesday 25 November at 10:30",
      todo: [
        {
          title: "3 emails are waiting for review",
          detail: "The first is due within 2 days.",
          action: "Review emails",
        },
        {
          title: "Amara Okafor’s membership payments stopped",
          detail: "PayPal stopped them after 2 declined cards.",
          action: "Email Amara",
        },
        {
          title: "A $50 payment isn’t linked to anyone",
          detail: "It came in on 25 November.",
          action: "Match payment",
        },
      ],
      fyi: [
        "4 people joined: Jordan Lee, Priya Nair, Sam Patel and Chen Wei",
        "5 payments came in, $175 in total",
        "Leah Thompson cancelled. Reason: “Moving to Ottawa”",
        "Mark Ellis unsubscribed from emails",
      ],
    },
  },
  {
    id: "digest-fyi",
    audience: "admins",
    status: "recommended",
    name: "Notifications digest, nothing to do",
    when: "at 10:30, when nothing that came in needs anyone to act",
    note: "No To do section. The subject says what happened, so it can be read from the inbox without opening.",
    to: "Jesse Huang <jesse@uwblueprint.org>",
    subject: "2 payments came in, $75 in total",
    title: "",
    body: [],
    footer: "digest",
    digest: {
      date: "Tuesday 1 December",
      since: "Monday 30 November at 10:30",
      todo: [],
      fyi: ["2 payments came in, $75 in total"],
    },
  },
  {
    id: "digest-busy",
    audience: "admins",
    status: "recommended",
    name: "Notifications digest, busy day",
    when: "at 10:30 the morning after an open house",
    note: "One line per kind: up to 4 names, then two names and a count. Outbox notifications only store a count, so they say how many, not which.",
    to: ADMIN,
    subject: "2 things to do · 18 people joined",
    title: "",
    body: [],
    footer: "digest",
    digest: {
      date: "Monday 30 November",
      since: "Sunday 29 November at 10:30",
      todo: [
        {
          title: "1 email missed its send day",
          detail: "Once approved, it goes out at 10:30 the next morning.",
          action: "Review email",
        },
        {
          title: "2 emails couldn’t send",
          detail: "Each failed 3 times, so they won’t be tried again.",
          action: "See emails",
        },
      ],
      fyi: [
        "18 people joined: Aisha Mohamed, Ben Carter and 16 more",
        "18 payments came in, $510 in total",
        "Daniel Roy moved to the Individual tier",
      ],
    },
  },

  // ---------- Recommended ----------
  {
    id: "admin-invite",
    audience: "admins",
    status: "recommended",
    name: "You’re now a Potluck admin",
    when: "an admin adds someone on the Admins page",
    note: "Today a new admin gets the plain sign-in email with no word on who added them or why. A separate invite says who, and makes it look less like phishing.",
    to: "Jesse Huang <jesse@uwblueprint.org>",
    subject: "Suhanya added you to Potluck",
    title: "You’re now a Potluck admin",
    body: [
      "Suhanya Ketheeswaran added you to Potluck, where SDC manages members, emails and payments.",
      "Sign in with this email address. We’ll send you a link each time, so there’s no password to remember.",
    ],
    action: "Sign in to Potluck",
    footer: "sign-in",
  },
  {
    id: "cancel-confirmed",
    audience: "members",
    status: "recommended",
    name: "Your membership is cancelled",
    when: "a member cancels from the link in an email",
    note: "They acted from a link with no account to check, so they need proof it worked. Cancelling ends the membership straight away. No guilt, and a way back.",
    to: MEMBER,
    subject: "Your SDC membership is cancelled",
    title: "Your membership is cancelled",
    body: [
      "Hi Amara, we’ve cancelled your membership. You won’t be charged again.",
      "You’ll keep getting SDC emails unless you unsubscribe.",
    ],
    action: "Rejoin SDC",
    footer: "member",
  },
  {
    id: "tier-changed",
    audience: "members",
    status: "recommended",
    name: "Your membership changed",
    when: "an admin changes someone’s tier, or later the member does from the cancel page",
    note: "Proof of a change to what they pay, with the new amount and when it starts.",
    to: MEMBER,
    subject: "Your SDC membership changed",
    title: "Your membership changed",
    body: [
      "Hi Amara, you’re now on the Individual tier. The new amount starts at your next payment.",
    ],
    facts: [
      ["Tier", "Individual"],
      ["Amount", "$25 a year"],
      ["Next payment", "12 November 2027"],
    ],
    footer: "member",
  },

  // ---------- Don't send ----------
  {
    id: "payment-failed",
    audience: "members",
    status: "skip",
    name: "Your payment didn’t go through",
    when: "PayPal stops payments after the second declined card",
    note: "Members don’t get this (decided 29 Nov). PayPal emails the member about declined cards and a stopped subscription.",
    to: MEMBER,
    subject: "Your SDC membership payment didn’t go through",
    title: "Your payment didn’t go through",
    body: [
      "Hi Amara, we couldn’t charge your card for your Individual membership, so PayPal has stopped your payments.",
      "You’re still a member until 12 January. To stay on, rejoin with a working card.",
    ],
    action: "Rejoin SDC",
    footer: "member",
  },
  {
    id: "renewal-reminder",
    audience: "members",
    status: "skip",
    name: "Your membership renews soon",
    when: "a month before a yearly membership renews",
    note: "Members don’t get this (decided 29 Nov). PayPal handles the subscription and its notices.",
    to: MEMBER,
    subject: "Your SDC membership renews on 12 November",
    title: "Your membership renews on 12 November",
    body: [
      "Hi Amara, your Individual membership renews automatically in a month. We’ll charge $25 through PayPal.",
      "Nothing to do if you’d like to stay. To change tier or cancel, use the links below.",
    ],
    footer: "member",
  },
  {
    id: "membership-confirmed",
    audience: "members",
    status: "skip",
    name: "You’re a member",
    when: "someone pays through a signup link",
    note: "Members don’t get this (decided 29 Nov). PayPal’s receipt confirms the payment, and SDC’s own welcome is an automatic email.",
    to: MEMBER,
    subject: "You’re an SDC member",
    title: "You’re an SDC member",
    body: [
      "Thank you, Amara. Here are your membership details. Keep this email: the links below are how you change or cancel.",
    ],
    facts: [
      ["Tier", "Individual"],
      ["Amount", "$25 a year"],
      ["Next payment", "12 November 2027"],
      ["Paid with", "PayPal"],
    ],
    footer: "member",
  },
  {
    id: "digest-empty",
    audience: "admins",
    status: "skip",
    name: "Notifications digest with nothing new",
    when: "a morning with no new notifications of the kinds this admin turned on",
    note: "No email at all.",
    to: ADMIN,
    subject: "No new notifications",
    title: "",
    body: [],
    footer: "digest",
    digest: {
      date: "Sunday 29 November",
      since: "Saturday 28 November at 10:30",
      todo: [],
      fyi: [],
    },
  },
  {
    id: "payment-receipt",
    audience: "members",
    status: "skip",
    name: "Payment receipt",
    when: "each payment",
    note: "PayPal already sends a receipt for every charge. A second one from SDC doubles the email for nothing. Revisit only if SDC starts issuing tax receipts.",
    to: MEMBER,
    subject: "Receipt for your SDC membership",
    title: "Receipt",
    body: ["Thanks for your $25 payment on 12 November 2026."],
    footer: "member",
  },
  {
    id: "unsubscribe-confirmed",
    audience: "members",
    status: "skip",
    name: "You’ve unsubscribed",
    when: "someone unsubscribes",
    note: "Emailing someone who just asked for no emails reads badly. The unsubscribe page already confirms it on screen.",
    to: MEMBER,
    subject: "You’ve unsubscribed from SDC emails",
    title: "You’ve unsubscribed",
    body: ["You won’t get SDC emails any more."],
    footer: "member",
  },
  {
    id: "refund-receipt",
    audience: "members",
    status: "skip",
    name: "Refund confirmation",
    when: "a payment is refunded",
    note: "SDC doesn’t refund (decided 23 Nov).",
    to: MEMBER,
    subject: "Your refund from SDC",
    title: "Your refund",
    body: ["We’ve refunded $25 to your PayPal account."],
    footer: "member",
  },
];

export function findEmail(id: string | undefined) {
  return EMAILS.findIndex((e) => e.id === id);
}
