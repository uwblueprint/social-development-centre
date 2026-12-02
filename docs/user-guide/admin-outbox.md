# Outbox

The **Outbox** shows every email Potluck will send in the next 30 days, so you can check, personalise or stop them before they go. Emails go out once a day, at about 10:30 am. Select **Outbox** in the sidebar to open it.

![The Outbox: emails waiting for review on the left, and a calendar of upcoming emails on the right](img/admin-outbox/overview.png "The Outbox shows the list on the left and a calendar of the next 30 days on the right.")

You don't write emails here. They come from [automatic emails](./admin-automatic-emails.md): when something happens, like someone joining, Potluck waits the time you set, then puts that person's email here.

Once an email goes out, it leaves the Outbox. To see emails that were already sent, open the **Sent** folder of SDC's members Gmail, members@waterlooregion.org.

:::diagram email-journey
This diagram shows how one person's automatic email reaches them and the labels you'll see in the Outbox on the way.
:::

## Parts of the page
<!-- search: tabs, for review, all, couldn't send, calendar, late, what does it mean, status -->

| Part | What it's for | Good to know |
|---|---|---|
| **For review** tab | It holds emails waiting for your approval. Nothing here sends until someone approves it. | It shows only emails whose automatic email has **Wait for approval before sending** ticked. |
| **All** tab | It shows every email going out in the next 30 days, approved or not. | |
| **Couldn't send** tab | It holds emails that failed 3 times. | It only shows when there are some. A red number shows how many. |
| Search and filter | Find one person's emails, or one automatic email's. | |
| Calendar | It shows how many emails go out each day. Select a day to see them. | Red items are emails that didn't send. |
| **2 days late** (orange) | It marks an email past its day that still needs approval. | It never sends on its own. Approve it and it goes the next morning. |
| **Edited** | Someone changed this one person's email. | It keeps its own words if the automatic email changes. |

:::dev
- **Screen:** `src/app/admin/outbox/_components/OutboxPage.tsx`; URL state `?tab=review|all|failed`
- **Data:** `loadOutbox` in `src/features/outbox/queries.ts` → RPCs `outbox_upcoming`, `outbox_not_sent` (`supabase/migrations/20261119000000_outbox.sql`)
- **Daily run:** `src/app/api/automatic-emails/run/route.ts`: `start_email_run` → `prepare_due_sends` → send (`src/features/automatic-emails/sender.ts`) → `record_send_result` → `finish_email_run`. Vercel cron at 14:30 and 15:30 UTC (`vercel.json`), so it's 10:30 am Toronto time in winter and summer
- **More:** `docs/backend/outbox.md`, `docs/backend/emails-engine.md`
:::

## Review and approve an email
<!-- search: approve, review, check email, waiting for review, personal touch, before it sends -->

1. Under **For review**, select an email. It opens on the right, exactly as the person will see it, footer included.
2. Under **Why this email**, check why this person is getting it.
3. Select **Approve**.

It's scheduled for the next 10:30 am send. A message at the bottom confirms it, with **Undo** for a few seconds.

![An email open for review, with the Approve button](img/admin-outbox/review-and-approve-an-email.png "This email is open for review. Approve is at the bottom right.")

:::diagram daily-send
This diagram shows what happens at the daily send. If you approve an email before 10:30 am, it goes out today.
:::

:::dev
- **Screen:** `EmailView.tsx`, reasons in `MemberPanel.tsx` (`whyLines` in `src/features/automatic-emails/why.ts`)
- **Save:** held 9 seconds in the browser for Undo (`HOLD_FOR` in `src/features/outbox/commit.ts`), then `POST /api/outbox/commit` → RPC `approve_sends`
:::

## Approve many emails at once
<!-- search: approve all, bulk approve, select all, many emails -->

1. Tick the box beside each email. To pick every email in the list, select **Select all** in the bar at the bottom.
2. Select **Approve** in the bar (it shows how many, like **Approve 3**).
3. Check the list and confirm.

![The bar at the bottom, with the emails you ticked ready to approve](img/admin-outbox/approve-many-emails-at-once.png "Tick emails, then Approve in the bar at the bottom.")

> **Tip:** Use these keyboard shortcuts: **A** approves the selection, **Shift+A** selects all, **Delete** deletes it.

:::dev
- **Screen:** `SelectionBar.tsx`, confirm `BulkDialog.tsx`; sent in chunks (`keepaliveChunks` in `src/features/outbox/commit.ts`)
:::

## Change one person's email
<!-- search: edit email, personalise, personalize, add a line, change text, one person -->

Use this to add a personal line for one person. Only their email changes.

1. Open the email and select **Edit email**.
2. Change the subject or the message.
3. Select **Save edits**.

It's marked **Edited** and keeps your words even if the automatic email changes later. To go back to the automatic email's words, select **Reset to original template**.

![An email open for editing, with Save edits at the top](img/admin-outbox/change-one-persons-email.png "You can edit one person's email here.")

> **Good to know:** To change the email for everyone, edit the [automatic email](./admin-automatic-emails.md#change-a-published-email) instead. Emails you haven't edited pick up the change.

:::dev
- **Action:** commit route → RPC `edit_send` (stores the edited subject and body on the `email_sends` row and stops following the template). Error `55000`: the send left the Outbox before the edit landed
- **Known:** formatting in the subject is dropped on save
:::

## Stop one email from going out
<!-- search: delete email, stop email, don't send, cancel email, remove from outbox -->

1. Open the email.
2. Select **Delete email**, then confirm.

Only this person's email is removed; the automatic email keeps working for everyone else. Select **Undo** in the message at the bottom if you didn't mean to. To stop an email for everyone, [unpublish the automatic email](./admin-automatic-emails.md#change-a-published-email).

:::dev
- **Action:** commit route → RPC `remove_sends`
:::

## Troubleshooting

### Someone didn't get an email
<!-- search: didn't get, not received, never arrived, missing email, no email, where is my email -->

Open the person in **People** and look at their **Emails** tab:

- **Not listed at all:** they didn't match the automatic email when its trigger happened, or the email wasn't published yet. Check its **Who gets it**.
- **Waiting for review:** nobody has approved it. Approve it in the **Outbox**.
- **Scheduled:** it goes at the next 10:30 am send.
- **Not sent:** they unsubscribed, no longer matched, or someone deleted it.
- **Sent:** it left Potluck. Ask them to check their spam or promotions folder, and check their address is spelled right. If their address doesn't work, the bounce lands in SDC's email inbox, not in Potluck.

### Where are the emails that already went out?
<!-- search: sent emails, already sent, sent folder, history, past emails, gmail, what did we send -->

Sent emails leave the Outbox. Open the **Sent** folder of SDC's members Gmail, members@waterlooregion.org, to see exactly what went out and when. A person's **Emails** tab in **People** also lists what Potluck sent them.

### An email is marked late
<!-- search: late, past due, overdue, missed send day -->

It needed approval and its day passed. It's still waiting for you; nothing was lost. Approve it and it goes out at the next 10:30 am send.

### I need to send something today
<!-- search: urgent, send now, today, right away, immediately -->

The Outbox can't send immediately. Approve before 10:30 am for today. After that, copy the addresses from **People** into your own email's **Bcc** field. See [Send an urgent email to everyone](./admin-common-jobs.md#send-an-urgent-email-to-everyone).

### There's a Couldn't send tab
<!-- search: couldn't send, failed, error sending, bounced, delivery failed -->

Potluck tried 3 times and couldn't send these. Open the tab to see who missed out and why, and reach them another way (phone or your own email). If many emails failed at once, tell the person who looks after Potluck: it's usually a problem with SDC's email account, not the members.

### "That email had already changed"
<!-- search: already changed, conflict, someone else, another admin -->

Another admin approved, edited or deleted the same email first. The Outbox refreshes to show what they did. Check it and carry on.

### "Couldn't approve the email" or "Couldn't save your edits"
<!-- search: couldn't approve, couldn't save, offline, error, try again -->

Your connection dropped. The email goes back to how it was, and your edits stay on screen. Select **Try again** once you're back online.

## Related guides

:::related
- [Automatic emails](./admin-automatic-emails.md) — This is where every Outbox email comes from.
- [Cover for someone who's away](./admin-common-jobs.md#cover-for-someone-whos-away) — Make sure emails waiting for review still get approved.
- [Choose your email alerts](./admin-settings.md#choose-your-email-alerts) — Get an email when something is waiting for you.
:::
