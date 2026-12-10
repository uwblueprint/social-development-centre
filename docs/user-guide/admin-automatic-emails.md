# Automatic emails

An automatic email sends itself when something happens: someone joins, refers a friend, gets a tag, cancels, or a date arrives. You write it once and Potluck sends it to each person at the right time. Select **Automatic emails** in the sidebar to open it.

![The Automatic emails list, grouped by when each email sends](img/admin-automatic-emails/overview.png "The list groups automatic emails by what starts them and how long after.")

The list has three tabs: **Published** (sending), **Drafts** (not sending yet) and **Trash**. Every email a published automatic email creates goes through the [Outbox](./admin-outbox.md) first.

:::dev
- **Screen:** `src/app/admin/automatic-emails/_components/AutomaticEmails.tsx` (list `EmailList.tsx`, editor `EmailEditor.tsx`); real data mapped in `_real.ts`
- **Data:** `listAutomaticEmails`, `listTagOptions`, `getFallbacks` in `src/features/automatic-emails/queries.ts` (table `automatic_emails`)
- **URL state:** `?email=<id>` opens the editor; `/admin/automatic-emails/<id>` redirects to it
- **More:** `docs/backend/automatic-emails.md`, `docs/backend/email-editor.md`
:::

## Write a new automatic email
<!-- search: new email, create email, welcome email, set up email, template, drip, sequence -->

1. Select **New automatic email** at the top right.
2. Give it a **Title** (only admins see it) and a short **Description** of what it's for.
3. Under **When it sends**, pick what starts it in **Starts when**, then when it goes in **Then send**: **Within 24 hours** or **After a delay** (like 3 days, 2 weeks or 11 months).
4. Under **Who gets it**, choose who it's for (see below). Leave it empty for every member.
5. Under **What it says**, write the **Subject** and the message. Use **Personalize** in the toolbar to add the person's first name or their community survey link.
6. Select **Preview** to see it as a member will. From there you can [send a test to yourself](#send-a-test-to-yourself).

Potluck saves as you type; **Saved as a draft** shows at the top. It stays a draft until you [publish it](#publish-an-email).

![A new automatic email, with Who gets it, When it sends and What it says](img/admin-automatic-emails/write-a-new-automatic-email.png "This is a new automatic email. It saves as you type.")

### What can start an email
<!-- search: trigger, starts when, joins, referral, tag added, set date, cancels, when does it send -->

| Starts when | It's for | Example |
|---|---|---|
| **a member joins (any way)** | It goes to everyone who joins online or is added by an admin. | Use it for a welcome email. |
| **a member joins without a referral** / **through a referral** | It goes to only one kind of new member. | Thank people who came through a friend. |
| **a member refers someone** | It goes to the member who sent the invite. | "Thanks for spreading the word." |
| **a member's referral joins** | It goes to the member whose friend joined. | "Your friend Tara just joined!" |
| **a tag is added to a member** | It goes to anyone who gets that tag from now on. | Send a thank-you when you tag someone **Leadership donor**. |
| **a set date** | It goes to every member who matches, on that date. | Use it for the AGM notice. |
| **a member cancels** | It goes to people whose membership has just ended. | Use it for a goodbye email. |

> **Good to know:** People you import from a spreadsheet don't trigger "joins" emails. People you add one at a time do.

:::dev
- **Actions:** `createAutomaticEmail` → RPC `create_automatic_email` (on the first change); `saveAutomaticEmail` → `save_automatic_email` (autosave)
- **Triggers:** `automatic_emails.trigger` (`supabase/migrations/20261111000000_automatic_emails.sql`), set date `20261128000300_automatic_email_date_trigger.sql`, cancel `20261201000100_cancellation_trigger.sql`
- **Delay limits:** 365 days, 52 weeks, 24 months or 5 years
- **Personal text:** backup text when a value is missing (first name → "there") via `setEmailFallback` → `set_email_fallback`
:::

## Choose who gets an email
<!-- search: who gets it, audience, send to, must have, exclude, join date, segment, tags, tier, by tier, gifted membership, filter recipients, examples -->

Under **Who gets it**:

- **Send to:** The email goes to people with *at least one* of these tags.
- **Must have:** The email goes to people with *every one* of these tags.
- **Exclude:** The email goes to people with *none* of these tags. **Exclude always wins.**
- **Join date:** The email goes only to people who joined before, after or between the dates you pick.

**Send to** and **Exclude** also take tiers. See [Send an email to some tiers only](#send-an-email-to-some-tiers-only).

Leave everything empty to send to every member. Rows combine: someone must pass every row you fill in.

![The Who gets it section, with Send to, Must have, Exclude and Join date](img/admin-automatic-emails/choose-who-gets-an-email.png "This is the Who gets it section. Add tags to a row, or add a Must have, Exclude or Join date row.")

### Examples
<!-- search: example, worked example, who gets it example, send to vs must have, exclude example -->

Say you have four members:

| Member | Tags |
|---|---|
| Ana | Volunteer |
| Ben | Volunteer, Board |
| Cara | Board, Do not contact |
| Dev | (no tags) |

| If you set… | Who gets it | Why |
|---|---|---|
| Nothing | Ana, Ben, Cara, Dev | Empty means every member. |
| **Send to:** Volunteer, Board | Ana, Ben, Cara | Each has at least one of the two tags. |
| **Must have:** Volunteer, Board | Ben | Only Ben has both. |
| **Send to:** Volunteer, Board · **Exclude:** Do not contact | Ana, Ben | Cara has a Board tag, but Exclude wins. |
| **Send to:** Board · **Join date:** after 1 Jan 2026 | Board members who joined after 1 Jan 2026 | Both rows must be true. |

### Send an email to some tiers only
<!-- search: tier, tiers, by tier, exclude tier, skip a tier, gifted membership, gifted, supporters, membership level, only one tier -->

Use this to write to the people on one tier, or to leave a tier out.

1. Under **Who gets it**, select the **Send to** box (or add an **Exclude** row).
2. Scroll past the tags to **Tiers**, or type the tier's name.
3. Pick one or more tiers. They show beside the tags, with their own icon.

![The Send to list open, with tags first and then Tiers: Friend, Supporter, Sustainer, Champion and Gifted membership](img/admin-automatic-emails/send-an-email-to-some-tiers-only.png "Tiers come after the tags in the Send to list. Gifted membership is the last one.")

- **A tier in Send to:** the email goes only to people on one of those tiers. If **Send to** also has tags, they need one of the tiers *and* one of the tags.
- **A tier in Exclude:** people on that tier don't get the email. Exclude always wins.
- **Gifted membership** is in the same list. It means people who paid for a gifted membership when they joined, whatever tier they're on.
- **People with no tier**, like someone you added by hand with no payment recorded, never match a tier in **Send to**, and are never left out by a tier in **Exclude**.

A tier can be in **Send to** or **Exclude**, not both: picking it in one takes it out of the other. **Must have** takes tags only.

For example, to thank people who support gifted memberships with their own welcome email:

| Email | Send to | Exclude | Who gets it |
|---|---|---|---|
| Welcome, and thank you for the gift | **Gifted membership** | | New members who paid for a gifted membership |
| Welcome to SDC | | **Gifted membership** | Every other new member, including people with no tier |

**Common mistakes**

- **Using Must have when you mean Send to.** "Volunteers and board members" usually means *either*: use **Send to**.
- **Forgetting Exclude.** Add your **Do not contact** tag (or similar) to **Exclude** on every email.
- **Expecting it to reach people who already joined.** A "joins" email only reaches people who join *after* you publish it. For everyone already in Potluck, use **a set date**.

The number beside **Who gets it** (like **2 members will get this**) shows who is lined up for a published email. It only shows when someone qualifies. Select it to see who.

:::dev
- **Stored in** `automatic_emails.conditions` (`only` = Send to, `require` = Must have, `never` = Exclude, `joined`, `tiers` = tiers in Send to, `not_tiers` = tiers in Exclude); checked by `automatic_email_matches()` in `prepare_due_sends` / `outbox_upcoming`. Only members match
- **Tiers:** stored as tier ids and read from `memberships.tier_id` (`supabase/migrations/20261208000100_automatic_email_tiers.sql`); `"gifted"` stands for Gifted membership (a `payments` row of kind `gift` above zero; `src/features/tiers/gifted.ts`). An email that starts when a member cancels uses the tier of the membership they cancelled
- **Tag emails:** the starting tag is ignored in its own lists
- **Count:** published emails only; drafts show no count
- **More:** `docs/backend/automatic-emails.md`
:::

## Send a test to yourself
<!-- search: test email, send test, try it, my inbox, check before publishing -->

1. Open the automatic email and select **Preview**.
2. Select **Send test to my inbox**.

The test goes only to the email address you sign in with, never to members. Its subject starts with **[Test]**. The unsubscribe, cancel, refer and survey links in a test don't work, because the test isn't for a real person.

You can send 10 tests an hour. After that you see **Something went wrong. Try again.** until the hour has passed.

:::dev
- **Action:** `sendAutomaticEmailTest` in `src/features/automatic-emails/actions.ts` → `sendTestEmail` (`src/features/automatic-emails/testSend.ts`); the saved email is sent, so the latest edits are saved first
- **Limit:** RPC `automatic_email_test_allowed` (`supabase/migrations/20261202002110_automatic_email_test_sends.sql`)
:::

## Review emails before they send
<!-- search: wait for approval, review mode, approve first, check before sending, personal touch -->

Tick **Wait for approval before sending** at the bottom of the email. Each person's email then waits in the [Outbox](./admin-outbox.md) under **For review** until someone approves it. Use it for emails you want to personalise, like a thank-you to a major donor. Leave it off for emails you trust, like a welcome email.

> **Heads up:** An email waiting for approval never sends by itself. If nobody approves it, it shows as late. Turn on the **Email waiting for review** alert in [Settings](./admin-settings.md#choose-your-email-alerts) so someone is told.

:::dev
- **Field:** `automatic_emails.mode = 'review'`; bell item "N emails are waiting for your review"
:::

## Send a required notice to everyone
<!-- search: unsubscribed, agm notice, legal notice, required, mandatory, bylaws, also send to unsubscribed -->

Some notices, like the AGM notice, must reach every member, even people who unsubscribed. Tick **Also send to unsubscribed members** for those emails only. See [Get ready for the AGM](./admin-common-jobs.md#get-ready-for-the-agm).

:::dev
- **Field:** `automatic_emails.send_to_unsubscribed` (`supabase/migrations/20261121000200_send_to_unsubscribed.sql`)
:::

## Publish an email
<!-- search: publish, go live, turn on, activate, start sending -->

1. Open the draft and select **Publish**.
2. Check when it sends and the **Who gets it** sentence, then select **Publish**.

It moves to **Published** and works from now on. If something's missing, like a subject or the tag for a tag email, hover over **Publish** to see what to fix.

:::dev
- **Action:** `publishAutomaticEmail` → RPC `publish_automatic_email` (checks subject, body, tag for tag triggers, delay limits)
:::

## Change a published email
<!-- search: edit published, change email, update text, fix typo, unpublish -->

Published emails are read-only, so a half-finished change never goes out.

1. Open it and select **Unpublish to edit**, then **Unpublish**. Sending stops while it's unpublished.
2. Make your changes. They save as you type.
3. Select **Publish** again.

Emails already in the Outbox pick up the change. Unpublishing undoes any edits or approvals made to them in the Outbox; the confirmation says how many.

![A published email, with Unpublish to edit at the bottom](img/admin-automatic-emails/change-a-published-email.png "A published email is read-only until you unpublish it.")

> **Heads up:** While an email is unpublished, nobody new gets it. Republish soon after you're done.

:::dev
- **Action:** `unpublishAutomaticEmail` → RPC `unpublish_automatic_email`
:::

## Copy or delete an email
<!-- search: duplicate, copy, delete email, trash, remove automatic email -->

From the list, select **More actions** (⋯) beside an email:

- **Duplicate** makes a copy as a draft.
- **Move to trash** stops it and moves it to **Trash**. A draft that was never published says **Discard** instead. Select **Undo** within a few seconds if you didn't mean to.

![The More actions menu beside an automatic email](img/admin-automatic-emails/copy-or-delete-an-email.png "The More actions menu sits beside each email in the list.")

:::dev
- **Actions:** `duplicateAutomaticEmail` → RPC `duplicate_automatic_email`; `trashAutomaticEmail` → `trash_automatic_email` after the 5-second Undo (keepalive via `src/app/api/automatic-emails/trash/route.ts`)
:::

## Troubleshooting

### Someone who should have got this email didn't
<!-- search: didn't get, not received, missing email, why not, should have got -->

1. Check they match **Who gets it**: compare their tags and tier with the rows, and remember **Exclude** wins. Someone with no tier never matches a tier in **Send to**.
2. Check the timing: the email only reaches people whose trigger happened *after* it was published.
3. Check they're subscribed, unless the email is a required notice.
4. Look in the [Outbox](./admin-outbox.md#someone-didnt-get-an-email): it may be waiting for review.

### Publish is greyed out
<!-- search: can't publish, publish disabled, greyed out, won't publish -->

Hover over it to see what's missing. It's usually a title, a subject, a message, the tag for a tag email, or a delay that's too long.

### "Not saved"
<!-- search: not saved, couldn't save, retry, lost changes -->

Your connection dropped. Your text stays on screen. Select **Retry** once you're back online. If you leave while it says **Not saved**, Potluck asks first.

### The personal text shows "there" instead of a name
<!-- search: first name missing, there, personalize, blank name -->

That person has no first name in Potluck, so the backup text is used. Change the backup text when you insert the first name.

### Can I send a test to myself?
<!-- search: test email, send test, preview email -->

Yes. Select **Preview**, then **Send test to my inbox**. See [Send a test to yourself](#send-a-test-to-yourself).

## Related guides

:::related
- [Outbox](./admin-outbox.md) — This is where each person's email waits before it sends.
- [Remind members to renew](./admin-common-jobs.md#remind-members-to-renew) — This uses two emails, one for online payers and one for cash payers.
- [Tags](./admin-tags.md) — These are the tags you choose from in Who gets it.
- [Change the email footer](./admin-settings.md#change-the-email-footer) — This is the text at the bottom of every email.
:::
