# Potluck and membership emails

The emails the platform sends on its own, as opposed to the automatic and one-off emails SDC writes. Admins get three, from Potluck. Members get two, from SDC. The designs are on `/prototypes/emails` (`pnpm dev`), and the thinking behind each is in `src/app/prototypes/emails/jobs.md`. Checked against `gaurav/admin-launch` on 1 Dec 2026.

| Email                                                           | To                  | Status                                            | Work left                         |
| --------------------------------------------------------------- | ------------------- | ------------------------------------------------- | --------------------------------- |
| [Sign-in link](#1-sign-in-link)                                 | Admins              | Template updated in this repo                     | Paste it into Supabase            |
| [You're now a Potluck admin](#2-youre-now-a-potluck-admin)      | A new admin         | Built                                             | None                              |
| [Notifications digest](#3-notifications-digest)                 | Admins on any alert | Built in this layout                              | Apply `20261202001300_alert_digest_todo.sql` |
| [Your membership is cancelled](#4-your-membership-is-cancelled) | A member            | Not built                                         | S                                 |
| [Your membership changed](#5-your-membership-changed)           | A member            | Not built                                         | S, once tier changes exist        |

Members get nothing else from the platform (decided 29 Nov 2026). PayPal already emails them receipts, declined cards and subscription changes, so there's no "you're a member", renewal reminder or "payment failed" email. Members don't sign in, so they never get a sign-in link: turn off `/login` (docs/launch/backend-needed.md, section 13, item 4).

## Rules for all of them

- **Sender.** Send through `createSender()` (`src/features/automatic-emails/sender.ts`), the same Gmail SMTP account as the daily run. Admin emails go from **Potluck**; member emails from **Social Development Centre**. `FROM_NAME` is fixed today, so it needs to become an argument. Outside production only `EMAIL_TEST_ALLOWLIST` addresses really get mail.
- **Send straight away**, from the action or webhook that caused it, except the digest, which goes with the 10:30 run. A failed send is logged and never fails the action: the cancel or tier change has already happened.
- **Layout.** HTML and plain text. Inline styles only. Two text styles: a heading (19px, weight 500, `#064d45`) and body text (16px, `#1d1816`, line height 1.5). Buttons are a link inside a one-cell table, because email clients don't support styled buttons. No SDC logo on admin emails; member emails keep it.
- **Dates are absolute** ("Thursday 26 November"), because an email can be read days later. Times are Toronto time.
- **Member confirmations are about their money,** so they go even to people who unsubscribed (like `send_to_unsubscribed`). Never to a bounced address.
- **Record member confirmations** in the person's email history, so an admin can see what they were sent.

## 1. Sign-in link

Updated in `supabase/templates/sign-in.html`: no logo, no code (there's nowhere to type one), no "Didn't ask for this?" line.

| Part             | Copy                                                                          |
| ---------------- | ----------------------------------------------------------------------------- |
| Subject          | Sign in to Potluck                                                            |
| Heading          | Sign in to Potluck                                                            |
| Body             | Click the button below to sign in. The link works once and expires in 1 hour. |
| Button           | Sign in to Potluck                                                            |
| Under the button | Or copy this link into your browser: {the same link, as text}                 |

**To do:** paste the template into Supabase (**Authentication → Emails → Templates**, both **Magic link** and **Confirm signup**) and set the subject to "Sign in to Potluck" ([../auth.md](../auth.md), setup step 3). The **Open Gmail** button on the sign-in page already searches for the new subject (`src/features/auth/emailHints.ts`), so until the template is pasted, that search finds nothing.

The link scanner problem (docs/launch/backend-needed.md, section 13, item 1) still applies.

## 2. You're now a Potluck admin

Today `addAdmin` (`src/features/admins/actions.ts`, through `sendAdminInvite` in `src/features/auth/links.ts`) and **Resend invite** (`resendSignInLink` in `src/features/people/actions.ts`) send the plain sign-in email: no name, no context, and a link that's dead after an hour. An invite can sit unread for days, so it shouldn't depend on a one-time link.

**Send** from `sendAdminInvite` instead of the sign-in link, and from Resend invite.

| Part    | Copy                                                                                                  |
| ------- | ----------------------------------------------------------------------------------------------------- |
| From    | Potluck                                                                                               |
| Subject | {Adder's first name} added you to Potluck                                                             |
| Heading | You're now a Potluck admin                                                                            |
| Body    | {Adder's full name} added you to Potluck, where SDC manages members, emails and payments.             |
| Body    | Sign in with this email address. We'll send you a link each time, so there's no password to remember. |
| Button  | Sign in to Potluck → `{APP_ORIGIN}/login/admin`                                                       |

**Data:** the adder is `requireAdmin()`'s person; the new admin's address is the form's email.

**UI copy to change with it:** the success message "Invite sent to {email}." stays true.

## 3. Notifications digest

Built in #102: `sendAlertEmails()` at the end of the daily run, `admin_alert_digests()`, `renderDigest()` (`src/features/notifications/digest.ts`), logged per admin by `record_admin_alert_sent`. Nothing new, no email. The design changes the layout and what goes in, not the schedule.

### What goes in

| Kind                                             | Section           | Written today?                                             |
| ------------------------------------------------ | ----------------- | ---------------------------------------------------------- |
| `outboxWaiting`, `outboxPastDue`, `outboxFailed` | To do             | Yes, by the daily run                                      |
| `paymentsStopped`                                | To do             | Yes, trigger on `subscriptions`                            |
| `paymentUnmatched`                               | To do             | Yes, trigger on `payments`; closed when matched            |
| `paymentDeclined`, `paymentReceived`, `refunds`  | New notifications | Yes, triggers (only reversals in practice)                 |
| `memberJoins`, `referralJoins`                   | New notifications | Yes, trigger on `member_events`                            |
| `unsubscribes`                                   | New notifications | Yes, trigger on `subscription_events`                      |
| `cancels`                                        | New notifications | Yes, by `end_membership()`, except an admin's own cancels |
| `pausesOrTierChanges`                            | New notifications | No. There's no pause: rename it `tierChanges` (section 18) |

- **Sends** when at least one notification of the admin's kinds is new since their last digest. Same as today.
- **To do** lists every to-do notification of their kinds that's still open, new or not. An Outbox notification stays one row while emails keep waiting, so "new since" alone would drop it after one mention.
- **New notifications** lists only what's new since their last digest.
- Anything marked done, by an admin or by the run, is left out of both.

### The email

| Part                    | Copy                                                                                                                                          |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| From                    | Potluck                                                                                                                                       |
| Subject, both sections  | `{n} thing(s) to do · {first new notification}`: "3 things to do · 4 people joined"                                                           |
| Subject, To do only     | `{n} thing(s) to do`                                                                                                                          |
| Subject, new only       | The first line; with exactly two, both joined by `·`; with more, ` and {n} more updates`: "2 payments came in, $75 in total"                  |
| To do heading           | `To do for {Weekday d Month}`: "To do for Thursday 26 November"                                                                               |
| New heading             | `New notifications since {Weekday d Month} at {h:mm}`, from the admin's last digest: "New notifications since Wednesday 25 November at 10:30" |
| Footer, small grey text | Change which notifications you get → `/admin/settings#alerts`                                                                                 |

No greeting, no intro, no sentence about which alerts they're on. To do is a list of rows: two lines of body text on the left, a button on the right, 1px lines between rows. New notifications is a bulleted list with no buttons.

### To do rows

| Kind               | Line 1                               | Line 2                                                | Button → link                                  |
| ------------------ | ------------------------------------ | ----------------------------------------------------- | ---------------------------------------------- |
| `outboxWaiting`, 1 | 1 email is waiting for review        | It's due within 2 days.                               | Review email → `/admin/outbox`                 |
| `outboxWaiting`, n | {n} emails are waiting for review    | The first is due within 2 days.                       | Review emails → `/admin/outbox`                |
| `outboxPastDue`, 1 | 1 email missed its send day          | Once approved, it goes out at 10:30 the next morning. | Review email → `/admin/outbox`                 |
| `outboxPastDue`, n | {n} emails missed their send day     | Once approved, they go out at 10:30 the next morning. | Review emails → `/admin/outbox`                |
| `outboxFailed`, 1  | 1 email couldn't send                | It failed 3 times, so it won't be tried again.        | See email → `/admin/outbox?tab=couldnt-send`   |
| `outboxFailed`, n  | {n} emails couldn't send             | Each failed 3 times, so they won't be tried again.    | See emails → `/admin/outbox?tab=couldnt-send`  |
| `paymentsStopped`  | {Name}'s membership payments stopped | PayPal stopped them after 2 declined cards.           | Email {first name} → `mailto:` their address   |
| `paymentUnmatched` | A {$} payment isn't linked to anyone | It came in on {d Month}.                              | Match payment → `/admin/payments?payment={id}` |

Why each line is true:

- "Due within 2 days": `outboxWaiting` is only written when an email is due today or in the next 2 days.
- "At 10:30 the next morning": the digest goes out after that day's run.
- "Failed 3 times": `record_send_result` marks a send not sent on its third failure, one try per run.
- "After 2 declined cards": `FAILED_ATTEMPTS_BEFORE_SUSPEND = 2`.
- "Came in on": the notification's `occurred_at`, written when the payment is saved.

### New notifications: one bullet per kind

Up to 4 names are listed; past that, two names and a count. In this order:

| Kind                            | 1                                                                                        | 2 to 4                                                                     | 5 or more                                                                          |
| ------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `memberJoins` + `referralJoins` | Jordan Lee joined / Jordan Lee joined from Amara Okafor's referral                       | 3 people joined: Jordan Lee, Priya Nair and Sam Patel                      | 18 people joined: Aisha Mohamed, Ben Carter and 16 more                            |
| `paymentReceived`               | Olivia Grant paid $25                                                                    | 2 payments came in, $75 in total                                           | 18 payments came in, $510 in total                                                 |
| `paymentDeclined`               | Amara Okafor's card was declined. PayPal will try again.                                 | 2 cards were declined: Amara Okafor and Mark Ellis. PayPal will try again. | 6 cards were declined: Amara Okafor, Mark Ellis and 4 more. PayPal will try again. |
| `refunds` (reversal)            | Amara Okafor's $25 payment was reversed through PayPal or their bank                     | 2 payments were reversed: Amara Okafor and Mark Ellis                      | 5 payments were reversed: Amara Okafor, Mark Ellis and 3 more                      |
| `unsubscribes`                  | Mark Ellis unsubscribed from emails                                                      | 2 people unsubscribed from emails: Mark Ellis and Leah Thompson            | 7 people unsubscribed from emails: Mark Ellis, Leah Thompson and 5 more            |
| `cancels`                       | Leah Thompson cancelled. Reason: "Moving to Ottawa" (no reason: Leah Thompson cancelled) | 2 people cancelled: Leah Thompson and Mark Ellis                           | 5 people cancelled: Leah Thompson, Mark Ellis and 3 more                           |
| `tierChanges`                   | Daniel Roy moved to the Individual tier                                                  | 2 people changed tier: Daniel Roy and Grace Kim                            | 5 people changed tier: Daniel Roy, Grace Kim and 3 more                            |

### Changes, in order of size

1. **`renderDigest`**: the layout and copy above, in HTML and plain text.
2. **Which kinds are To do**: a constant next to `ALERTS` in `src/features/notifications/alerts.ts`.
3. **`admin_alert_digests()`**: also return the To do kinds that are still open (`done_at is null`), however old, alongside the kinds newer than `sent_through`. Still return a row for an admin only when something is newer than `sent_through`.
4. **Email {first name}**: notifications store a person's id and name, not their address. Join `people` in the digest query for it; without it, use Open payments → `/admin/payments?person={id}`.
5. **One bullet for joins**: merge `memberJoins` and `referralJoins` when an admin is on both.
6. **Sender name**: Potluck.

No table changes.

## 4. Your membership is cancelled

Cancelling takes effect at once, from a link with no account to check, so the member needs proof it worked.

**Built** (`src/features/cancel-membership/email.ts`, `20261201000150_cancellation_email.sql`). Every cancellation is one `membership_cancellations` row, written once by `end_membership()` however the cancel came in, so the sender works from those rows: one email per row.

- **Sent right away** after a cancel from the cancel page (`cancelByToken`), an admin's cancel from People (`cancelMemberships`) and any PayPal webhook, once the response has gone. The daily run (`/api/automatic-emails/run`) sends any that failed, in the time it has left.
- **Claimed, then marked sent.** `claim_cancellation_emails(p_limit)` (service role) keeps other runs off a row for 15 minutes; `mark_cancellation_email_sent(id)` records it. One that failed, or whose run died, is claimed again after that. If a run dies after the email left, it can go twice.
- **Not sent** to an address that bounces, to someone who is a member again by the time it would go (re-added, or rejoined), or when it was tried and still hasn't gone after three days. Someone who had unsubscribed isn't told "You'll keep getting SDC emails". Cancellations from before this existed get none.
- **Sent to people who unsubscribed too**: it's about their money.
- **One cancellation email** (decided 2 Dec 2026). When a published "a member cancels" automatic email will reach the person on its own (it doesn't wait for approval, they match its conditions, and it can email them), this one isn't sent, even if that email goes days later (`20261202001100_cancellation_email_once.sql`). If that email is unpublished or trashed, or stops being able to reach them, within three days of the cancel, this one goes after all at the next run (the check allows four days, so a change late on the third day still counts); after that they get neither. Publishing it again after this one went can send both.
- **Footer:** the Settings footer as admins wrote it, without the default "you're an SDC member" sentence and without the refer and cancel links, which are for current members (`nonMemberFooter`).
- **An expired membership gets none**: nobody cancelled, and "You won't be charged again" isn't what happened ([member-directory.md](./member-directory.md#expiry)).
- **Delete from People sends nothing**: deleting removes the cancellation with the person's membership. (If the email is already on its way when a paying member is deleted, it still goes; what it says is true.)
- A call sends five at a time until none are left or about 40 seconds have passed (roughly 20 to 35 emails). After a big bulk cancel the rest go with the next cancel, PayPal event or daily run, which can take days; they are never dropped for waiting.

| Part    | Copy                                                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| From    | Social Development Centre                                                                                                                                     |
| Subject | Your SDC membership is cancelled                                                                                                                              |
| Heading | Your membership is cancelled                                                                                                                                  |
| Body    | Hi {first name}, we've cancelled your membership. You won't be charged again. (No first name: "We've cancelled your membership. You won't be charged again.") |
| Body    | You'll keep getting SDC emails unless you unsubscribe.                                                                                                        |
| Link    | Rejoin SDC → the join page (a text link: SDC's emails have no buttons)                                                                                                        |
| Footer  | The Settings footer with Unsubscribe; no refer or cancel link, since they're no longer a member                                                                               |

## 5. Your membership changed

**Send** wherever a member's tier changes. Nothing changes a tier today; the planned writers are an admin's tier change (`set_member_tier`) and, later, "Switch to a lower tier" on the cancel page (`change_tier_by_token`). Neither exists yet.

| Part    | Copy                                                                                        |
| ------- | ------------------------------------------------------------------------------------------- |
| From    | Social Development Centre                                                                   |
| Subject | Your SDC membership changed                                                                 |
| Heading | Your membership changed                                                                     |
| Body    | Hi {first name}, you're now on the {tier} tier. The new amount starts at your next payment. |
| Facts   | Tier: {tier} · Amount: {$} a year · Next payment: {d Month yyyy}                            |
| Footer  | The member footer                                                                           |

- **Next payment** is the subscription's `next_billing_at`. Leave the row out when there's no subscription (someone who paid another way).
- "The new amount starts at your next payment" is only true if the PayPal plan is revised too (docs/launch/backend-needed.md, section 17, item 1). Don't send this email for a tier change that doesn't reach PayPal.

## Open questions

- **Couldn't send** has no fix in the product: the Outbox offers nothing to press for our own failures, and admins can't edit an address. Does it stay under To do?
- **Payments stopped**: what should the admin ask the member to do? Updating the card in PayPal may not restart a suspended subscription.
- **Reversals**: SDC can respond to a dispute in PayPal. Should a reversal be To do?
