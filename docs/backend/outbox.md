# Outbox: backend

The Outbox is `/admin/outbox` (`src/app/admin/outbox/`). It reads through `loadOutbox()`
(`src/features/outbox/queries.ts`) and saves through `POST /api/outbox/commit`. The storage, the functions it calls
and the daily run are in [automatic-emails.md](./automatic-emails.md). What is wired and what is hidden in production,
read by read: [Outbox launch gaps](../launch/gaps/outbox.md).

## The screen
- **Left panel:** tabs **For review**, **All** and, only when something failed, **Couldn't send** (`?tab=all`,
  `?tab=couldnt-send`; an open email is `?email=<send id>`). Search (name, email, tag, template) and a template filter. Each row has a checkbox, a when
  label ("5 days", "Past due · 2 days ago"), the name and the subject.
- **Calendar:** today and the next 30 days, with how many emails go out each day and "N to review". Today shows
  "N sent" once the daily run has finished (`email_runs`).
- **Email view:** replaces the calendar. Template, subject and body, then Edit, Delete email and Approve.
- **Member panel:** who they are, "Why this email" (from `src/features/automatic-emails/why.ts`) and their other
  emails. The screen works it out from `outbox_upcoming`, `automatic_emails`, `memberships.joined_at` and
  `email_occurrences.event_at`. `outbox_member()` returns the same and is unused.
- **Bulk:** select rows, then Approve or Delete from a floating bar, confirmed in a dialog.
- Every action shows a toast with **Undo**.

## Reading
| What | Source |
|---|---|
| For review, scheduled, past due | `outbox_upcoming(30)`, with the effective subject and body (the Outbox edit, else the template's) |
| Couldn't send | `outbox_not_sent(30)`: `failed` (three attempts) or `bounced` |
| Sent today, whether today's run happened | `email_sends` (`sent` today), `email_runs` |
| Rules and tag names | `automatic_emails`, `tags` |

`unsubscribed`, `no_longer_matched`, `not_a_member`, `removed` and `trashed` need nobody, so they aren't shown.

## Actions
| Action | Function |
|---|---|
| Approve, one or many | `approve_sends(items)`. A past-due send is scheduled for the next daily run (10:30 am). |
| Delete email, one or many | `remove_sends(items)`: Not sent, reason `removed`. The automatic email is untouched. |
| Save edits | `edit_send(occurrence, person, subject, body)`. `null` for a field that matches the template again. |
| Reset to original template | `edit_send(…, null, null)` |
| Resend (a bounce) | Not built, and hidden. Spec in [Outbox launch gaps](../launch/gaps/outbox.md). |
| Undo | In the browser: a change is held for 9 seconds while its toast is open, then sent. Leaving the page sends held changes at once; closing the tab sends them with `keepalive` (`src/features/outbox/commit.ts`). |

The commit route answers "saved", "gone" (it had already left the Outbox) or an error.

## Subject and body format
An edited send's **body** is Email Editor JSON (`body_override jsonb`, the same shape as `automatic_emails.body`), so
formatting survives an edit. The **subject is plain text** (decided Nov 2026): `subject_override` is `text`, and a
subject's personalized text is saved as a token such as `[First name]`. An edit that says the same as the template is
saved as `null`. At send time `email_deliveries()` returns the override or the template, and `render.ts` fills it in.

## Admin notifications
The daily run calls `refresh_outbox_notifications()` after sending: emails waiting for review in the next 2 days,
past-due ones, and ones that couldn't send ([notifications.md](./notifications.md)). This replaces the review alerts
once planned per automatic email (`alert_enabled`, `alert_to`, `alert_when`, which nothing reads).

## Open questions
- **Bounces:** Gmail SMTP never reports them (see [automatic-emails.md](./automatic-emails.md#sending)), so no send is
  ever `bounced` until a sending service with webhooks is used.
- **Retries:** the third failure is final. The screen says so ("It failed 3 times, so we've stopped trying").
- **Held changes and the daily run:** a change still held at 10:30 am misses the run (a held delete would still send).
  Flush or refuse holds near the run, and decide what other admins see while a change is held.
- **Other admins:** changes made by another admin show only after a refresh. There is no push or polling and no edit
  lock: an edit that lands on a changed send counts as "gone".

## Offline
The screen stays readable when the connection drops and blocks every change.
- An email already opened opens read-only offline; one that wasn't is blocked with a reason.
- Actions are never queued offline: the 10:30 am run can happen meanwhile, so a queued approval could land after its
  send time.
- After reconnecting, the list and the open email are read again.

## Edge cases the screen designs (State lab, demo data only)
What the backend would need for these states:
- **Conflicts:** approve and save edits fail with a distinct "already changed" result, and the server returns the other
  admin's version so "Use theirs" can show it.
- **Validation:** save edits returns errors per field (`subject`, `body`).
- **Rate limits:** actions can answer "too many requests" with a retry-after time.
- **Stale data:** reads return a `lastUpdated` time so the screen can warn when it is over a day old.
- **Session:** an expired session answers actions with "unauthenticated" so unsaved edits can be kept while signing in
  again.
- **Volume:** the list loads every email for the next 30 days at once, grouped by day, with no paging.
