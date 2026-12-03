# Notifications: backend

The bell in the admin sidebar and the panel it opens. 13 kinds of notification, the same 13 keys as the
email alerts in Settings.

**Built:** storage, the writers (joins, referred joins, unsubscribes, cancels, the Outbox, payments),
reading, seen and done, paging, the panel wired to server actions in the admin portal,
[email alerts](#email-alerts), and tests (`supabase/tests/admin_notifications.test.sql`,
`supabase/tests/admin_alerts.test.sql`, `supabase/tests/cancel_membership.test.sql`).
**Not written by anything:** tier changes (see
[Requirements from other features](#requirements-from-other-features)).

The panel finds the sidebar by `data-sidebar-panel` to sit beside it, and holds a collapsed sidebar open
while it's showing (`useHoldSidebarOpen()`).

## The model: stored, written when things happen

```
something happens                                   writes
─────────────────                                   ──────
a member joins (any way)          trigger on member_events ──┐
someone unsubscribes              trigger on subscription_events ──┤
daily run, 10:30 Toronto          refresh_outbox_notifications() ──┼──▶ admin_notifications
payments, subscriptions           triggers on payments tables ─────┤
a member or PayPal cancels        end_membership() ────────────────┘         │
                                                                           │ reads
the bell                          admin_notifications_new_count() ◀────────┤
opening the panel                 open_admin_notifications(): first page + marks it seen
older pages                       admin_notifications_page()
✓ and Undo                        set_admin_notification_done()
```

- **Stored, not computed when the panel opens.** Opening or refreshing the panel is one small indexed
  read, whatever the number of kinds. Data can be up to a day old (owner, 23 Nov 2026), which is what the
  Outbox ones are: the daily run refreshes them.
- **One row per situation.** `group_key` is unique: a webhook PayPal sends twice, or the daily run run
  twice, updates the row instead of adding one.
- **Facts, not sentences.** `data` holds ids, names, counts and cents. The panel writes the words
  (`src/features/notifications/copy.ts`), so changing wording never needs a migration or a backfill.
- **A notification never blocks the work.** The triggers catch their own errors (a warning in the
  database log), so a join or an unsubscribe always goes through. `notifyAdmins()` never throws.

## Tables

`admin_notifications` (`supabase/migrations/20261128000000_admin_notifications.sql`)

| Column | Notes |
|---|---|
| `id` | uuid |
| `type` | One of the 13 keys (check constraint), `NOTIFICATION_TYPES` in `types.ts` |
| `group_key` | Unique: `memberJoins:<member event id>`, `outboxFailed:<date>`, `paymentDeclined:<PayPal event id>` |
| `data` | jsonb object, facts only; shape per type is `NotificationData` in `types.ts` |
| `occurred_at` | When it happened, or when the situation last grew. Indexed with `id` for paging |
| `done_at`, `done_by` | Shared done. `done_by` null with `done_at` set = the daily run closed it (nothing waiting any more) |

`admin_notification_seen`: one row per admin, `person_id` and `seen_at`, the last time they opened the panel.

Row-level security: admins read notifications; each admin reads only their own `seen_at`. Nobody writes
either table directly; every write goes through a function.

## Seen and done

| | Seen | Done |
|---|---|---|
| Whose | Each admin's own | Shared by every admin |
| Set by | Opening the panel: `open_admin_notifications()` returns the first page and, in the same call, marks seen up to its newest notification (one written while it runs stays new); never moves backwards | ✓ (`set_admin_notification_done(id, true)`); Undo is `false` |
| Effect | Clears the red count; rows newer than the old `seen_at` keep a dot until the panel closes | Leaves the list for everyone |
| Stored as | `admin_notification_seen.seen_at` | `done_at`, `done_by` |

The red count is notifications with no `done_at` and `occurred_at` after this admin's `seen_at`. The
panel loads it once, then again on a page change or when the window regains focus, at most once a minute.

## When each one is written

| `type` | Written when | `group_key` | Status |
|---|---|---|---|
| `memberJoins` | `member_events.joined` with no referral and "Send join emails" on. Timed when recorded, so a backdated member still shows as new. `data.source` is the signup link's name when they joined through one | `memberJoins:<event id>` | Built |
| `referralJoins` | `member_events.joined` with a referral (instead of `memberJoins`) | `referralJoins:<event id>` | Built |
| `unsubscribes` | `subscription_events.unsubscribed`: the member's own unsubscribe or a spam complaint. Not imports or an admin's unsubscribe | `unsubscribes:<event id>` | Built |
| `outboxWaiting` | Daily run: any review email due within 2 days. `count` is every email waiting | one open row; see below | Built |
| `outboxPastDue` | Daily run: review emails whose day passed unapproved | one open row | Built |
| `outboxFailed` | Daily run: sends that failed their third try today | `outboxFailed:<date>` | Built |
| `paymentDeclined` | A member's subscription's `failed_attempts` goes up while it stays `payment_problem` (the first decline; PayPal tries again) | `paymentDeclined:<subscription id>:<attempt>` | Built |
| `paymentsStopped` | A member's subscription moves to `suspended` (the second decline, or PayPal suspends it) | `paymentsStopped:<subscription id>:<attempt>:<time>` | Built |
| `paymentUnmatched` | A payment saved with no `person_id`. Closed (done, by nobody) when an admin assigns it | `paymentUnmatched:<payment id>` | Built |
| `refunds` | A `refund` or `reversal` row in `payments` for a known person; `amount` is positive | `refunds:<payment id>` | Built |
| `paymentReceived` | A `payment` row in `payments` for a known person | `paymentReceived:<payment id>` | Built |
| `cancels` | `end_membership()` ends a membership cancelled by the member (their link) or by PayPal. Not when an admin cancels from People, and not when a membership expires. `data.reason` is the member's reason, if they gave one | `cancels:<person id>:<joined_at>` | Built |
| `pausesOrTierChanges` | A tier change (there is no pause) | `pausesOrTierChanges:<member event id>` | Not written yet |

The payment ones come from triggers on `payments` and `subscriptions`
(`supabase/migrations/20261128000100_payment_notifications.sql`), so the PayPal webhook didn't change. A
repeated webhook adds no payment row (PayPal's id is unique), so it adds no notification either.

Cancels come from `end_membership()` (`supabase/migrations/20261129000000_cancel_membership.sql`), which
calls `notify_admins()` inside its own error handler, so a failed notification never stops the cancel.

Not notified on purpose: members added with "Send join emails" off (backfills and spreadsheet imports;
the same rule that stops their join emails), imported unsubscribes, unsubscribes and cancels made by an admin. Admins doing a bulk import don't
need hundreds of notifications about their own work.

**The Outbox rows** (`refresh_outbox_notifications`, called at the end of
`src/app/api/automatic-emails/run/route.ts`):
- Waiting and past due are one notification per situation, carrying a count
  (`refresh_count_notification`). A higher count moves it to now and reopens it, even if an admin marked
  it done; a lower or equal count just updates the number, and an admin's done stays done. When the count
  reaches 0 the run closes it (done, by nobody). The next time something is waiting, a new one opens.
- Failed is one per day, and reopens the same way if more fail later that day.
- The same call deletes done notifications older than 180 days.

## What the app calls

`src/features/notifications/`:

| File | What |
|---|---|
| `types.ts` | The contract: `NOTIFICATION_TYPES`, `NotificationData`, `NotificationsPage`, `NotificationsSource` |
| `actions.ts` | Server actions: `loadNewCount`, `openPanel` (first page, marks it seen), `loadPage(cursor)` (pages of 15), `setDone(id, done)`. One database call each. The admin check is the database's (`is_admin()` in every function, which also ends admin sessions after 7 days); a refusal (42501) sends the person to sign in, as `requireAdmin()` would, so the check isn't repeated in the app |
| `source.ts` | The actions as a `NotificationsSource`, for the admin portal |
| `parse.ts` | Rows into `AdminNotification`; a row missing a required fact is left out (logged), not shown broken. Cursors |
| `notify.ts` | `notifyAdmins(type, groupKey, data)`, server only, for webhooks and flows that run without an admin signed in. Always timed now, never at the provider's event time, which could fall behind admins' "seen" and never show as new. Nothing calls it yet: every writer today is in the database |
| `copy.ts` | The words, icon area and link for each type |
| `NotificationsPanel.tsx` | The bell and the panel. Takes a `source` and the Settings link |

The admin portal (`src/app/admin/_components/AdminShell.tsx`) passes `serverNotifications`; the design
screens pass an in-memory demo with the same paging.

**Cost.** Each action is one round trip to the database: opening the panel is one, each ✓, Undo or
older page is one, and the bell count is at most one a minute.

**Paging** is by `(occurred_at, id)`, newest first. The cursor carries the database's own timestamp
(microseconds), never a rounded JavaScript date, so no row is skipped or repeated at a page boundary.

**Failures.** The bell shows no count if it can't load. The panel says "Notifications couldn't load"
with Try again; a failed next page offers Try again at the end of the list; a ✓ or Undo that doesn't
save puts the row back and says so in a toast.

## Requirements from other features

Built with those features, not here:
- **Tier changes.** Members can't change tier yet. When they can, write a `member_events` row and notify
  `pausesOrTierChanges` (the key keeps its old name; there is no pause).

## Email alerts

Settings lists one alert per type, each a list of admins (none = off). Once a day, at the end of the 10:30
daily run, each admin on any alert gets **one** email listing the notifications of their types written
since their last one, and nothing if there are none (owner, 28 Nov 2026: a daily digest, not an email per
event; recipients per type in Settings, not per automatic email, so `automatic_emails.alert_*` is unused).

`supabase/migrations/20261128000200_admin_alerts.sql`:

| | |
|---|---|
| `admin_alert_recipients` | `(type, person_id)`, admins only; removing an admin takes them off every alert |
| `admin_alert_sent` | One row per recipient: `sent_through`, the newest notification their last email covered. Set to now when they're first put on an alert (no history), dropped when they're off every alert (put back on, they start again from then) |
| `admin_alert_settings()` | Admin: `{type: [person ids]}` for all 13 types |
| `set_admin_alerts(p_alerts)` | Admin: replaces the recipients of each type given, all or nothing; 22023 if someone isn't an admin |
| `admin_alert_digests()` | Service role: per admin with something of their types newer than `sent_through`, those notifications plus their To do types still open however old (each flagged `new` or not; payments stopped with the person's `contact`), not done, oldest first; `since` (`sent_through`) and `through` (the newest new one). Changed in `20261202001300_alert_digest_todo.sql` |
| `record_admin_alert_sent(person, through)` | Service role, after the email goes; never moves back |

- **Sending** is `sendAlertEmails()` in `src/app/api/automatic-emails/run/route.ts`, after
  `refresh_outbox_notifications()` so the Outbox counts are today's. Same sender as member emails
  (`createSender()`: outside production only `EMAIL_TEST_ALLOWLIST` gets real mail). No unsubscribe link
  or header: admins change their alerts in Settings, which the email links to.
- **The email** (`src/features/notifications/digest.ts`), from Potluck, is the design in
  [system-emails.md](system-emails.md), section 3: To do (`TODO_TYPES` in `alerts.ts`, every one still open,
  with a button each) and New notifications (one bullet per kind, new since their last email).
- **Done means dealt with.** A notification checked off in the panel before the run isn't emailed.
- **Nothing twice.** Each admin is recorded once their email goes. A failed send isn't recorded, so the
  next day's email includes it.
- **Settings** (`src/app/admin/settings/SettingsPage.tsx`) shows each alert's admins by email and saves
  their person ids (`saveAlerts()` in `alertActions.ts`, read by `getAlertSettings()` in
  `alertQueries.ts`). On real data it lists the 12 alerts in `ALERTS`
  (`src/features/notifications/alerts.ts`): `pausesOrTierChanges` shows on demo data only until something
  writes it.

## Next

- **A missed daily run.** Nothing notices if the daily run fails or doesn't run; the "Today's emails
  couldn't go out" notification was designed and removed for now. Add it if the next run can check that
  the previous one finished.

## Known limits

- **A notification committed while the run reads the digests** (its transaction started before) can be
  missed by that day's email, since it's older than the `through` recorded. It's still in the panel. Rare:
  most writes are single quick statements.

- **A row the panel can't read** (a fact missing from `data`) is left out of the list but still counted on
  the bell, and can't be checked off. Only typed writers exist (`notifyAdmins()` takes
  `NotificationData`, the triggers build their own), so this needs a bad manual write.
- **Two open Outbox rows of one type** can only happen if an admin undoes an old one after a new
  situation opened; the run then keeps only the newest up to date. Rare enough not to guard.

## Testing

`supabase/tests/admin_notifications.test.sql` runs on a database with every migration applied and
Supabase's `auth` schema present. It covers each writer (including backdated joins), opening the panel (first
page, seen up to what was shown, never backwards, nothing to show marks nothing), done and undo, paging with equal timestamps, repeated group keys, the Outbox
refresh (open, idempotent, done stays done, a bigger count reopens, close, past due, failed), permissions
(non-admins and signed-out visitors refused with 42501, signed-in users, truncate, the service role), the 180-day cleanup, and that a failing
notification never stops a join.

The repo has no database in CI yet. To run the tests, apply the migrations to a database with Supabase's
`auth` schema (a local Supabase, or PGlite with `auth.uid()` / `auth.jwt()` stubs) and run the file; each
check raises on failure and prints a `pass:` row otherwise.
