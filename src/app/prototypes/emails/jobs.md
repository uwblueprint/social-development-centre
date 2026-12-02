# Emails: who reads them and what for

Every email the platform sends or should send, starting from the person reading it. What to build, with the final copy, is in `docs/backend/system-emails.md`. Facts about the code are from `preview/all-merged-2026-11-26` (26 Nov 2026).

## The people

**Admins.** SDC staff (Suhanya runs membership and communications, Sarah helps) plus the Blueprint developers while they build. A handful of people, none of whom watch the portal all day. Their work arrives by email, alongside everything else in a busy inbox, often read on a phone between other things. They sign in with a link, never a password.

**Members.** People across Waterloo Region who pay SDC $15 to $60 a year to back its research and advocacy on poverty, housing and inclusion. A wide range of ages and comfort with technology; some share a family address. They pay through PayPal and never sign in: no account, no members' area. Everything they can do, they do from a link in an email (unsubscribe, change or cancel, join, refer). Email is the only channel SDC has with them, so every email SDC sends either builds or spends their trust.

## What shapes every email

- **PayPal already emails members.** It sends a receipt for every charge, a notice for each declined card and a notice when a subscription is cancelled. SDC's emails cover what PayPal can't say: what the membership is, what changes for them, and the SDC links to manage it.
- **No account to fall back on.** A member who loses an email loses the links in it. Anything they might need later (cancel, change tier) has to be in every email they're likely to keep.
- **Mail goes out once a day.** The automatic run is at 10:30 Toronto time. Admin notifications about the Outbox are refreshed by the same run.
- **The sender is a Gmail account** (`sdcentre@uwblueprint.org`, the same one Supabase uses for sign-in links). Replies go to Suhanya.
- **Unsubscribed isn't the same as uninformed.** Emails about the membership someone holds and pays for (confirmation, renewal, a payment problem, a cancellation) are about their money, not marketing, so they should still arrive after an unsubscribe. Which emails count is still an open question in `docs/backend/payments.md`.

## Admin emails

### Sign-in link

**When** I've asked to sign in to the portal, **I want** to get in with one click, **so I can** get on with what I came to do.

- **Context:** seconds after asking, usually on the same computer, with the sign-in page still open. Sometimes the link opens in a different browser or on a phone.
- **They need:** one obvious button; a link they can copy when the button doesn't work; how long it lasts.
- **Leave out:** a code. There's nowhere in the portal to type one.
- **Today:** the Supabase template `supabase/templates/sign-in.html`. It still shows a code and says to "enter this code on the sign-in page". The link works once and expires in 1 hour.
- **Risk to check:** link scanners in work inboxes (Microsoft Safe Links, for example) can open a one-time link before the person does and use it up. Worth testing with SDC's own inbox.

### Invite to the portal

**When** a colleague adds me as an admin, **I want** to know who added me and what this is, **so I** trust it and know how to get in now and later.

- **Context:** first contact, out of the blue, and it may sit unread for days. It looks like the kind of email people are trained to treat as phishing.
- **They need:** who added them, by name; what the portal is for, in a line; that they'll get a fresh link each time they sign in; the address to go to.
- **Leave out:** a one-time link they might open too late. A link that expires in an hour is the wrong thing to put in an email that may be read tomorrow.
- **Today:** adding an admin sends the plain sign-in email: no name, no context, and a link that's dead after an hour.

### Notifications digest

**When** my working day starts, **I want** to see what came in since yesterday for the kinds of thing I said I care about, with enough detail to act or move on without opening the portal, **so I** don't have to keep checking the bell.

- **Who gets it:** each admin gets only the kinds of notification they turned on in Settings. Jesse, who handles finance, might get payments and nothing else.
- **When:** 10:30, after the daily run, so the Outbox notifications are fresh. Nothing new, no email.
- **Context:** read in the inbox among other mail, often on a phone. Most mornings it's a glance; some mornings one item needs action.
- **The one question:** do I have to do anything? Everything else is a glance.
- **They need:**
  - A subject that answers it: "3 to do, and 4 people joined", or just what happened when there's nothing to do.
  - **To do** first. Each one is a line saying what, a line with the one fact that matters for acting, and a button that does it (Review email, Email Amara, Match payment).
  - **No action needed** after it, one line per kind ("4 people joined: Jordan Lee, Priya Nair, Sam Patel and Chen Wei"; "$175 came in from 5 payments").
- **To do:** waiting for review, past due, couldn't send, payments stopped, payment not linked to anyone, chargeback.
- **No action needed:** card declined (PayPal tries again), payment received, joins, referral joins, cancellations, tier changes and pauses, unsubscribes.
- **Leave out:** tables of facts, a link per line, greetings, "today", explanations of why they're getting it, any kind they didn't turn on.
- **Built on main (28 Nov):** the daily run sends each admin one email for the alerts they're on in Settings (`renderDigest` in `src/features/notifications/digest.ts`, `admin_alert_digests()` in `20261128000200_admin_alerts.sql`). It lists what's new since their last one, leaves out anything marked done, and sends nothing when there's nothing new. It differs from this design: subject "N new updates in the SDC admin portal", a greeting and intro, panel titles as links grouped by page, no To do split, and a footer explaining which alerts they're on. Still-open to-dos aren't repeated.
- **What goes in:** To do lists every to-do notification still open, however old, because an Outbox row stays open without changing until the count grows or drops to 0. No action needed lists what's new since this admin's last digest. Anything marked done (by any admin, or closed by the run) is left out of both.
- **Dates are absolute** ("Notifications for Thursday 26 November", "new since Wednesday 25 November, 10:30"), because it may be read days later.
- **Open questions:**
  - "2 emails couldn't send" has no fix in the product: the Outbox offers nothing to press for our own failures, and admins can't edit an address. Either it moves to No action needed, or the Outbox gets a way to resend.
  - Payments stopped: what should the admin ask the member to do? Updating the card in PayPal may not restart a suspended subscription.

#### What the platform knows about emails that couldn't send

The digest can only say what the backend knows. Today:

- Each daily run tries every waiting email once. After the third failure (so the third day) the email is marked not sent (`record_send_result`, `20261111000000_automatic_emails.sql`). `docs/backend/emails-engine.md` describes retrying with backoff for 24 hours; the code doesn't do that.
- After the third failure nothing retries it. Fixing the person's address doesn't send it again.
- The Outbox design offers Resend for a bounce, and says "the system retries" for our own failures, which isn't true after the third try.
- Bounces aren't detected. `record_email_event` is built for a provider's bounce webhook, but nothing calls it: there's no email webhook route, and Gmail SMTP doesn't send one. Bounces come back as emails to the `sdcentre@` inbox. The platform only sees a send fail when Gmail refuses it outright.

So "we tried 3 times, fix the address and we'll try again" isn't true, and the platform can't tell a full mailbox from a wrong address.

#### Where each line comes from

The digest reads the same `admin_notifications` rows as the panel. Each row stores facts, not sentences (`NotificationData` in `src/features/notifications/types.ts`), and `describe()` in `copy.ts` words them. The digest can reuse both.

| Line                                                                                    | Facts it uses                                                                 | Written today?                                 |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------- |
| 3 emails are waiting for review. The first is due within 2 days.                        | `outboxWaiting.count`. The row is only written when one is due within 2 days. | Yes, by the daily run                          |
| 1 email missed its send day. Once approved, it goes out at 10:30 the next morning.      | `outboxPastDue.count`                                                         | Yes, by the daily run                          |
| 2 emails couldn't send. Each failed 3 times, so they won't be tried again.              | `outboxFailed.count`; 3 tries is `record_send_result`                         | Yes, by the daily run                          |
| Amara Okafor's membership payments stopped. PayPal stopped them after 2 declined cards. | `paymentsStopped.person`; 2 declines is `FAILED_ATTEMPTS_BEFORE_SUSPEND`      | No, waits on the payments webhook              |
| A $50 payment isn't linked to anyone. Paid on 25 November.                              | `paymentUnmatched.amount`, `occurredAt`                                       | No, waits on the payments webhook              |
| 4 people joined: Jordan Lee, Priya Nair…                                                | `memberJoins.person` per row, rolled up                                       | Yes                                            |
| 5 payments came in, $175 in total                                                       | `paymentReceived.amount` per row, summed                                      | No, waits on the payments webhook              |
| Leah Thompson cancelled their membership. Reason: "Moving to Ottawa"                    | `cancels.person`, `reason`                                                    | No, waits on cancelling keeping the membership |
| Daniel Roy moved to the Individual tier                                                 | `pausesOrTierChanges.tier`                                                    | No, no tier-change event yet                   |
| Mark Ellis unsubscribed from emails                                                     | `unsubscribes.person`                                                         | Yes                                            |

The Outbox rows only store a count, so the digest can say how many emails but not which ones. Naming them would need the email names added to the row's facts.

Buttons: Email Amara needs the person's address (`people.email`, from `person.id`). Every other button is the `href` that `describe()` already gives the panel.

#### How the digest would be built

`docs/backend/notifications.md` already plans it as a step at the end of the daily run:

1. Store who gets which kind: `alert_recipients(type, person_id)`. Settings shows the choices but nothing saves them yet.
2. After `refresh_outbox_notifications()` in `/api/automatic-emails/run`, for each admin: read the rows of their kinds written since their last digest and not marked done.
3. Split them into To do and No action needed by type, roll up joins and payments, and word them with `describe()`.
4. Send nothing if there are none; otherwise send through the same `createSender()` as automatic emails.
5. Log the send per admin, so nothing goes twice and the next digest knows its "since".

#### Linking to the panel

There's no URL that opens the notifications panel. It opens from the bell, or from inside the portal through an event (`openNotifications()`). A link like `/admin?notifications=open` would need a small change in the admin shell. Each notification's own link goes straight to its page, so the digest may not need a panel link at all.

## Member emails

**Decided 29 Nov:** the platform sends members only two emails of its own, the cancellation confirmation and the tier-change confirmation. PayPal emails them about payments, so "You're a member", the renewal reminder and "Your payments stopped" below are not sent. They stay here for the record.

### Automatic and one-off emails SDC writes

SDC writes these itself. The platform's job is the footer, which is the member's control panel because they have no account.

**When** I get an email from SDC, **I want** to be able to stop emails, change or cancel my membership, or pass it on to a friend, **so I** stay in control without having to contact anyone.

- **Today:** automatic emails send (join, referral, tag added). One-off emails can be written and scheduled in the Outbox but nothing sends them yet.

### You're a member

**When** I've just paid on PayPal, **I want** proof that SDC has my membership and what I signed up for, **so I** can stop wondering whether it worked and know where to find the links to change it.

- **Context:** arrives around the same time as PayPal's receipt. Might be read straight away or found months later when they want to cancel.
- **They need:** tier, amount, how often, next payment date; the change and cancel links; who to reply to.
- **Leave out:** a second receipt; the welcome itself, which SDC writes as an automatic join email.
- **Open question:** `docs/backend/payments.md` still describes paying from a members' area. That predates the decision that members don't sign in, so the signup-link flow is the real path.

### Your membership renews soon

**When** a yearly charge is a month away, **I want** to know before it happens, **so I'm** not surprised and can change or cancel in time.

- **Why it matters to SDC:** a surprise charge is how chargebacks start, and a chargeback costs SDC a fee.
- **They need:** date, amount, tier; nothing to do if they're staying; change and cancel links.
- **Today:** in scope in `docs/backend/payments.md`, not built.

### Your payments stopped

**When** my card has been declined twice and PayPal has stopped my subscription, **I want** to know my membership is at risk and how to keep it, **so I** don't lose it by accident.

- **Context:** PayPal has already emailed about each declined card. SDC only needs to speak when payments stop.
- **They need:** what happened in a sentence; until when they're still a member; one way to fix it.
- **Today:** two failures suspend the subscription (`FAILED_ATTEMPTS_BEFORE_SUSPEND = 2`).
- **Open question:** what is the fix? Updating the card in PayPal may not restart a suspended subscription; rejoining from a signup link starts a new one.

### Your membership is cancelled

**When** I've cancelled from a link, **I want** proof that it worked and what happens next, **so I** trust I won't be charged again.

- **They need:** that it's cancelled; no more charges; whether they're a member until a date or from now; that emails continue unless they unsubscribe; how to come back.
- **Leave out:** guilt.
- **Open question:** `docs/backend/payments.md` says cancelling ends the membership. Now, or at the end of what they've paid for?

### Your membership changed

**When** I've changed tier (or paused, if that exists) from a link, **I want** proof of the new amount and when it starts, **so I** know what I'll be charged.

- **Open question:** can members change tier or pause from a link? Admin notifications exist for both; the member flow doesn't.

## Emails not to send

| Email                    | Why not                                                                                                         |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Sign-in link to members  | Members don't sign in. The member `/login` page and member portal code are left over from before and should go. |
| Payment receipt          | PayPal sends one for every charge.                                                                              |
| Unsubscribe confirmation | Emailing someone who just asked for no emails reads badly; the unsubscribe page confirms it.                    |
| Refund confirmation      | SDC doesn't refund.                                                                                             |
| An empty digest          | Nothing new means no email.                                                                                     |
