# Automatic emails

An automatic email sends itself when something happens: someone joins, refers a friend, gets a tag, cancels, or a date arrives. You write it once and Potluck sends it to each person at the right time. Select **Automatic emails** in the sidebar to open it.

![The Automatic emails list, grouped by when each email sends](img/admin-automatic-emails/overview.png)

The list has three tabs: **Published** (live emails), **Drafts** (not sending yet) and **Trash**. Published emails are grouped by what starts them and how long after.

![How an email is sent: something happens, Potluck waits the time you set, the email waits in the Outbox for your review if needed, then sends at about 10:30 am](img/diagrams/automatic-email-journey.svg)

:::dev
- **Screen:** `src/app/admin/automatic-emails/_components/AutomaticEmails.tsx` (list `EmailList.tsx`, editor `EmailEditor.tsx`); real data mapped in `src/app/admin/automatic-emails/_real.ts`
- **Data:** `listAutomaticEmails`, `listTagOptions`, `getFallbacks` in `src/features/automatic-emails/queries.ts` (table `automatic_emails`)
- **URL state:** `?email=<id>` opens the editor; `/admin/automatic-emails/<id>` redirects to it
- **More:** `docs/backend/automatic-emails.md`, `docs/backend/email-editor.md`
:::

## Write a new automatic email

1. Select **New automatic email** at the top right.
2. Give it a **Title** (only admins see it) and a short **Description** of what it's for.
3. Under **When it sends**, choose what starts it in **Starts when**, then how long after in **Then send** (right away, or after a delay like 3 days or 11 months).
4. Under **Who gets it**, choose who it's for (see [Choose who gets an email](#choose-who-gets-an-email)). Leave it empty to send to every member.
5. Under **What it says**, write the **Subject** and the message. Use **Personalize** in the toolbar to add the person's first name.
6. Select **Preview** to see it as a member will.

Potluck saves as you type; you'll see **Saved** at the top. The email stays a draft until you publish it.

![A new automatic email, with Who gets it, When it sends and What it says](img/admin-automatic-emails/write-a-new-automatic-email.png)

**What can start an email:** a member joins (any way, with a referral, or without one), a member refers someone, a member's referral joins, a tag is added to a member, a set date, or a member cancels.

:::dev
- **Actions:** `createAutomaticEmail` → RPC `create_automatic_email` (on the first change, so an untouched "New" makes nothing); `saveAutomaticEmail` → `save_automatic_email` (autosave)
- **Triggers:** `supabase/migrations/20261111000000_automatic_emails.sql`, set date `20261128000300_automatic_email_date_trigger.sql`, cancel `20261201000100_cancellation_trigger.sql`
- **Delay limits:** 365 days (or the unit's maximum); over the limit can't be published
- **Personal text:** backup text when a value is missing (e.g. first name → "there") via `setEmailFallback` → `set_email_fallback` (table `email_fallbacks`)
:::

## Choose who gets an email

Use tags to decide who gets an email. Under **Who gets it**:

- **Send to:** people with *any* of these tags.
- **Must have:** people with *every* one of these tags.
- **Exclude:** people with *none* of these tags. Exclude always wins.
- **Join date:** only people who joined before, after or between dates you pick.

The line at the top right (for example, **2 members will get this**) shows how many people are currently lined up for a published email. Select it to see who.

![The Who gets it section, with Send to, Must have, Exclude and Join date](img/admin-automatic-emails/choose-who-gets-an-email.png)

> **Tip:** Make a "Do not contact" tag and add it to **Exclude** on your emails. Tag anyone who shouldn't get them.

:::dev
- **Matching:** "Send to" = any (`can have`), "Must have" = all, "Exclude" = none (wins); kinds combine with AND, then the joined-date range. Only members match. Stored in `automatic_emails.conditions` (`only` = Send to, `require` = Must have, `never` = Exclude, `joined`); checked by `automatic_email_matches()` in `prepare_due_sends` / `outbox_upcoming`
- **Count:** `loadEmailOutbox` / `getEmailOutbox` in `src/features/automatic-emails/` (published emails only; drafts show no count)
- **Not available:** sending by tier (use a tag per tier); see `docs/launch/gaps/automatic-emails.md`
:::

## Review emails before they send

Tick **Wait for approval before sending** at the bottom of the email. Each person's email will then wait in the [Outbox](./admin-outbox.md) under **For review** until someone approves it.

Leave it unticked for emails you trust, like a welcome email. They go out on their own.

:::dev
- **Field:** `automatic_emails.mode = 'review'` → sends start as waiting for review in `email_sends`; bell item "N emails are waiting for your review"
:::

## Send a required notice to everyone

Some notices, like the notice of SDC's annual general meeting, must reach every member, even people who unsubscribed. Tick **Also send to unsubscribed members** for those emails only.

> **Heads up:** Only use this for notices SDC is legally required to send. People who unsubscribed asked not to get other emails.

:::dev
- **Field:** `automatic_emails.send_to_unsubscribed` (`supabase/migrations/20261121000200_send_to_unsubscribed.sql`)
:::

## Publish an email

1. Open the draft.
2. Select **Publish**.
3. Check who will get it, then confirm.

It moves to **Published** and starts sending from now on. If something's missing, like a subject or a tag, the **Publish** button tells you what to fix when you hover over it.

:::dev
- **Action:** `publishAutomaticEmail` → RPC `publish_automatic_email` (validates subject, body, tag for tag triggers, delay limits)
- **Effect:** from now on, matching events create `email_sends`; earlier events don't
:::

## Change a published email

Published emails are read-only, so a half-finished change never goes out.

1. Open the email and select **Unpublish to edit**. Sending stops while it's unpublished.
2. Make your changes. They save as you type.
3. Select **Publish** again.

Emails already in the Outbox pick up your changes, unless someone edited that person's email by hand.

![A published email, with Unpublish to edit at the bottom](img/admin-automatic-emails/change-a-published-email.png)

:::dev
- **Action:** `unpublishAutomaticEmail` → RPC `unpublish_automatic_email`; queued `email_sends` stop until republished
- **Edited sends** (`edit_send` in the Outbox) keep their own text; others follow the template
:::

## Copy or delete an email

From the list, select **More actions** (⋯) beside an email:

- **Duplicate** makes a copy as a draft, so you can make a similar email.
- **Move to trash** stops it and moves it to **Trash**. Select **Undo** in the message at the bottom within a few seconds if you didn't mean to.

![The More actions menu beside an automatic email](img/admin-automatic-emails/copy-or-delete-an-email.png)

:::dev
- **Actions:** `duplicateAutomaticEmail` → RPC `duplicate_automatic_email`; `trashAutomaticEmail` → `trash_automatic_email`, sent after the 5-second Undo (with keepalive via `src/app/api/automatic-emails/trash/route.ts`, so closing the tab still trashes it)
- **Effect:** its queued sends are cancelled
:::

## Common questions

**Why didn't someone get an email?**
Check that they match **Who gets it**, that they haven't unsubscribed, and that the email was published before the thing that starts it happened. Then look in the [Outbox](./admin-outbox.md): it may be waiting for review.

**I added a tag to someone. Will they get emails for that tag?**
Yes, if a published email starts when that tag is added, or sends to that tag and their send day is still ahead.

**Can I send a test to myself?**
Not yet. Select **Preview** to see exactly how it will look.

**How do I send a renewal reminder?**
Make an email that starts when a member joins and sends after 11 months.

## Related guides

- [Outbox](./admin-outbox.md)
- [Tags](./admin-tags.md)
- [Change the email footer](./admin-settings.md#change-the-email-footer)
