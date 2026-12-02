# People

**People** lists everyone in SDC's community: members who joined online, people you added by hand and people who cancelled. Select **People** at the top of the sidebar to open it.

![The People list: a search box and filters at the top, then one line per person with their email, tags and lifetime contribution](img/admin-people/overview.png)

## Find someone

1. Type part of a name, an email or a tag in the search box at the top.
2. To narrow the list further, use the filters beside it: **Tags**, **Joined**, **Membership** and **Tier**.
3. To sort, select a column name, like **Name** or **Lifetime contribution**. Select it again to reverse the order.

The number beside **People** shows how many match. To start over, clear the search box and filters.

![The Tags filter open, with tags to pick from](img/admin-people/find-someone.png)

> **Tip:** Your search, filters and sort are saved in the page address. Bookmark it, or copy it to a colleague, and they'll see the same list.

:::dev
- **Screen:** `src/app/admin/people/MemberDirectory.tsx` (list, search, filters); page `src/app/admin/people/page.tsx`
- **URL state:** `?q=`, `?tags=`, `?tier=`, sort and page; keys in `src/app/admin/people/listKeys.ts`, quick filters in `quickFilters.ts`
- **Data:** `listDirectory()` and `listDirectoryTags()` in `src/features/members/queries.ts` (tables `people`, `memberships`, `membership_cancellations`, `member_tags`, `tags`, `payments`, `referrals`, `tiers`; read in pages of 1,000). Shapes mapped in `src/app/admin/people/real.ts`
- **Filtering and sorting:** in the browser, on the loaded list
- **More:** `docs/backend/member-directory.md`, `docs/launch/backend-needed.md`
:::

## See someone's details

Select a person's name to open their panel on the right. It shows:

- Their email (select it to copy it), lifetime contribution and tier.
- Their **Tags** and your team's **Note** about them.
- **Activity**: when they joined, who referred them, emails they got, tags added and more, newest first.
- **Payments**: every payment they've made.

To close the panel, select **Close panel** (×) or press **Esc**. Press **J** or **K** to move to the next or previous person without closing it.

![A person's panel, with their tags, note and activity](img/admin-people/see-someones-details.png)

:::dev
- **Screen:** `src/app/admin/people/MemberSheet.tsx`; opens with `?person=<id>` (Back closes it)
- **Action:** `loadPerson(id)` in `src/features/members/actions.ts` → `getMember` (views `member_timeline`, `member_email_history`, `member_notes`, `referrals`) + `listPayments(id)`
- **Deleted person:** shows "That person isn't on the list anymore" (`src/app/admin/people/SheetStates.tsx`)
:::

## Add a person

Use this for someone who joined in person or paid by cash or e-transfer.

1. Select **Add person** at the top right.
2. Fill in **First name**, **Last name** and **Email**.
3. Optional: pick or type **Tags** for them.
4. Select **Add person**.

They're added and their panel opens. Their welcome emails start, so check the **Outbox** if you want to review them first.

![The Add person form](img/admin-people/add-a-person.png)

If you see an error on the email, that address is already in Potluck, or it can't receive email. Search for it instead.

:::dev
- **Screen:** add dialog in `src/app/admin/people/dialogs.tsx`
- **Action:** `addPerson(first, last, email)` in `src/features/members/actions.ts` → RPC `add_member` (join emails on), then `create_tag` / `tag_members` for tags picked
- **Database:** `people`, `memberships`; logs `member_timeline`; queues `email_sends` for published "joins" emails; notifies admins (`notify_admins`)
- **Errors:** duplicate email (case-insensitive) or an address that can't be emailed (`supabase/migrations/20261202000500_usable_email.sql`) show on the Email field
- **Hidden in production:** Tier and First payment fields (`docs/launch/backend-needed.md`)
:::

## Import people from a spreadsheet

Turn a sign-in sheet from an event into people in Potluck, up to 1,000 at a time.

1. Select the arrow beside **Add person**, then **Import from a spreadsheet**.
2. Select **Download a template** and fill it in: one person per line, with first name, last name, email and any tags.
3. Upload your filled-in spreadsheet and select **Continue**.
4. If Potluck asks, match each column to the right field, then select **Continue**.
5. Check the list, then select **Add 12 people** (the number is how many will be added).

People are added with today's join date. Welcome emails don't go out to imported people. Anyone already in Potluck is skipped, but gets the tags from your file.

![The import window, with its four steps](img/admin-people/import-people-from-a-spreadsheet.png)

If some lines have a problem (no email, or an email that isn't valid), the review step lists them with the reason. The good lines still import.

:::dev
- **Screen:** `src/app/admin/people/ImportMembersDialog.tsx` (steps: template, upload, match columns, review; CSV parsing in `src/app/admin/people/csv.ts`)
- **Action:** `importPeople(rows, tagUpdates)` in `src/features/members/actions.ts` → RPC `add_members` (join emails off), then `create_tag` + `tag_members` per tag
- **Limits:** 1,000 rows per file; existing emails skipped (case-insensitive)
- **Partial failure:** if tagging fails after people are added, returns `tagsFailed`; the people stay and a failed-save message shows
:::

## Tag people

Tags group people, like "Volunteer" or "Board". Automatic emails can use them to decide who gets what.

**One person:**

1. Open their panel.
2. Under **Tags**, select **Add a tag** (or **Edit tags** if they have some).
3. Pick a tag, or type a new name and press **Enter** to create it.
4. Select **Save tags**, or close the panel.

**Many people at once:**

1. Tick the box beside each person (or the box at the top to select everyone in the list).
2. In the bar that appears at the bottom, select **Tags**.
3. Pick the tags to add or remove.

![The bar at the bottom of the list, for tagging or emailing the people you ticked](img/admin-people/tag-people.png)

To rename, recolour or delete tags, use the [Tags](./admin-tags.md) page.

:::dev
- **Screen:** tag picker `src/app/admin/people/TagPicker.tsx`; bulk `src/app/admin/people/BulkTagsPopover.tsx`
- **Actions:** `createTag` → `create_tag`, `tagMembers` → `tag_members`, `untagMembers` → `untag_members` (`src/features/members/actions.ts`)
- **Behaviour:** panel tagging is one session; only the net change is saved when it ends. Bulk actions go in batches of 200
- **Side effects:** a new tag can queue "a tag is added to a member" emails (`email_sends`)
:::

## Write a note about someone

The note is shared with every admin. Use it for things like "Prefers phone calls".

1. Open their panel.
2. Select **Add note** (or **Edit note** if there is one).
3. Type your note and select **Save note**.

To remove a note, delete all its text and save.

:::dev
- **Actions:** `addNote` / `editNote` / `deleteNote` in `src/features/members/actions.ts` → RPCs `add_note`, `edit_note`, `delete_note`
- **Database:** `member_notes`, revisions in `member_note_revisions`; the panel shows the latest note only
:::

## Copy emails or download a spreadsheet

- **Copy every email in the list:** select the copy button at the top right. Paste the addresses into your email program's **Bcc** field.
- **Download a spreadsheet:** select the download button beside it. It opens in Excel or Google Sheets.

Both use the list as you see it, with your search and filters. To copy or download only some people, tick them first and use the same buttons in the bar at the bottom.

:::dev
- **In the browser only:** `copyEmails` / `exportCsv` in `src/app/admin/people/MemberDirectory.tsx`; CSV via `toCsv` / `downloadCsv` in `src/app/admin/people/csv.ts` (BOM; text starting with `=`, `+`, `-`, `@` gets a leading apostrophe so Excel doesn't run it)
:::

## Unsubscribe someone who asks

If someone asks by phone or in person to stop getting emails:

1. Open their panel.
2. Select **More actions** (⋯), then **Unsubscribe from emails**.
3. Select **Unsubscribe** to confirm.

They stop getting SDC's emails, and their upcoming emails leave the **Outbox**. They stay a member. Legally required notices, like the AGM notice, still reach them if that email is set to.

![The More actions menu in a person's panel](img/admin-people/unsubscribe-someone-who-asks.png)

:::dev
- **Action:** `unsubscribeMembers(ids)` in `src/features/members/actions.ts` → RPC `unsubscribe_member` per person
- **Database:** sets `people.unsubscribed_at`; logs "By an admin" in `member_timeline`; `outbox_upcoming` drops their sends unless the email has `send_to_unsubscribed` (`supabase/migrations/20261121000200_send_to_unsubscribed.sql`)
:::

## Cancel someone's membership

Use this when someone asks you to end their membership.

1. Open their panel.
2. Select **More actions** (⋯), then **Cancel membership**.
3. Select **Cancel membership** to confirm.

Their membership ends right away and PayPal stops charging them. There's no refund. They stay in **People** marked **Cancelled**, with their history and payments. They aren't told, so let them know yourself.

To cancel several people, tick them, then use **More actions** (⋯) in the bar at the bottom.

:::dev
- **Action:** `cancelMemberships(ids)` in `src/features/members/actions.ts`: anyone with a live PayPal subscription → `cancelMemberSubscription` (`src/features/payments/actions.ts`: PayPal cancel, then RPC `end_paid_membership`), then RPC `cancel_memberships` for the rest
- **Database:** `membership_cancellations`; `supabase/migrations/20261129000000_cancel_membership.sql`
- **Side effects:** starts "a member cancels" automatic emails (`supabase/migrations/20261201000100_cancellation_trigger.sql`); an admin's own cancel doesn't notify admins
:::

## Delete someone who asks to be forgotten

> **Heads up:** Deleting can't be undone. Their tags, notes and activity are deleted for good.

1. Open their panel and select **Delete person** (the bin).
2. Read what will happen, then type **I understand** in the box.
3. Select **Delete person**.

They leave the list and get no more emails. Their payments stay in **Payments**, listed as from a deleted person, because those payments really happened. If they pay through PayPal, their payments stop first.

![The delete confirmation, asking you to type I understand](img/admin-people/delete-someone-who-asks-to-be-forgotten.png)

:::dev
- **Screen:** delete dialog in `src/app/admin/people/dialogs.tsx` (`ACK = "I understand"`)
- **Action:** `deletePeople(ids)` in `src/features/members/actions.ts`: live or pending PayPal subscriptions → `cancelMemberSubscription` first, then RPC `delete_people`
- **Database:** `supabase/migrations/20261202000000_delete_people.sql` (deletes the person and everything about them, keeps `payments` with no person)
:::

## Common questions

**Why is someone missing from the list?**
Check the search box and filters at the top. The list only shows people who match. If they still don't show, they may have been deleted.

**Can I change someone's name or email?**
Not yet. For an email change, delete them and add them again with the new email.

**What's the difference between unsubscribe, cancel and delete?**
**Unsubscribe** stops emails; they stay a member. **Cancel** ends their membership; they stay in the list. **Delete** removes them and their history for good.

**How do I record a cash payment?**
Add the person with **Add person**. Recording the payment amount isn't available yet.

## Related guides

- [Tags](./admin-tags.md)
- [Outbox](./admin-outbox.md)
- [Payments](./admin-payments.md)
