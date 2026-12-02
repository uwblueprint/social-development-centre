# Outbox

The **Outbox** shows every email that's about to go out, so you can check it first. Emails go out once a day, at about 10:30 am. Select **Outbox** in the sidebar to open it.

![The Outbox: emails waiting for review on the left, and a calendar of upcoming emails on the right](img/admin-outbox/overview.png)

## How emails get to the Outbox

You don't write emails here. They come from [automatic emails](./admin-automatic-emails.md): when something happens (like someone joining), Potluck waits the time you set, then puts that person's email in the Outbox. If the automatic email is set to wait for approval, it stays in **For review** until you approve it.

![How an email is sent: something happens, Potluck waits the time you set, the email waits in the Outbox for your review if needed, then sends at about 10:30 am](img/diagrams/automatic-email-journey.svg)

:::dev
- **Queue:** `email_sends` rows made by `prepare_due_sends`; upcoming list from RPC `outbox_upcoming`, failures from `outbox_not_sent` (`supabase/migrations/20261119000000_outbox.sql`)
- **Daily run:** `src/app/api/automatic-emails/run/route.ts`: `start_email_run` → `prepare_due_sends` → send (`src/features/automatic-emails/sender.ts`) → `record_send_result` → `finish_email_run`. Vercel cron at 14:30 and 15:30 UTC (`vercel.json`), so it's 10:30 am Toronto time in winter and summer
- **Run by hand (staging only):** `GET /api/automatic-emails/run?force=1` with the `CRON_SECRET` bearer token
- **More:** `docs/backend/outbox.md`, `docs/backend/emails-engine.md`
:::

## Review and approve an email

1. Under **For review**, select an email. It opens on the right, exactly as the person will see it.
2. Read it. Under **Why this email**, you can see why this person is getting it.
3. Select **Approve**.

The email is scheduled for the next 10:30 am send. A message at the bottom of the screen confirms it, with an **Undo** button for a few seconds if you change your mind.

![An email open for review, with the Approve button](img/admin-outbox/review-and-approve-an-email.png)

> **Good to know:** An email waiting for review never sends by itself. If its day passes, it's marked as late (for example, **2 days late**) and goes out the morning after you approve it.

:::dev
- **Screen:** `src/app/admin/outbox/_components/OutboxPage.tsx`, email view `EmailView.tsx`, reasons in `MemberPanel.tsx` (`whyLines` in `src/features/automatic-emails/why.ts`)
- **Save:** held in the browser for 9 seconds for Undo (`HOLD_FOR` in `src/features/outbox/commit.ts`), then `POST /api/outbox/commit` (`src/app/api/outbox/commit/route.ts`) → RPC `approve_sends`
- **URL state:** `?tab=review|all|failed`
- **Conflict:** if the email already changed (another admin), the message reads "That email had already changed. The Outbox is up to date now."
:::

## Approve many emails at once

1. Tick the box beside each email you want. To pick every email in the list, select **Select all** in the bar at the bottom.
2. Select **Approve** in the bar at the bottom (it shows how many, like **Approve 3**).
3. Check the list and confirm.

![The bar at the bottom, with the emails you ticked ready to approve](img/admin-outbox/approve-many-emails-at-once.png)

:::dev
- **Screen:** `src/app/admin/outbox/_components/SelectionBar.tsx`, confirm `BulkDialog.tsx`
- **Shortcuts:** **A** approves, **Shift+A** selects all, **Delete** deletes the selection
- **Save:** same commit route, sent in chunks (`keepaliveChunks` in `src/features/outbox/commit.ts`)
:::

## Change one person's email

Use this to add a personal line for one person. The change only affects this one email.

1. Open the email and select **Edit email**.
2. Change the subject or the message.
3. Select **Save edits**.

The email is marked as edited. It keeps your text even if someone later changes the automatic email it came from. To undo your changes, open it again and select **Reset to original template**.

![An email open for editing, with Save edits at the top](img/admin-outbox/change-one-persons-email.png)

:::dev
- **Action:** commit route → RPC `edit_send` (stores the edited subject and body on the `email_sends` row and stops following the template)
- **Error 55000:** the send left the Outbox (sent, deleted, or its automatic email was unpublished) before the edit landed
- **Known:** formatting in the subject is dropped on save
:::

## Stop one email from going out

1. Open the email.
2. Select **Delete email**, then confirm.

Only this person's email is removed. The automatic email keeps working for everyone else. Select **Undo** in the message at the bottom if you didn't mean to.

:::dev
- **Action:** commit route → RPC `remove_sends`
- **To stop the whole email for everyone:** unpublish it in Automatic emails (`unpublish_automatic_email`)
:::

## Find emails that couldn't send

If an email couldn't be sent after 3 tries, a **Couldn't send** tab appears with a red number. Open it to see who missed out and why, so you can follow up another way (for example, by phone).

> **Good to know:** If someone's email address no longer works, the bounce lands in the SDC inbox, not in Potluck. Unsubscribe that person in **People** so Potluck stops trying.

:::dev
- **Data:** RPC `outbox_not_sent`; failure reasons from `record_send_result`
- **Bell:** "N emails couldn't send" from `refresh_outbox_notifications`
- **Known:** Gmail SMTP doesn't report bounces; Resend is off (`docs/launch/backend-needed.md`)
:::

## Common questions

**When do emails actually go out?**
Once a day, at about 10:30 am. An email you approve after that goes out the next morning.

**Why is an email marked late?**
It needed your approval and its day has passed. It's still waiting for you; approve it and it sends the next morning.

**I changed an automatic email. Will emails already in the Outbox change too?**
Yes, unless you edited that person's email yourself. Edited emails keep your text.

**Someone else is looking at the Outbox too. Can we both work in it?**
Yes. If you both act on the same email, the second person sees a message and the list refreshes.

## Related guides

- [Automatic emails](./admin-automatic-emails.md)
- [People](./admin-people.md)
- [Choose your email alerts](./admin-settings.md#choose-your-email-alerts)
