# Automatic Emails: backend

Emails that send themselves when something happens to a member: a thank-you after joining, a
check-in a month later. Every email starts from an event plus a delay, or sends once on a set
date; there are no recurring emails (PM, 9 Nov 2026). Design references: the "Automatic Emails
Prototype" and the conditions prototype (Oct 2026).

**Built:** storage, the draft / published / trash lifecycle, conditions, the daily run and the sender, the admin page
(`/admin/automatic-emails`), the Outbox (`/admin/outbox`, [outbox.md](./outbox.md)) and the unsubscribe page
([unsubscribe.md](./unsubscribe.md)). What the page still hides in production, and what it needs:
[backend-needed.md](../launch/backend-needed.md#5-automatic-emails-adminautomatic-emails).

Migrations: `20261111000000_automatic_emails.sql`, `20261112000000_automatic_emails_editor.sql` (Must have, the
subject as editor JSON, backup text, member details for sending), `20261119000000_outbox.sql`,
`20261121000100_automatic_email_description.sql`, `20261121000200_send_to_unsubscribed.sql`,
`20261121000300_split_automatic_email.sql`, `20261128000300_automatic_email_date_trigger.sql`. The footer, refer link
and survey link change `email_deliveries()` too (`20261124000000`, `20261127000100`, `20261126000000`,
`20261128000500`).

## The model: facts are stored, eligibility is checked live

```
event happens (join, tag added, referral)
        │  database trigger
        ▼
email_occurrences   facts: "this email is due for this member on this date"
        │
        │  automatic_email_matches(email, person): conditions, checked live, never stored
        ▼
Outbox              outbox_upcoming(): everything due in the next 30 days, for whoever matches now
        │
        │  daily run: prepare_due_sends() checks everyone once more, then email_deliveries()
        ▼
email_sends         only what's decided: approved or edited, sending, sent, not sent (with a reason)
```

- **Occurrences are queued the moment the event happens**, by triggers on `memberships`,
  `tag_events` and `referrals`. `add_member`, `tag_members` and the referral code don't know automatic
  emails exist.
- **Overdue events are skipped** (PM, 3 Nov 2026). If an email would already be past due when its
  event is recorded (a member added with an old join date and join emails on), it isn't queued.
- **Conditions are never used to schedule.** The Outbox asks "who matches now", so it's always
  current: someone who gains a qualifying tag appears, someone who loses it disappears. Editing a
  draft's conditions, or tagging members, reschedules nothing.
- **The send-day check handles drift.** If someone was in the Outbox but no longer matches on the
  day, they're recorded as `not_sent` / `no_longer_matched`, and the same happens for unsubscribed
  and bounced members.
- **Emails go out once a day** (PM, 27 Oct 2026: there is no "immediately"). Due dates are calendar
  dates in Waterloo Region (`due_on date`, compared to `toronto_today()`). A delay of 0 means
  "within a day": the next daily run.

## What it replaced

`20261023000000_member_events` (Member Directory, phase 2) had its own `email_sends`, built as one
row per send created up front. This migration drops it, along with `email_send_changes`, its two
triggers, and the unsubscribe step in `subscription_changed()` that cancelled waiting sends (the
send-day check covers that now). `member_events`, notes and subscription history stay.

The member page's views are rebuilt on the new tables with the same columns
(`src/features/members/queries.ts` reads them):
- `member_email_history`: every `email_sends` row. `pending` and `sending` show as `scheduled`, or
  `waiting_for_review` while a review-mode send has no approval. `send_at` is 10:30 on `due_on`.
- `member_timeline`: as before, with its email rows taken from `member_email_history`.

Upcoming sends nobody has approved or edited have no row yet, so they aren't in the member's
history; the Outbox lists them.

## Conditions

Stored on `automatic_emails.conditions` and validated on save (`22023` if malformed):

```json
{ "version": 2,
  "rows":    ["only", "joined"],
  "only":    ["<tag id>", "…"],
  "require": ["<tag id>", "…"],
  "never":   ["<tag id>", "…"],
  "tiers":     ["<tier id>", "gifted", "…"],
  "not_tiers": ["<tier id>", "…"],
  "joined":  { "op": "between", "from": "2025-01-01", "to": "2025-06-30" } }
```

| Rule | Meaning |
|---|---|
| `only` (Has tag) | Has **any** of these tags. Empty = no rule. |
| `require` (Must have) | Has **every** one of these tags. |
| `never` (Doesn't have tag) | Has **none** of these tags. Always wins over `only`. |
| `tiers` (Tier) | On **any** of these tiers. Optional; missing or empty = no rule. Someone with no tier never matches. |
| `not_tiers` (Exclude tier) | On **none** of these tiers. Optional. Always wins over `tiers`. Someone with no tier is never left out. |
| `rows` | The editor's own list of which conditions the admin added, in order. The database doesn't read it. |
| `joined.op` | `any`; `before` / `after` `from` (exclusive); `between` `from` and `to` (inclusive, either order; with one end it means on or after / on or before). A rule missing its date counts as every member, as the editor shows it. |

- The rules combine with AND. With none set, the email goes to every member. Only members match.
- Tags are stored as **ids**, so renaming a tag doesn't break an email.
- An email triggered by a tag ignores that tag in its own lists, but the member must still have it:
  if it's removed before send day, they drop out of the Outbox and are recorded `no_longer_matched`.
- `delete_tag` returns `'in_use'` while a draft or published email starts from the tag or lists it.
  Emails in trash just lose it from their conditions.
- Tiers are stored as **ids** and read from `memberships.tier_id` (`20261208000100_automatic_email_tiers.sql`). An archived tier keeps its id, so it still matches the people on it. A cancellation email uses the tier of the membership they cancelled (`membership_cancellations.tier_id`).
- `"gifted"` in `tiers` or `not_tiers` stands for "Gifted membership": people with a `payments` row of kind `gift` above zero, whatever their tier.
- In `rows`, the tier kinds are `tier` and `not_tier`.
- Roles aren't conditions yet.

## Storage

### `automatic_emails`
| Column | Notes |
|---|---|
| `name`, `subject` | Blank allowed while a draft is set up; publishing requires both. `subject` is a plain-text copy ("Welcome, [First name]") for the list and search. |
| `subject_doc`, `body` | Email Editor JSON ([email-editor.md](./email-editor.md)). Publishing requires a message and refuses personalized text the trigger can't fill. |
| `description` | One line (≤ 80 characters) saying what the email is, shown under its name on the list. Blank by default; publishing doesn't require it. Duplicates keep it (`20261121000100_automatic_email_description.sql`). |
| `state` | `draft`, `published`, `trash`. Only drafts can be edited. |
| `trigger` | Events: `join_any`, `join_no_referral`, `join_referral`, `refers`, `referral_joins` (both referral triggers send to the referrer), `tag_added` (with `trigger_tag_id`). `on_date`: once, on `send_on`, to every member who matches then (Gaurav, 27 Nov 2026). `cancelled`: when someone's membership is cancelled (by them, an admin or PayPal), to them, while they're still not a member; tag conditions apply as usual and Joined and @Join date use the cancelled membership. Everything else stops at the cancel: sends are checked on their day and non-members are recorded Not sent (`not_a_member`) (Gaurav, 1 Dec 2026; `20261201000100_cancellation_trigger.sql`). While one will reach the person on its own, the built-in "Your SDC membership is cancelled" isn't sent (system-emails.md, section 4). |
| `send_on` | The `on_date` email's day. Publishing needs one that hasn't passed; it queues an occurrence (`date:<person>`) for every member, and `queue_join_occurrences` queues anyone who joins before the date, join emails on or off. Delay is ignored (`20261128000300_automatic_email_date_trigger.sql`). |
| `delay_amount`, `delay_unit` | `days` ≤ 365, `weeks` ≤ 52, `months` ≤ 24, `years` ≤ 5. Calendar months and years: 31 Jan + 1 month = 28 Feb. |
| `conditions` | See above. |
| `mode` | `auto`, or `review` (each send waits in the Outbox for approval). |
| `split_from_id`, `split_tag_id` | **Split by a tag was removed from the product (PM, 28 Nov 2026).** Nothing in the app calls these functions or reads these columns; an email split earlier shows as a normal email. They were set on a copy made by `split_automatic_email(email, tag)`: same rule plus "must have" the tag, named `<name> (<tag>)`. People with the tag keep getting the original until the copy is published; then `finish_split(copy)` adds the tag to the original's `never` list, even if it's published, so nobody gets both (`20261121000300_split_automatic_email.sql`). |
| `send_to_unsubscribed` | Off by default. On, the email also reaches members who unsubscribed (they're still members), for emails SDC is legally required to send. Bounced addresses are still skipped. `email_candidate_state.emailable` applies it, so the Outbox, approving and the daily run all agree (`20261121000200_send_to_unsubscribed.sql`). |
| `alert_enabled`, `alert_to`, `alert_when` | Unused. Planned per-email review alerts; admin notifications and email alerts replaced them ([notifications.md](./notifications.md)). |
| `published_at` | Set on each publish and kept by unpublish. A draft without it has never been published, so the list offers Discard instead of Move to trash. |

### `email_occurrences`
One per (email, `key`), so an event that fires twice still queues once. Keys:
`join:<person>:<joined epoch>`, `tag:<tag event id>`, `refers:<referral id>`,
`referral_joins:<referral id>`, `date:<person>`. A tag-added email also has at most one waiting
(`pending` or `paused`) occurrence per person, so a tag removed and added again before it's sent
queues nothing new; once it's resolved or cancelled, the next add queues again. That includes someone an
admin pressed Don't send for in the Outbox: their occurrence waits until its day, so a re-add before then
doesn't bring the email back
(`20261202001000_tag_readd_once.sql`).

Each row stores `person_id` (who it goes to), `event_at`, `context` (`tag_id`, `referral_id`, …),
`due_on`, `missed`, and `status`: `pending`, `resolved`, `paused` or `cancelled`.

Whether a join counted as referred is checked live too, because how referrals get matched to new
members is still open, and by send day the match has had time to happen.

### `email_sends`
A row exists only once something is decided for one person:

| `status` | Meaning |
|---|---|
| `pending` | An admin approved and/or edited it in the Outbox (`approved_at`, `subject_override`, `body_override`). |
| `sending` | The daily run took it; the sender hasn't confirmed yet. |
| `sent` | Confirmed (`sent_at`, `provider_message_id`). |
| `not_sent` | `not_a_member` (removed before send day), `no_longer_matched`, `unsubscribed`, `bounced`, `trashed`, `failed` (three attempts), or `removed` (an admin took this member out of this send in the Outbox). |

### `email_runs`
One row per daily run: `run_on`, `forced`, `started_at`, `finished_at`, and how many were `ready`, `sent` and `failed`. The run route writes it; the Outbox reads it to know whether today's emails have gone out. A run that stopped early has no `finished_at`.

**Access:** admins can read all four tables (RLS). Writes go through the functions below.
`email_candidate_state`, the internal view that pairs each occurrence with its member's current state, isn't
readable by `anon` or `authenticated`, because it sees every member's tags.

## Functions

All admin functions raise `42501` for non-admins and `55000` when the email is in the wrong state.

### Lifecycle (admin)
| Function | Effect |
|---|---|
| `create_automatic_email()` → `uuid` | A blank draft. |
| `save_automatic_email(id, patch jsonb)` | Autosave: applies only the fields present in `patch`. Drafts only. An unknown field or bad conditions raise `22023`. |
| `duplicate_automatic_email(id)` → `uuid` | A draft named "Copy of …". History stays with the original. |
| `publish_automatic_email(id)` → `text[]` | Returns what's still missing, in the editor's words (`add a name`, `pick a tag`, `pick a date`, `pick a date that hasn't passed`, `add a subject`, `fix the alert email`). Empty = published. No backfill: only events after publishing count. |
| `unpublish_automatic_email(id)` | Back to draft, and no longer live: nothing sends and new events aren't recorded until it's published again. What was already queued waits, paused. Outbox edits and approvals are deleted. |
| `trash_automatic_email(id)` | Everyone in its Outbox, and anything in flight, is recorded Not sent (`trashed`). Occurrences are cancelled; history is kept. |
| `restore_automatic_email(id)` | Back to Drafts. Nothing from while it was in trash comes back. |

**Publishing again after an unpublish:**
- Paused occurrences from a different trigger or tag are cancelled.
- Date occurrences take the current `send_on`; members who joined while it was unpublished are queued.
- Event occurrences queued before the unpublish get due dates from the current delay. Any whose
  date has passed are due today with `missed = true`, so they wait for review whatever the mode.
  Events from while it was unpublished were never recorded, so they don't come back.
- Rejoining is a new join: a member who's removed and added again gets the join emails again.

### Outbox (admin)
What the Outbox page reads and does. Every subject and body is the one that will go out: the Outbox edit if there is one, else the template's. `subject` is plain text; `subject_doc` is the template's Email Editor subject when there's no edit, else `{}`.

| Function | Returns |
|---|---|
| `outbox_upcoming(days = 30)` | One row per occurrence due in the next `days`, for people who match now and can be emailed. `status`: `scheduled` (sends on its own), `waiting_review`, `approved`, `past_due` (needed review and its day passed). Also the email's name, the member's names, email and `tags` (`[{id, name}]`), `missed`, `subject`, `subject_doc`, `body` and `edited`. |
| `outbox_not_sent(days = 30)` | The Couldn't send tab: sends from the last `days` that didn't go out and need someone, with `reason` `failed` (three attempts) or `bounced`, `failed_at`, `attempts` and `last_error`. Past-due sends are in `outbox_upcoming`. Other reasons need no one, so they aren't here. |
| `outbox_calendar(from, to)` | Per day in Waterloo Region, up to a year: how many were `sent` and how many couldn't send (`not_sent`: failed or bounced). Whether today's run has happened is in `email_runs`. |
| `outbox_member(occurrence_id, person_id)` | The member panel: who they are (`joined_at`, `tags`), the email's rule as it is now (`trigger`, trigger tag, delay, `mode`, `conditions`), `event_at` (when the trigger happened for them), `matched_tags` (`{only, require, never}`: which of their tags meet each condition) and `other_sends` (their other emails from 30 days back to 30 days ahead, nearest first, with `status`). Works for a send that already left the Outbox. |
| `automatic_email_eligible(id)` | The editor's "N members currently eligible": every member the conditions match right now. |
| `approve_send(occurrence_id, person_id)` | Approves one send. Raises `55000` if it's no longer in the Outbox. Approving a past-due send schedules it for the next run. |
| `edit_send(occurrence_id, person_id, subject, body)` | Overrides one send's subject and/or body (null = use the template's). |
| `remove_send(occurrence_id, person_id)` | Takes one member out of one send: Not sent, `removed`. The automatic email is untouched. Also clears a send off the Couldn't send tab (its error is kept). Raises `55000` if it's gone. |
| `approve_sends(items)`, `remove_sends(items)` | Bulk versions. `items` is `[{occurrence_id, person_id}]`; each is tried on its own and comes back `done`, or `gone` if it had already left the Outbox. |

Undo is held in the browser (design decision, Nov 2026), so nothing here undoes an action.

### Daily run (service role)
| Function | Effect |
|---|---|
| `prepare_due_sends(today = toronto_today())` → ready count | For each occurrence due on or before today, checks its member again: if they match and can be emailed it becomes `sending` (in review mode, only once approved); otherwise it's recorded `not_sent` with a reason. An occurrence resolves unless it's waiting for approval. A send still `sending` from an earlier run (a failed try, or one the run didn't reach) is checked the same way first, and recorded `not_sent` with the same reasons if it no longer qualifies (`20261202000900_recheck_retried_sends.sql`). Running it twice does nothing new. |
| `email_deliveries()` | For each `sending` row of a published email that still qualifies: address, first name, subject and body (with overrides), unsubscribe token. |
| `start_email_run(forced)` → id, `finish_email_run(id, ready, sent, failed)` | Record the run in `email_runs`. |
| `record_send_result(send_id, provider_message_id, error)` | `error` null = `sent`. Otherwise it counts the attempt, and the third failure is `not_sent` / `failed`. |

## Sending

**The daily run:** `src/app/api/automatic-emails/run/route.ts`, at **10:30 am in Waterloo Region** (PM,
3 Nov 2026). In order:
1. Records the run (`start_email_run`) and runs `prepare_due_sends()`.
2. Makes survey links (`create_survey_invites()`, [community-survey.md](./community-survey.md)).
3. Sends each `email_deliveries()` row one at a time and reports back with `record_send_result()`. A send whose
   message has the survey link but no token is held for the next run, never sent without it.
4. Finishes the run record (`finish_email_run`).
5. Refreshes the Outbox notifications (`refresh_outbox_notifications()`) and sends each admin's email alerts
   (`admin_alert_digests()`, `record_admin_alert_sent()`; [notifications.md](./notifications.md)). Neither can fail
   the run.
- **Cron:** `vercel.json` calls it at 14:30 and 15:30 UTC, because 10:30 Toronto is one or the other
  depending on daylight saving time. The call outside the 10 o'clock Toronto hour does nothing. On
  Vercel's Hobby plan a cron can start anywhere in its hour, so "10:30" can be 10:00–10:59.
- **Auth:** Vercel sends `Authorization: Bearer $CRON_SECRET`, and the route refuses anything else.
  The route is exempt from the sign-in redirect in `src/lib/supabase/proxy.ts`. Add `?force=1` to
  run it outside 10 am, e.g. `curl -H "Authorization: Bearer $CRON_SECRET" "<url>/api/automatic-emails/run?force=1"`.
- **Limits:** it stops after about 50 seconds (Hobby's 60-second limit). Sends it didn't reach stay
  ready and go in the next run.
- Anything that happens after the day's run (e.g. a join at 2 pm with a delay of 0) goes out the
  next morning.

**The sender:** `src/features/automatic-emails/sender.ts`, using nodemailer over SMTP from
sdcentre@uwblueprint.org, the same Gmail account Supabase Auth uses for sign-in emails.
- Without the `SMTP_*` variables, every send is only logged, and recorded as sent with a `log:` id.
- **Outside production** (`VERCEL_ENV` isn't `production`), only addresses in `EMAIL_TEST_ALLOWLIST`
  really receive mail; everyone else is logged. Previews and local runs read the dev database, so
  this is what keeps them from emailing members.
- **Rendering** (`render.ts`): the Email Editor JSON becomes HTML and plain text, with each personalized field
  filled from `fields`, or its backup text from `email_fallbacks` ([email-editor.md](./email-editor.md)). Every
  email ends with the footer saved in Settings, read when the email goes out so waiting emails get the latest one
  ([settings.md](./settings.md)), with its unsubscribe link, a refer link for current members (`can_refer`) and the
  one-click `List-Unsubscribe` and `List-Unsubscribe-Post` headers ([unsubscribe.md](./unsubscribe.md)).
- SMTP has no idempotency key. If the run dies between sending and recording, that one email can
  go again the next day.

**Environment variables** (Vercel, and `.env` locally):

| Variable | |
|---|---|
| `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys → Secret keys. Sensitive. |
| `CRON_SECRET` | Any long random string. Sensitive. Vercel sends it with each cron call. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` | `smtp.gmail.com`, `465`, `sdcentre@uwblueprint.org`. |
| `SMTP_PASSWORD` | The Gmail app password. Sensitive, so Production and Preview only; set it in `.env` for local runs. |
| `APP_ORIGIN` | Optional. This site's address, e.g. `https://potluck.example.org`, for links in emails (`appOrigin`, `src/lib/appOrigin.ts`). Unset, they use the address the request came to. |
| `EMAIL_TEST_ALLOWLIST` | Preview and Development only: comma-separated addresses allowed to really receive mail. |

**Bounces:** Gmail doesn't report bounces or spam complaints to us; they arrive as emails in the
sdcentre inbox. Until we move to a sending service with webhooks, someone has to unsubscribe dead
addresses by hand.

## The admin page
`/admin/automatic-emails`, one page: an email opens with `?email=<id>` (`/admin/automatic-emails/<id>` redirects
there). Reads in `src/features/automatic-emails/queries.ts`, writes in `actions.ts`.
- **Tabs:** Published, Drafts and Trash, each counting its total. Emails are grouped by what starts them, then by timing.
  Tag chips filter the list: picked tags show the journey of someone with exactly those tags, and a double-clicked tag
  shows only the emails that exclude it. The tab, the tag filter and the open email are in the URL.
- **Discard or Move to trash:** a draft that was never published (`published_at` is null) offers Discard; anything
  published at least once offers Move to trash. Both call `trash_automatic_email` through
  `POST /api/automatic-emails/trash`, after a 5-second Undo. A route, not a server action, so a trash still held when
  the tab closes goes with `keepalive`.
- **No restore.** `restore_automatic_email` exists but nothing calls it: Undo would bring an email back as a draft
  without the sends trash cancelled.
- **Duplicate** opens the copy (`duplicate_automatic_email`).
- **Description** and **Also send to unsubscribed members** are saved with the draft.

## Images and attachments

`20261201000000_email_files.sql`, in Supabase Storage. Limits are the editor's
(`src/features/email-editor/copy.ts`), checked again in the database.

| Bucket | Access | Holds |
| --- | --- | --- |
| `email-images` | Public (5 MB, PNG/JPG/GIF/WebP) | Images placed in a message. Mail apps load them by URL, so the path is a random id. |
| `email-attachments` | Private (10 MB a file; PDF, image, TXT, CSV, DOCX) | Files attached to an email. |

- **Uploading** (`fileActions.ts`): a server action makes a signed upload URL with the admin's own
  session (admin-only Storage policies apply), and the browser PUTs the file straight to Storage, so
  the editor shows real progress. An attachment is then recorded with
  `add_automatic_email_attachment(email, path, name)`, which reads its size and type from Storage and
  refuses an 11th file or more than 20 MB in all. A new email is saved first so the file has an email.
- **`automatic_email_attachments`**: the files on each email. Like the subject and message, only
  drafts change them, and every send of a published email carries the same files. A duplicate shares
  its original's files (same paths); `remove_automatic_email_attachment(id)` returns the path once no
  email uses it, and the app deletes the file through the Storage API.
- **Sending** (`deliveryFiles.ts`): the daily run downloads each email's files once and attaches them
  to its sends. A file it can't read fails that send (tried again next run, three tries in all), so an
  email never goes out without its attachment.
- **Not handled yet:** images removed from a message stay in `email-images` (nothing tracks which
  messages use an image), and Outbox edits to one send can't change its attachments.

## Not built
- **A draft's audience** ("N members will get this" for a draft): `automatic_email_preview(p_patch jsonb)`.
- **Members missed while unpublished** (the republish dialog): `automatic_email_missed(p_id uuid)`.
- **Send test to my inbox**: spec in
  [backend-needed.md](../launch/backend-needed.md#5-automatic-emails-adminautomatic-emails).
- **One email's recipients**, past and future, if another page wants it. `outbox_upcoming()` stops at the days asked
  for, and nothing lists past sends per email. Proposal: `automatic_email_recipients(p_email_id)` →
  `{ person_id, first_name, last_name, due_on, status }`, admins only.
- **Bounces and spam complaints** from a provider webhook (`record_email_event` exists; Gmail sends none).
- **Insights** per email.

## Open questions
- **Roles as a condition:** mentioned in discussion, not in the conditions prototype.
- **A monthly member email** can't be built: there's no recurring trigger (PM, 9 Nov 2026).
