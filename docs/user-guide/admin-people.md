# People

**People** lists everyone in SDC's community: members who joined online, people you added by hand and people who cancelled. Use it to look someone up, keep notes, tag people into groups, and act when someone asks to unsubscribe, cancel or be removed. Select **People** at the top of the sidebar to open it.

![The People list: a search box and filters at the top, then one line per person with their email, tags and lifetime contribution](img/admin-people/overview.png "This is the People list. Select a name to open that person's details.")

## Parts of the page
<!-- search: columns, list, filters, panel, what is, lifetime contribution, tier column -->

| Part | What it's for | Good to know |
|---|---|---|
| Search box | Finds people by name, email or tag as you type. | It searches the whole list, not only the page you're on. |
| **Tags**, **Joined**, **Membership**, **Tier** filters | Narrow the list to a group, like everyone tagged Volunteer or everyone who cancelled. | **Membership** has **Subscribed**, **Unsubscribed** and **Cancelled**. Filters combine: Volunteer *and* Cancelled shows cancelled volunteers. |
| **More filters** | These are the filters people use less often. | |
| Copy and download buttons (top right) | Copy everyone's email address, or download the list as a spreadsheet. | Both use the list as filtered. |
| **Add person** and its arrow | Add one person, or (from the arrow) import a spreadsheet or make a signup link. | |
| The list | It shows one line per person: name, email, tags and **Lifetime contribution** (everything they've paid online). | Add or hide columns, like **Joined** or **Tier**, with **Show columns** at the right end of the headings. Your choice is remembered on this computer. |
| The person's panel | It opens when you select a name and shows their details, tags, note, activity and payments. | See [See someone's details](#see-someones-details). |

:::dev
- **Screen:** `src/app/admin/people/MemberDirectory.tsx` (list, search, filters); page `src/app/admin/people/page.tsx`
- **URL state:** `?q=`, `?tags=`, `?tier=`, sort and page; keys in `src/app/admin/people/listKeys.ts`, quick filters in `quickFilters.ts`
- **Data:** `listDirectory()` and `listDirectoryTags()` in `src/features/members/queries.ts` (tables `people`, `memberships`, `membership_cancellations`, `member_tags`, `tags`, `payments`, `referrals`, `tiers`; read in pages of 1,000). Shapes mapped in `src/app/admin/people/real.ts`
- **Lifetime contribution** = sum of `payments.amount_cents` where `kind = 'payment'`
- **More:** `docs/backend/member-directory.md`, `docs/launch/backend-needed.md`
:::

## Find someone
<!-- search: look up, search, filter, find a member, where is, missing person, list by tag, who has -->

1. Type part of a name, an email or a tag in the search box at the top.
2. To narrow the list, use the filters beside it: **Tags**, **Joined**, **Membership** and **Tier**.
3. To sort, select a column name, like **Name** or **Lifetime contribution**. Select it again to reverse the order.

The number beside **People** shows how many match.

![The Tags filter open, with tags to pick from](img/admin-people/find-someone.png "This is the Tags filter. Pick one or more tags, then Apply.")

> **Tip:** Your search, filters and sort are saved in the page address. Bookmark it, or send it to another admin, and they'll see the same list.

:::dev
- **Filtering and sorting:** in the browser, on the loaded list
- **Quick search words:** "subscribed", "unsubscribed", "cancelled", `tier:` in the search box (`src/app/admin/people/quickFilters.ts`)
:::

## See someone's details
<!-- search: profile, panel, member details, history, activity, what happened, payments tab, emails tab -->

Select a person's name to open their panel. It has these parts:

- The top shows their email (select it to copy), lifetime contribution and tier. Lifetime contribution adds up every online payment they've ever made, across every membership, minus any money taken back.
- **Tags** and **Note** show their tags and your team's note about them. Members never see either.
- **Activity** lists everything that's happened with them, newest first. Search it with the box at the top.
- **Emails** lists the emails Potluck has sent them or will send them.
- **Payments** lists every payment, newest first.

Close it with **×** or **Esc**. Press **J** or **K** to move to the next or previous person.

![A person's panel, with their tags, note and activity](img/admin-people/see-someones-details.png "This is a person's panel. Activity is newest first.")

### What each Activity line means
<!-- search: activity, timeline, history, log, joined, referred, bounced, unsubscribed, tagged, chargeback -->

| Line | What it means |
|---|---|
| **Joined** | They became a member (online, added by an admin, or imported). |
| **Joined through a referral from {name}** | They joined from a member's invite link. |
| **Referred {friend}** | They invited a friend from the "Invite a friend" link in an email. |
| **{friend} joined from their invite** | A friend they invited became a member. |
| An email's subject, like **Welcome to SDC** | Potluck sent them that email. A label shows if it hasn't gone yet: **Scheduled**, **Waiting for review** or **Not sent**. |
| **Tagged {tags}** / **Removed tag {tag}** | An admin changed their tags. "By {name}" says who. |
| **Unsubscribed from emails** | They stopped getting emails. The line under it says how: **From an email's unsubscribe link**, **By an admin**, **Marked an email as spam** or **Imported from another tool**. |
| **Resubscribed** | They started getting emails again. |
| **An email bounced** | An email couldn't be delivered to their address. Check it's spelled right. |
| **Cancelled membership** | Their membership ended, by them or by an admin. |
| **Paid ${amount}** | They made a payment, and the line shows how they paid and the tier. |
| **Chargeback of ${amount}** | Their bank took a payment back. |

:::dev
- **Screen:** `src/app/admin/people/MemberSheet.tsx`; opens with `?person=<id>` (Back closes it)
- **Action:** `loadPerson(id)` in `src/features/members/actions.ts` → `getMember` (views `member_timeline`, `member_email_history`, `member_notes`, `referrals`) + `listPayments(id)`
- **Activity mapping:** `toActivity` / `activityOf` in `src/app/admin/people/real.ts` (tag rows by one admin within 2 minutes merge into one line; `tier_chosen` and `bounce_cleared` aren't shown); payment lines in `MemberSheet.tsx`
- **Hidden in production:** the Community survey tab (`docs/launch/backend-needed.md`)
:::

## Add a person
<!-- search: add member, new person, manual, cash, e-transfer, in person, create contact -->

Use this for someone who joined in person or paid by cash or e-transfer.

1. Select **Add person** at the top right.
2. Fill in **First name**, **Last name** and **Email**.
3. If you like, pick or type **Tags** for them, like **Paid cash**.
4. Select **Add person**.

They're added and their panel opens. Their welcome emails start, so check the **Outbox** if you want to review them first.


:::demo add-person
Select Add person, fill in their name and email, then select Add person. They appear at the top of People.
:::

![The Add person form](img/admin-people/add-a-person.png "This is the Add person form.")

**If something goes wrong**

- **An error on the email:** that address is already in Potluck, or it can't receive email (for example, it's missing the part after @). Search for it instead.
- **A two-word first name, like Mary Ann,** may be saved as first name "Mary". Check the panel after adding.
- **Recording what they paid** isn't available yet. Keep your own record of cash payments for now.

:::dev
- **Action:** `addPerson(first, last, email)` in `src/features/members/actions.ts` → RPC `add_member` (join emails on), then `create_tag` / `tag_members` for tags picked
- **Database:** `people`, `memberships`; logs `member_timeline`; queues `email_sends` for published "joins" emails; notifies admins (`notify_admins`)
- **Errors:** duplicate email (case-insensitive) or an address that can't be emailed (`supabase/migrations/20261202000500_usable_email.sql`)
- **Hidden in production:** Tier and First payment fields (`docs/launch/backend-needed.md`)
:::

## Import people from a spreadsheet
<!-- search: import, upload, csv, excel, bulk add, sign-up sheet, mailchimp, list, many people -->

Turn a sign-up sheet into people in Potluck, up to 1,000 at a time.

1. Select the arrow beside **Add person**, then **Import from a spreadsheet**.
2. Select **Download a template** and fill it in: one person per line, with first name, last name, email and any tags.
3. Upload your filled-in spreadsheet and select **Continue**.
4. If Potluck asks, match each column to the right field, then select **Continue**.
5. Check the list, then select **Add 12 people** (the number is how many will be added).

People are added with today's join date. Imported people **don't** get the welcome emails. Anyone already in Potluck is skipped, but gets the tags from your file.

![The import window, with its four steps](img/admin-people/import-people-from-a-spreadsheet.png "Importing a spreadsheet takes four steps: download the template, upload, match columns and review.")

**If something goes wrong**

- **Some lines are listed as problems:** they have no email or an email that isn't valid. The good lines still import; fix the others and import them again.
- **Over 1,000 lines:** split the file and import each part.
- **The Tags column has no dropdown:** type tag names exactly as they appear on the **Tags** page. A new name makes a new tag.

:::dev
- **Screen:** `src/app/admin/people/ImportMembersDialog.tsx`; CSV parsing in `src/app/admin/people/csv.ts`
- **Action:** `importPeople(rows, tagUpdates)` in `src/features/members/actions.ts` → RPC `add_members` (join emails off), then `create_tag` + `tag_members` per tag
- **Partial failure:** if tagging fails after people are added, the people stay and a failed-save message shows
:::

## Tag people
<!-- search: tag, label, group, segment, add tag, bulk tag, many people, select all -->

Tags group people, like **Volunteer** or **Board**. Automatic emails use them to decide who gets what.

**One person:** open their panel, select **Add a tag** (or **Edit tags**), pick a tag or type a new name and press **Enter**, then select **Save tags** or close the panel.

**Many people:** tick the box beside each person (or the box at the top for everyone in the list), select the tag button in the bar at the bottom, and pick tags to add or remove.

![The bar at the bottom of the list, for tagging or emailing the people you ticked](img/admin-people/tag-people.png "Tick people, then use the bar at the bottom.")

> **Good to know:** Adding a tag can start an automatic email, if one starts when that tag is added. Check the **Outbox** after tagging a big group.

:::dev
- **Actions:** `createTag` → `create_tag`, `tagMembers` → `tag_members`, `untagMembers` → `untag_members` (`src/features/members/actions.ts`)
- **Behaviour:** panel tagging is one session; only the net change is saved when it ends. Bulk actions go in batches of 200
:::

## Write a note about someone
<!-- search: note, notes, comment, remember, context, call log -->

The note is shared with every admin. Use it for things like "Prefers phone calls".

1. Open their panel and select **Add note** (or **Edit note**).
2. Type and select **Save note**.

To remove a note, delete all its text and save. If two admins edit at the same time, the last save wins.

:::dev
- **Actions:** `addNote` / `editNote` / `deleteNote` → RPCs `add_note`, `edit_note`, `delete_note`
- **Database:** `member_notes`, revisions in `member_note_revisions`; the panel shows the latest note only
:::

## Copy emails or download a spreadsheet
<!-- search: export, download, csv, excel, copy emails, bcc, mailing list, report, voting list -->

- **Copy every email in the list:** select the copy button at the top right, then paste into the **Bcc** field of your email.
- **Download a spreadsheet:** select the download button beside it. It opens in Excel or Google Sheets and includes tier, subscribed and cancelled date.

Both use the list as filtered. To copy or download only some people, tick them first and use the buttons in the bar at the bottom.

:::dev
- **In the browser only:** `copyEmails` / `exportCsv` in `MemberDirectory.tsx`; CSV via `src/app/admin/people/csv.ts` (BOM; text starting with `=`, `+`, `-`, `@` gets a leading apostrophe so Excel doesn't run it)
:::

## Unsubscribe someone who asks
<!-- search: unsubscribe, stop emails, opt out, remove from list, no more emails, phone request -->

If someone asks you to stop emailing them:

1. Open their panel.
2. Select **More actions** (⋯), then **Unsubscribe from emails**, then **Unsubscribe**.

They stop getting emails and their upcoming emails leave the **Outbox**. They stay a member and keep their vote. Required notices, like the AGM notice, still reach them if that email is set to.

![The More actions menu in a person's panel](img/admin-people/unsubscribe-someone-who-asks.png "The More actions menu sits in a person's panel.")

:::dev
- **Action:** `unsubscribeMembers(ids)` → RPC `unsubscribe_member` per person
- **Database:** sets `people.unsubscribed_at`; logs "By an admin"; `outbox_upcoming` drops their sends unless the email has `send_to_unsubscribed`
:::

## Cancel someone's membership
<!-- search: cancel, end membership, quit, leave, stop paying, stop paypal, refund -->

1. Open their panel.
2. Select **More actions** (⋯), then **Cancel membership**, then confirm.

Their membership and vote end right away, and PayPal stops charging them. There's no refund. They stay in **People** marked **Cancelled**, with all their history, and can join again later (which starts a new year). If they join again with the same email, they stay the same person in Potluck. Their tags, note and payments carry over, and Activity shows the cancellation followed by the new join. They aren't told, so let them know yourself.

To cancel several people, tick them and use **More actions** (⋯) in the bar at the bottom.

:::dev
- **Action:** `cancelMemberships(ids)`: live PayPal subscriptions → `cancelMemberSubscription` (PayPal cancel, then RPC `end_paid_membership`), then RPC `cancel_memberships`
- **Database:** `membership_cancellations` (`supabase/migrations/20261129000000_cancel_membership.sql`)
- **Side effects:** starts "a member cancels" automatic emails; an admin's own cancel doesn't notify admins
:::

## Delete someone who asks to be forgotten
<!-- search: delete, remove, erase, forget me, privacy, gdpr, data removal -->

> **Heads up:** Deleting can't be undone. Their tags, notes and activity are deleted for good.

1. Open their panel and select **Delete person** (the bin).
2. Type **I understand** in the box.
3. Select **Delete person**.

They leave the list and get no more emails. Their payments stay in **Payments** and show as coming from a deleted person. If they pay through PayPal, their payments stop first.

![The delete confirmation, asking you to type I understand](img/admin-people/delete-someone-who-asks-to-be-forgotten.png "Deleting needs you to type I understand.")

:::diagram person-states
This diagram shows what unsubscribe, cancel and delete each do. Only a delete can't be undone.
:::

:::dev
- **Action:** `deletePeople(ids)`: live or pending PayPal subscriptions → `cancelMemberSubscription` first, then RPC `delete_people` (`supabase/migrations/20261202000000_delete_people.sql`)
:::

## Troubleshooting

### I can't find someone
<!-- search: missing, not in list, can't find, disappeared, where did they go -->

1. Clear the search box and every filter (a filter can hide them).
2. Search by email instead of name. People sometimes join with a different spelling.
3. If they joined online a minute ago, PayPal may still be confirming. Wait a few minutes and reload.
4. If they're still missing, they were deleted, or never finished paying on PayPal.

### The page won't scroll after closing a window
<!-- search: scroll, stuck, frozen, can't click, page won't move -->

Press **Esc**, then reload the page. Your filters stay, because they're saved in the page address.

### Their lifetime contribution says $0, but they paid
<!-- search: $0, zero, lifetime contribution wrong, paid cash, not showing payment -->

Lifetime contribution only counts online payments. Cash and e-transfer payments can't be recorded yet. If they paid online, check **Payments** for a payment marked **Not linked** and [link it to them](./admin-payments.md#link-a-payment-to-a-person).

### Someone is still getting emails after I unsubscribed them
<!-- search: still getting emails, unsubscribed but emailed -->

Check whether the email is a required notice: automatic emails with **Also send to unsubscribed members** ticked still reach them. Otherwise, look in their **Emails** tab: an email sent before you unsubscribed them may have arrived later in their inbox.

### I need to change someone's name or email
<!-- search: edit, change name, change email, typo, wrong email, update details, edit person -->

Editing someone's name or email isn't available yet. Ask the person who looks after Potluck to correct it for you.

### I need to change someone's tier
<!-- search: change tier, upgrade, downgrade, switch tier, wrong tier -->

Changing someone's tier isn't available yet. Someone who pays through PayPal changes tier by cancelling and joining again on the tier they want.

### An email in their Activity says "Not sent"
<!-- search: not sent, didn't send, email not sent, why not sent -->

That automatic email didn't go to them. Usually they unsubscribed, stopped matching the email's rules (a tag was removed, for example), or someone unpublished the email or removed them from it in the **Outbox**. Potluck doesn't show which reason yet.

### "Saved" didn't stick, or I see "Couldn't save"
<!-- search: couldn't save, error, didn't save, failed, offline -->

Your connection dropped or your sign-in expired. Your change was put back. Reload the page, sign in if asked, and try again.

## Related guides

:::related
- [Unsubscribe, cancel or delete](./admin-common-jobs.md#someone-wants-to-stop-hearing-from-sdc-or-leave) — This shows which one to use when someone asks to be removed.
- [Get ready for the AGM](./admin-common-jobs.md#get-ready-for-the-agm) — Export who can vote.
- [Tags](./admin-tags.md) — Rename, recolour or delete the tags you use here.
- [Link a payment to a person](./admin-payments.md#link-a-payment-to-a-person) — Read this when a payment shows as Not linked.
:::
