# People

**People** lists everyone in SDC's community: members who joined online, people you added by hand and people who cancelled. Use it to look someone up, keep notes, tag people into groups, and act when someone asks to unsubscribe, cancel or be removed. Select **People** at the top of the sidebar to open it. It starts on subscribed people only: to see people who unsubscribed or cancelled, tick **Unsubscribed** or **Cancelled** under **Membership**.

![The People list: a search box and filters at the top, then one line per person with their email, tags and lifetime contribution](img/admin-people/overview.png "This is the People list. Select a name to open that person's details.")

## Parts of the page
<!-- search: columns, list, filters, panel, what is, lifetime contribution, tier column -->

| Part | What it's for | Good to know |
|---|---|---|
| Search box | Finds people by name, email or tag as you type. | It searches the whole list, not only the page you're on. |
| **Tags**, **Joined**, **Membership**, **Tier** filters | Narrow the list to a group, like everyone tagged Volunteer or everyone who cancelled. | **Membership** has **Subscribed**, **Unsubscribed** and **Cancelled**. **Tier** also has **Gifted membership**, for people who paid for one. Filters combine: Volunteer *and* Cancelled shows cancelled volunteers. |
| **More filters** | These are the filters people use less often. | |
| Copy and download buttons (top right) | Copy everyone's email address, or download the list as a spreadsheet. | Both use the list as filtered. |
| **Add person** and its arrow | Add one person, or (from the arrow) import a spreadsheet or make a signup link. | |
| The list | It shows one line per person: name, email, tags and **Lifetime contribution** (everything they've paid, online or recorded by an admin). | Add or hide columns, like **Joined** or **Tier**, with **Show columns** at the right end of the headings. Your choice is remembered on this computer. |
| The person's panel | It opens when you select a name and shows their details, tags, note, activity, payments and survey answers. | See [See someone's details](#see-someones-details). |

:::dev
- **Screen:** `src/app/admin/people/MemberDirectory.tsx` (list, search, filters); page `src/app/admin/people/page.tsx`
- **URL state:** `?q=`, `?tags=`, `?tier=`, sort and page; read and written by `readPeopleParams` / `writePeopleParams` in `src/lib/links.ts`, quick filters in `quickFilters.ts`
- **Data:** `listDirectory()` and `listDirectoryTags()` in `src/features/members/queries.ts` (tables `people`, `memberships`, `membership_cancellations`, `member_tags`, `tags`, `payments`, `referrals`, `tiers`; read in pages of 1,000). Shapes mapped in `src/app/admin/people/real.ts`
- **Lifetime contribution** = sum of the person's `payments.amount_cents`, chargebacks and refunds included (negative)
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
- **Quick search words:** `tag:`, `-tag:`, `membership:`, `tier:`, `joined:` in the search box (`src/app/admin/people/quickFilters.ts`)
:::

## See someone's details
<!-- search: profile, panel, member details, history, activity, what happened, payments tab, emails tab, renews, ends, end date, renewal date, expiry -->

Select a person's name to open their panel. It has these parts:

- The top shows their email (select it to copy), lifetime contribution and tier, with a **Gifted membership** tag if they paid for one.
- Under that, a member has one date. **Renews** is the day PayPal charges them next. **Ends** is the day their membership is paid through: you see it for people who paid by cash, cheque or e-transfer or were added by hand, and when their PayPal payments have stopped or are failing.
- **Tags** and **Note** show their tags and your team's note about them.
- **Activity** lists everything that's happened with them, newest first. Search it with the box at the top.
- **Emails** lists the emails Potluck has sent them or will send them.
- **Payments** lists every payment, newest first. Select **Record payment** there to [record a cash, cheque or e-transfer payment](./admin-payments.md#record-a-cash-cheque-or-e-transfer-payment).
- **Community survey** shows their answers to the [community survey](./admin-community-survey.md). It says **No answers yet** until they answer.

Close it with **×** or **Esc**. Press **J** or **K** to move to the next or previous person.

![A person's panel, with their tags, note and activity](img/admin-people/see-someones-details.png "This is a person's panel. Activity is newest first.")

### What each Activity line means
<!-- search: activity, timeline, history, log, joined, referred, bounced, unsubscribed, tagged, chargeback -->

| Line | What it means |
|---|---|
| **Joined** | They became a member (online, added by an admin, or imported). |
| **Joined through a referral from {name}** | They joined from a member's invite link. |
| **Referred {friend}** | They invited a friend from the "Refer a friend" link in an email. |
| **{friend} joined from their invite** | A friend they invited became a member. |
| An email's subject, like **Welcome to SDC** | Potluck sent them that email. A label shows if it hasn't gone yet: **Scheduled**, **Waiting for review** or **Not sent**. |
| **Tagged {tags}** / **Removed tag {tag}** | An admin changed their tags. "By {name}" says who. |
| **Unsubscribed from emails** | They stopped getting emails. The line under it says how: **From an email's unsubscribe link**, **By an admin**, **Marked an email as spam** or **Imported from another tool**. |
| **Resubscribed** | They started getting emails again. |
| **An email bounced** | An email couldn't be delivered to their address. Check it's spelled right. |
| **Cancelled membership** | Their membership ended: they cancelled, an admin cancelled it, or it [ended on its own](#a-membership-ended-and-nobody-cancelled-it). |
| **Name edited** / **Email edited** | An admin [changed their name or email](#change-someones-name-or-email). The line under it says what it was and who changed it. |
| **Filled in the community survey** / **Answered part of the community survey** | They answered the survey. Select the line to see their answers on the **Community survey** tab. |
| **Paid ${amount}** | They made a payment, and the line shows how they paid and the tier. |
| **Gifted ${amount}** | They paid this much for gifted memberships. |
| **Chargeback of ${amount}** | Their bank took a payment back. |

:::dev
- **Screen:** `src/app/admin/people/MemberSheet.tsx`; opens with `?person=<id>` (Back closes it)
- **Renews / Ends line:** `membershipDateLine` in `src/app/admin/people/data.ts`; `renewsOn` comes from `renewalDay` in `src/features/payments/types.ts` (an `active` subscription's `next_billing_at`), set in `listDirectory` in `src/features/members/queries.ts`; otherwise `memberships.ends_at`
- **Action:** `loadPerson(id)` in `src/features/members/actions.ts` → `getMember` (views `member_timeline`, `member_email_history`, `member_notes`, `referrals`) + `listPayments(id)`
- **Activity mapping:** `toActivity` / `activityOf` / `surveyLines` in `src/app/admin/people/real.ts` (tag rows by one admin within 2 minutes merge into one line; `tier_chosen` and `bounce_cleared` aren't shown); payment lines in `MemberSheet.tsx`
- **Community survey tab:** `listPersonResponses` in `src/features/community-survey/queries.ts`, shown by `PersonSurveyResponses` in `src/features/community-survey/components/ResponseView.tsx`
:::

## Add a person
<!-- search: add member, new person, manual, cash, e-transfer, in person, create contact -->

Use this for someone who joined in person or paid by cash or e-transfer.

1. Select **Add person** at the top right.
2. Fill in **First name**, **Last name** and **Email**.
3. If you like, pick or type **Tags** for them, like **Paid cash**.
4. Select **Add person**.

They're added and their panel opens. Their welcome emails start, so check the **Outbox** if you want to review them first. A message confirms it, with **Undo** for a few seconds. There's no **Undo** once they have a payment, or when you add back someone whose membership had ended.

To record what they paid, select the **Payments** tab in their panel, then **Record payment**. See [Record a cash, cheque or e-transfer payment](./admin-payments.md#record-a-cash-cheque-or-e-transfer-payment).


:::demo add-person
Select Add person, fill in their name and email, then select Add person. They appear at the top of People.
:::

![The Add person form](img/admin-people/add-a-person.png "This is the Add person form.")

**If something goes wrong**

- **This person is already added:** that address is already in Potluck. Search for it instead.
- **An error on the email:** it can't receive email (for example, it's missing the part after @).

:::dev
- **Action:** `addPerson(first, last, email)` in `src/features/members/actions.ts` → RPC `add_member` (join emails on), then `create_tag` / `tag_members` for tags picked
- **Database:** `people`, `memberships`; logs `member_timeline`; queues `email_sends` for published "joins" emails; notifies admins (`notify_admins`)
- **Errors:** duplicate email (case-insensitive) or an address that can't be emailed (`supabase/migrations/20261202000500_usable_email.sql`)
- **Undo:** `removeMember` → RPC `remove_member`, which refuses someone with a payment or an earlier cancelled membership (`supabase/migrations/20261203000310_remove_member_keeps_history.sql`)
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

People are added with today's join date. Imported people **don't** get the welcome emails. Anyone already in Potluck is skipped. To give them the tags from your file, tick **Add their tags to the people already added**.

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

**One person:** open their panel, select **Add tag** (or **Edit tags**), pick a tag or type a new name and press **Enter**, then select **Save tags** or close the panel. While you're editing, drag a tag to change the order their tags show in.

**Many people:** tick the box beside each person (or the box at the top for everyone in the list), select the tag button in the bar at the bottom, and pick tags to add or remove.

![The bar at the bottom of the list, for tagging or emailing the people you ticked](img/admin-people/tag-people.png "Tick people, then use the bar at the bottom.")

> **Good to know:** Adding a tag can start an automatic email, if one starts when that tag is added. Check the **Outbox** after tagging a big group.

:::dev
- **Actions:** `createTag` → `create_tag`, `tagMembers` → `tag_members`, `untagMembers` → `untag_members`, `setMemberTagOrder` for the order (`src/features/members/actions.ts`)
- **Behaviour:** panel tagging is one session; only the net change is saved when it ends. Bulk actions go in batches of 200
:::

## Write a note about someone
<!-- search: note, notes, comment, remember, context, call log -->

The note is shared with every admin. Use it for things like "Prefers phone calls".

1. Open their panel and select **Add note** (or **Edit note**).
2. Type and select **Save note**.

To remove a note, delete all its text and save. If two admins edit at the same time, the last save wins. To see when the note last changed and who changed it, hover over **Edit note**.

:::dev
- **Actions:** `addNote` / `editNote` / `deleteNote` → RPCs `add_note`, `edit_note`, `delete_note`
- **Database:** `member_notes`, revisions in `member_note_revisions`; the panel shows the latest note only
:::

## Change someone's name or email
<!-- search: edit person, change email, new email address, fix name, typo, misspelled, rename, update details, pencil -->

Use this when someone's name is misspelled or they have a new email address.

1. Open their panel and select **Edit person** (the pencil).
2. Change **First name**, **Last name** or **Email**.
3. Select **Save changes**.

A message says **Updated {name}'s details**, with **Undo** for a few seconds. Their **Activity** gets a **Name edited** or **Email edited** line that shows what it was and who changed it.

When you change an email, they stay the same person. Their tags, note, activity, payments and survey answers stay with them, and what Potluck kept under the old address moves to the new one. Emails go to the new address from then on. Someone who unsubscribed stays unsubscribed.

![The Edit person window, with First name, Last name and Email](img/admin-people/change-someones-name-or-email.png "This is the Edit person window. Change the email here when someone has a new address.")

> **Good to know:** Some email changes have no **Undo**, for example when an email to the old address had bounced. Check the new address before you save.

**If something goes wrong**

- **Someone else already uses this email:** that address belongs to another person in Potluck. Search for it in **People**.
- **An admin's email can't be changed here.:** an admin's email is the address they sign in with. To give an admin a new address, [invite them again](./admin-admins.md) with the new one, then remove the old one.
- **Enter an email like name@example.com:** the address can't receive email (for example, it's missing the part after @).
- **Enter a first name:** you changed their name and left the first name empty.
- **Couldn't save. Try again in a moment.:** your connection dropped, or another admin changed this person while you had the window open. Nothing was saved. Open **Edit person** again and check what it shows now.

:::dev
- **Screen:** `EditDetailsDialog` in `src/app/admin/people/dialogs.tsx`, opened from `src/app/admin/people/MemberSheet.tsx`; saved in `src/app/admin/people/MemberDirectory.tsx`
- **Action:** `updatePerson` in `src/features/members/actions.ts` → RPC `update_person` (`supabase/migrations/20261203000400_update_person.sql`); Undo is `undoPersonUpdate` → `undo_person_update`
- **Database:** `people`; each change is a row in `person_edits`; `intake_submissions`, `join_requests` and `page_visits` kept under the old address move to the new one
- **No Undo** (`updated_final`): the edit cleared a bounce, unlinked a sign-in, brought an unsubscribe, moved a join waiting on PayPal, or took an address that already had records
- **Errors:** `email_taken`, `admin_email_locked`, `invalid_email`, `invalid_name`, `changed` (the stored name or email is no longer what the form opened with)
- **Hidden in production:** the Tier field
- **More:** `docs/backend/member-directory.md` ("Edit person")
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

Their membership and vote end right away, and PayPal stops charging them. There's no refund. They stay in **People** marked **Cancelled**, with all their history, and can join again later (which starts a new year). Potluck emails them that their membership is cancelled.

To cancel several people, tick them and use **More actions** (⋯) in the bar at the bottom.

> **Good to know:** A membership also ends on its own 30 days after its end date when nobody is paying for it. See [A membership ended and nobody cancelled it](#a-membership-ended-and-nobody-cancelled-it).

:::dev
- **Action:** `cancelMemberships(ids)`: live PayPal subscriptions → `cancelMemberSubscription` (PayPal cancel, then RPC `end_paid_membership`), then RPC `cancel_memberships`
- **Database:** `membership_cancellations` (`supabase/migrations/20261129000000_cancel_membership.sql`)
- **Side effects:** starts "a member cancels" automatic emails; sends "Your SDC membership is cancelled" (`sendCancellationEmails` in `src/features/cancel-membership/email.ts`) unless one of those emails covers it; an admin's own cancel doesn't notify admins
:::

## Delete someone who asks to be forgotten
<!-- search: delete, remove, erase, forget me, privacy, gdpr, data removal -->

> **Heads up:** Deleting can't be undone. Their tags, notes and activity are deleted for good.

1. Open their panel and select **Delete person** (the bin).
2. Type **I understand** in the box.
3. Select **Delete person**.

They leave the list and get no more emails. Their payments stay in **Payments** and show as coming from a deleted person. If they pay through PayPal, their payments stop first.

Admins can't be deleted: you'll see **{name} is an admin, so they can't be deleted**.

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

1. Clear the search box and every filter (a filter can hide them). Unsubscribed and cancelled people stay hidden until you tick **Unsubscribed** or **Cancelled** under **Membership**.
2. Search by email instead of name. People sometimes join with a different spelling.
3. If they joined online a minute ago, PayPal may still be confirming. Wait a few minutes and reload.
4. If they're still missing, they were deleted, or never finished paying on PayPal.

### A membership ended and nobody cancelled it
<!-- search: expired, expiry, lapsed, ended on its own, cancelled by itself, didn't renew, not renewed, 30 days, paid cash last year, end date -->

A membership lasts a year. When that year is up and nobody is paying for it, Potluck ends the membership on its own 30 days after its end date. This is usually someone who paid by cash, cheque or e-transfer, or was added by hand, and hasn't paid again. To see the date, open their panel and look for the **Ends** line at the top: when nobody is paying, the membership ends 30 days after it.

- **What you see:** they show as **Cancelled** in **People**, with a **Cancelled membership** line in their **Activity**, the same as any cancel. Their history stays.
- **It's silent:** they get no email, you get no notification, and automatic emails that start when **a member cancels** don't send.
- **Who it never happens to:** anyone with a PayPal subscription that isn't cancelled, even one with a payment problem, and anyone part-way through joining online.

To keep someone, [record their payment](./admin-payments.md#record-a-cash-cheque-or-e-transfer-payment) before the 30 days are up: it covers another 12 months. If their membership has already ended, add them again with **Add person** and the same email. They keep their history and start a new year.

:::dev
- **Step:** `expireMemberships` in `src/features/members/expire.ts`, part of the daily run (`src/app/api/automatic-emails/run/route.ts`) → RPC `expire_memberships` (`supabase/migrations/20261203000600_membership_expiry.sql`); at most 200 a run
- **Rule:** `membership_expiry_due` (more than 30 days past `memberships.ends_at`, Toronto dates) and `membership_can_expire` (no subscription in any status but `cancelled`, no join waiting in `join_requests`, not deleted)
- **Writes:** `membership_cancellations` with `source = 'expired'`; no cancellation email, no "a member cancels" automatic email, no notification
- **Turn it off:** `MEMBERSHIP_EXPIRY=off` in the environment
- **More:** `docs/backend/member-directory.md` ("Expiry")
:::

### The page won't scroll after closing a window
<!-- search: scroll, stuck, frozen, can't click, page won't move -->

Press **Esc**, then reload the page. Your filters stay, because they're saved in the page address.

### Their lifetime contribution says $0, but they paid
<!-- search: $0, zero, lifetime contribution wrong, paid cash, not showing payment -->

Lifetime contribution counts online payments and the cash, cheque and e-transfer payments an admin has recorded. If they paid SDC directly, [record the payment](./admin-payments.md#record-a-cash-cheque-or-e-transfer-payment). If they paid online, check **Payments** for a payment marked **Not linked** and [link it to them](./admin-payments.md#link-a-payment-to-a-person).

### Someone is still getting emails after I unsubscribed them
<!-- search: still getting emails, unsubscribed but emailed -->

Check whether the email is a required notice: automatic emails with **Also send to unsubscribed members** ticked still reach them. Otherwise, look in their **Emails** tab: an email sent before you unsubscribed them may have arrived later in their inbox.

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
