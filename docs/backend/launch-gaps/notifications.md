# Notifications: launch gaps

Bell and panel: `src/features/notifications/`. With `NEXT_PUBLIC_DEMO_DATA=1` the shell uses the demo lab source; otherwise `serverNotifications` (`actions.ts`).

## Wired
RPCs: `admin_notifications_new_count`, `open_admin_notifications`, `admin_notifications_page`, `set_admin_notification_done` (migration `20261123000000_admin_notifications`). Any failure (including the migration not being applied yet) throws a plain Error that the panel catches: the bell shows no badge, the open panel shows its own "couldn't load" state, a failed check-off puts the row back with a toast. Nothing reaches the page.

Which types have a backend trigger today:

| Type | Written by |
|---|---|
| `memberJoins`, `referralJoins` | DB trigger `notify_member_event` on `member_events` (`joined`, only when `join_emails` is true) |
| `unsubscribes` | DB trigger `notify_subscription_event` (not for imports) |
| `outboxWaiting`, `outboxPastDue`, `outboxFailed` | `refresh_outbox_notifications()`, called by `src/app/api/automatic-emails/run/route.ts` in the daily run |
| `paymentDeclined`, `paymentsStopped`, `paymentUnmatched`, `refunds`, `paymentReceived` | Design only. `notifyAdmins()` (`notify.ts`) exists but nothing calls it: the PayPal webhook in `src/app/api/webhooks` must call it with `groupKey` `type:<event id>` |
| `cancels`, `pausesOrTierChanges` | Design only. Same: the cancel, pause and tier-change flows must call `notifyAdmins()` |

## Needs backend
- The seven design-only types above (nothing in production creates them, so they never appear).

## Wiring to check
- Links (`copy.ts`) were changed to routes that exist:
  - Payments reads its filters only on `?tab=transactions` (`src/app/admin/payments/url.ts`), so declined is `?tab=transactions&type=declined`, unmatched is `?tab=transactions&payment=<id>`, and a person's payments is `?tab=transactions&q=<name>` (Payments has no `person` param; `payment=` only opens if that id is in the loaded data).
  - People reads `q=` but has no `?person=` and no `?download=members`. Person links are now `/admin/people?q=<name>&person=<id>` (the search finds them; `person=` is ready for when the member sheet reads it). Cancels and pauses link to the person instead of `?download=members`. People should read `?person=<id>` to open the sheet.
  - Outbox keeps its tab in page state, so `?tab=couldnt-send` was dropped; "couldn't send" opens `/admin/outbox` on its default tab. Outbox should read a `tab` param for it to land on Couldn't send.
- Fixed `NotificationsPanel.tsx`: a failed count load reset the once-a-minute throttle, so every navigation retried. It now waits the full interval.
- The count and list stay empty until `20261123000000_admin_notifications` is applied (sdc-dev lacks it).

## Migrations this section needs
`20261123000000_admin_notifications` (in sdc-dev: missing).

## Copy to confirm
None new.
