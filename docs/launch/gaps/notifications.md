# Notifications: launch gaps

## What happens to a bounced email (backend truth, 27 Nov)

- **Nothing marks an address bounced today.** `people.bounced_at` is only set by `record_email_event(email, 'hard_bounce')` (migration `20261021021813_member_directory`), and nothing calls it: there's no email provider webhook. The daily run sends through Gmail SMTP (`src/features/automatic-emails/sender.ts`), which reports bounces as reply emails to the mailbox, not to the app. So no send is ever `bounced` in production.
- **If an address were marked bounced:** one hard bounce stops every email to that address. On each send day `prepare_due_sends` records the person's sends as `not_sent` / `bounced` without trying them (`email_candidate_state.emailable` is false, even for emails set to send to unsubscribed people). Nothing is retried or resent. Changing the person's email address clears the bounce (`clear_bounce_on_email_change`); only their later emails go, never the ones already recorded as bounced.
- **A send that errors (any SMTP error, a rejected recipient included) is a failure, not a bounce.** It stays `sending` and is tried again at the next daily run (once a day, 10:30 AM). The third failure is final: `record_send_result` marks it `not_sent` / `failed` and it's never tried again.
- **The Couldn't send tab** (`outbox_not_sent`) lists both `failed` and `bounced`. The only action the backend has is `remove_send` (Delete), which takes it off the tab. There's no resend.
- **Notifications:** `outboxFailed` counts only `failed` sends whose third try was today. There's no notification for a bounce.

What the UI says now:
- `outboxFailed`: "N emails couldn't send", body "We tried each one 3 times and won't try again." (`copy.ts`), linking to `/admin/outbox?tab=couldnt-send`.
- Outbox, our failure: row "Our error · failed 3 times"; the email view says it failed 3 times, we've stopped trying, and offers Send it from Gmail. It no longer says "We'll try again tomorrow".
- Outbox, bounce: row "Address bounced · emails to it have stopped"; the email view says all emails to the address have stopped, this one won't be sent again, and their next emails go once the address is updated. Resend is off everywhere, the demo included (`canResend: false` in `_outboxData.tsx` and `_longText.ts`), so a bounce offers Delete only.
- The notifications demo and lab data have no bounce notification, matching the backend.

If product wants bounces caught: an email provider with a bounce webhook (or a Gmail mailbox reader) that calls `record_email_event(p_email, 'hard_bounce', p_detail)`, and, if admins should hear about it, a `notifyAdmins('outboxBounced', …)` type with a check-constraint change. Resend would need `resend_send` (spec in `outbox.md`) and is only useful after the address changes.

Bell and panel: `src/features/notifications/`. With `NEXT_PUBLIC_DEMO_DATA=1` the shell uses the demo lab source; otherwise `serverNotifications` (`actions.ts`).

## Wired
RPCs: `admin_notifications_new_count`, `open_admin_notifications`, `admin_notifications_page`, `set_admin_notification_done` (migration `20261128000000_admin_notifications`, main's from #102). Any failure (including the migration not being applied yet) throws a plain Error that the panel catches: the bell shows no badge, the open panel shows its own "couldn't load" state, a failed check-off puts the row back with a toast. Nothing reaches the page.

Which types have a backend trigger today:

| Type | Written by |
|---|---|
| `memberJoins`, `referralJoins` | DB trigger `notify_member_event` on `member_events` (`joined`, only when `join_emails` is true) |
| `unsubscribes` | DB trigger `notify_subscription_event` (not for imports) |
| `outboxWaiting`, `outboxPastDue`, `outboxFailed` | `refresh_outbox_notifications()`, called by `src/app/api/automatic-emails/run/route.ts` in the daily run |
| `paymentDeclined`, `paymentsStopped`, `paymentUnmatched`, `refunds`, `paymentReceived` | DB triggers on `subscriptions` and `payments` (`20261128000100_payment_notifications`, #102), so the PayPal webhook didn't change |
| `cancels` | `end_membership()` (`20261129000000_cancel_membership`, #104), when a member cancels by link or in PayPal. An admin's own cancel from People doesn't notify. Key `cancels:<person id>:<joined_at>`, so a cancel and PayPal's echo make one |
| `pausesOrTierChanges` | Design only. A tier-change flow must call `notifyAdmins()` (`notify.ts`). Membership has no pause (27 Nov), so `pausesOrTierChanges` (name kept: it's the backend's `notification_type` value) is only ever `{ change: "tier", tier }`; a `"paused"` row is dropped by `parse.ts`. Its label is "Tier changed" |

## Needs backend
- `pausesOrTierChanges` (nothing in production creates it, so it never appears). Its email alert shows on Settings on demo data only until it does. Spec: [backend-needed.md](../backend-needed.md), section 18.

## Email alerts
Built in #102 (`20261128000200_admin_alerts`): Settings saves who gets each alert (`getAlertSettings`, `saveAlerts`) and the daily run emails each admin one digest (`digest.ts`, `sendAlertEmails` in the run route). The bell's settings link opens `/admin/settings#alerts` on real data too.

## Filter

The panel header has a filter (icon button beside Email alerts). It's the same staged checklist as the Outbox's template filter: kinds grouped by page (People, Payments, Outbox, with each page's sidebar icon), labels from Settings' email alerts, Cancel / Clear filters / Apply. The panel has no URL state, so the filter is kept in `localStorage` (`potluck:notifications-filter`, read and written in try/catch). It filters in the browser, on demo and real data alike: no backend needed. On real data the list is paged, so when a filter hides a whole page the panel keeps loading older pages until one matches or the list ends, then shows "No notifications match your filter" with Clear filters. After 5 pages in a row with no match it stops loading by itself and shows that message (if nothing matches yet) with a "Load older" button, which loads the next page and allows 5 more. A new filter starts the count again. The bell's red count still counts every kind.

## Wiring to check
- Links (`copy.ts`) were changed to routes that exist:
  - Payments reads its filters only on `?tab=transactions` (`src/app/admin/payments/url.ts`), so a declined card links to that person's payments (real data has no declined rows, so `type=declined` is dropped there), unmatched is `?tab=transactions&payment=<id>`, and a person's payments is `?tab=transactions&q=<name>` (Payments has no `person` param; `payment=` only opens if that id is in the loaded data).
  - People reads `q=` and `person=` (opens the member sheet), but has no `?download=members`. Person links are `/admin/people?q=<name>&person=<id>`. Cancels and tier changes link to the person instead of `?download=members`.
  - Outbox reads `?tab=`, so "couldn't send" links to `/admin/outbox?tab=couldnt-send`. A bell link clicked while already on the Outbox switches the tab too.
- Fixed `NotificationsPanel.tsx`: a failed count load reset the once-a-minute throttle, so every navigation retried. It now waits the full interval.
- The count and list stay empty until `20261128000000_admin_notifications` is applied.

## Migrations this section needs
`20261128000000_admin_notifications`, `20261128000100_payment_notifications` and `20261128000200_admin_alerts` (#102), and `20261129000000_cancel_membership` (#104) for `cancels`.

## Copy to confirm
- "Load older" (button after 5 filtered-out pages in a row; from the review, no earlier wording).
- "Tier changed" (filter and Settings alert label) and "someone changes tier" (alert hint).
- Filter: "Filter notifications" (button), "Filter" (tooltip), "No notifications match your filter", "Clear filters". Kind labels reuse Settings' alert labels.
- `outboxFailed` body: "We tried it 3 times and won't try again." / "We tried each one 3 times and won't try again."
