# People (/admin/people): launch gaps

The screen is `src/app/admin/people/` (the design). With `NEXT_PUBLIC_DEMO_DATA=1` it runs on demo data and the State
lab, as before. Otherwise `page.tsx` reads Supabase and the screen calls the actions below. The mapping from the
backend's shapes into the design's `Member` is `src/app/admin/people/real.ts`.

## Wired

**Reads** (`src/features/members/queries.ts`; page.tsx loads the list and the tags separately, so one failing shows
its own error with Try again and the other still works):
- `listDirectory()`: everyone with a `memberships` row, and everyone whose latest `membership_cancellations` row
  has no current membership (shown as Cancelled), with `people` (name, email, `unsubscribed_at`), their
  `member_tags` (+ `tags`), payments and who referred them. Read in pages of 1,000 (`.range()`), so it works past
  PostgREST's row cap.
  - Lifetime contribution = sum of `payments.amount_cents` where `kind = 'payment'` (`listPayments()`).
  - Referred by = `referrals.referrer_id` → `people.full_name` (or email) where `referred_id` is them.
  - Tags show in the order they were added (`member_tags.added_at`); see "Tag order" below.
  - Tier = `memberships.tier_id` → `tiers` (id, name), deleted tiers included, so someone keeps showing the tier they
    chose. People without one show "No tier" (people added by hand, prospects). It's an optional column (sortable,
    with a column filter), a Tier filter button (`?tier=Gold,No%20tier`, also `tier:` in the search box), in the
    person panel's header next to the lifetime contribution, and always in the spreadsheet download.
- `listDirectoryTags()`: `tags` (id, name, colour). Falls back to no colours where `tags.color` doesn't exist
  (a database without `20261121000000_tag_colors`).
- Person panel, on open: `loadPerson(id)` action → `getMember(id)` (member_timeline, member_email_history,
  member_notes, referrals) + `listPayments(id)`. Activity rows: joins ("Joined through a referral from X" or plain
  "Joined"), referrals, one line per tag save (with who), emails (name and status), unsubscribes, bounces,
  "Cancelled membership", PayPal payments and chargebacks (`listPayments` now reads `kind`; refunds show as chargebacks, never "refund"). Payments
  tab: the same payments. `tier_chosen` rows are no longer shown (PM's Activity list, 28 Nov).

**Writes** (`src/features/members/actions.ts`, all `ActionState`; the screen updates at once and puts the change
back with an error toast if the save fails):
- Add person: `addPerson(first, last, email)` → `add_member` (join emails on), then looks up the new id to open
  their panel. Tags picked in the dialog are then saved like any tagging (`create_tag` for new ones, `tag_members`);
  if that step fails, the person stays added, the tags come off and the failed-save toast shows. Undo →
  `deletePeople([id])`. The dialog's Tier and First payment fields are hidden with real data (see "Needs backend").
- Tags in the panel are one editing session: nothing is saved or logged until it ends (Save tags, Escape, closing
  the panel or stepping to someone else). Then only the net change is sent (`tag_members` / `untag_members`), so a
  tag added and removed again before saving never reaches the database or Activity. One Undo covers the session.
- Tags on one person, on many (selection bar), creating a tag while tagging: `createTag` → `create_tag`,
  `tagMembers` → `tag_members`, `untagMembers` → `untag_members`. Undo calls the reverse.
- Rename, recolour and delete tags happen on the Tags page ([tags.md](./tags.md)); People has no tag manager.
- Note: the panel's one running note is the person's latest `member_notes` row. Save edits it (`edit_note`), adds
  one when there's none (`add_note`), saving it empty deletes it (`delete_note`).
- Unsubscribe from emails (panel and selection bar): `unsubscribeMembers(ids)` → `unsubscribe_member` per person.
- Cancel membership (panel ⋯ menu and selection bar ⋯ menu, #104): `cancelMemberships(ids)`: anyone with a live
  PayPal subscription gets `cancelMemberSubscription` (PayPal cancel, then `end_paid_membership`), five at a time,
  then `cancel_memberships` ends the rest. The person stays on the list with the Cancelled badge, banner and filter
  option, and the spreadsheet's Cancelled column. An admin's own cancel sends no notification.
- Delete (panel and selection bar): `deletePeople(ids)`: anyone with a live subscription, pending included, gets
  `cancelMemberSubscription` first, then `delete_people` deletes everyone whose payments stopped or who never
  paid (their tags, notes, activity, membership and cancellations go; their payments stay in Payments).
- Both bulk actions take at most 200 people per call. The screen sends a bigger selection in batches of 200, one
  after another, and stops at the first failure (an error or a thrown call, e.g. a timeout): batches never sent go
  back on screen, the list is read again (`router.refresh()`) and the failed-save toast shows. A partly applied
  batch isn't guessed at; the fresh read shows what changed.
- Import from a spreadsheet: `importPeople(rows, tagUpdates)` → `add_members` (joined today, join emails off), then
  `create_tag` + `tag_members` for each tag named in the file, on new and existing people. Once `add_members` has
  run the list is always refreshed; if a tag step then fails it returns success with `tagsFailed`, the screen keeps
  the added people, shows "Added …" and then the failed-save toast, and the fresh read drops the unsaved tags.
- Export and copy emails: in the browser, from the loaded list. Export uses `toCsv`/`downloadCsv` in `csv.ts` (BOM;
  text starting with =, +, -, @, tab or CR gets a leading apostrophe; numbers stay numbers).
- URL: `?person=<id>` opens that person's panel alongside `q`, filters, sort and page. Opening adds a history entry
  (Back closes the panel); closing and stepping with J/K replace it. When the URL loses `person` (Back, or People in
  the sidebar) the panel closes. Someone not on the list gets the panel's "That person isn’t on the list anymore"
  state.
- Today: `page.tsx` reads today in America/Toronto per request and passes it down (`PeopleInitial.today`), so dates
  don't go stale on a long-running server and server and browser render the same day. Demo keeps its fixed day.
- Quick search help: "Try subscribed, unsubscribed or cancelled".
- Tags column: as many tags as fit its width, then "+N".
- Command K: `personHref` → `/admin/people?person=<id>`; its people list is read in pages of 1,000.

## Needs backend

Hidden when `DEMO_DATA` is off. The UI is ready in the files named. The backend spec for each is in
[backend-needed.md](../backend-needed.md), section 2; it isn't repeated here.

- **LAUNCH BLOCKER: Delete that deletes (`delete_people`).** Today Delete calls `remove_member`, which only deletes
  the `memberships` and `membership_cancellations` rows: the person, their notes, tags, activity and email
  subscription all stay, so the dialog's promise ("Their tags, notes and activity will be deleted. Their payments
  stay in Payments, from a deleted person.") is false. Rule (PM): payments can't be deleted, because they happened,
  so they stay in Payments, shown as from a deleted person. Spec: section 2, item 1. Payments already shows a payment
  whose person can't be loaded as "Deleted person".
- **Record, edit and delete payments, with a tier and a method** (Payments tab; client meeting 27 Nov: a manual
  payment must count under a tier). UI: `PaymentDialog` in `dialogs.tsx` (Amount, Date, Tier, Paid by: E-transfer,
  Cash or Cheque, This pays for, Note), `MemberTabs` in `MemberSheet.tsx`. Amounts are typed as "$25", "25.00" or
  "1,200": `parseAmount` in `data.ts` strips `$`, commas and spaces and sends cents. Gates: `onRecordPayment`,
  `onEditPayment` and `tiers` in `MemberDirectory.tsx`. Spec: section 2, item 2, and section 6, item 15.
- **Add person: tier and first payment; Tier column on import.** The dialog takes a tier (optional; blank = "No
  tier", e.g. a prospect) and a first payment (optional amount and how it was paid). Gates: `tiers={real ? undefined
  : demoTiers}` and `payments={!real}` on `AddMemberDialog`, `tiers` on `ImportMembersDialog` (which also drops
  Tier from the template). Needs `set_member_tier`, which refuses anyone with a live PayPal subscription (their tier
  only changes by cancelling and joining again, the rule the Tier select shows in Edit person and Record payment).
  Spec: section 2, item 3.
- **Edit person** (pencil in the panel): first name, last name, email, address. UI: `EditDetailsDialog`. Spec:
  section 2, item 6.
- **"Added without payment"** Membership filter option and "Joined through <link>". Needs how each person joined
  (`memberships.source`). UI: `membershipsOf()` in `MemberDirectory.tsx`. Spec: section 2, item 7.
- **Community survey tab** in the panel. The backend exists (`listPersonResponses`); only the wiring is missing.
  PM decision (27 Nov): the list has no survey-based columns or filters, because admins edit the survey questions.
  Spec: section 2, item 5.
- **Last emailed** column (`lastEmailedAt()` in `data.ts`), **email bodies** in Activity (`EmailBody` in
  `MemberSheet.tsx`; rows show as plain lines until then), **Undo** for unsubscribe and import (a plain toast
  until then), **tag order** (dragging is off with real data; tags show in the order they were added), **who last
  edited the note** (the tooltip shows who wrote it first). Spec: section 2, items 8 to 13.
- **Gifted membership** (the grey tag beside the tier, the Tier filter option, "Gifted $25" in Activity). Real
  payments record no gift. Spec: [gifted-memberships.md](./gifted-memberships.md), section 0.
- **Activity, the PM's list (28 Nov)**: shown with demo data, hidden with real data until these exist: declined
  card and payments stopped; the gift's share; "Came in not linked, matched to them by Sarah on Jun 3" (the panel's
  Payments tab only, not Activity: PM, 28 Nov); "Name edited" and "Email edited"; "Joined through <signup link>",
  "Added by an admin", "Imported"; the survey lines; exact tag-save grouping (today `activityOf` in `real.ts` groups
  neighbouring tag rows by the same admin within two minutes). Kept (PM, 28 Nov): cancelled, unsubscribed,
  resubscribed, an email bounced. Dropped: "Email address fixed" (`bounce_cleared`). Edit rules per payment state:
  `docs/product/payment-edit-states.md`. Spec: section 2, item 16.

## Wiring to check

- "Pays for a membership" in the delete dialog (`isPaying`) means "has any recorded payment". Someone whose PayPal
  subscription already ended is still warned. Needs "has a live subscription" on the list query.
- Add person and import send one name to `add_member` / `add_members`, which split it at the first space: "Mary
  Ann" "Smith" becomes "Mary" "Ann Smith". Needs `p_first_name` / `p_last_name`.
- Several notes per person (from the old screen): only the latest shows and is edited.
- Bounced addresses count as subscribed (the design has no bounced state).
- Non-CAD payments are summed as dollars. (Chargebacks count against Lifetime contribution, as on Payments.)
- `src/features/members/actions.ts` `refresh()` revalidates `/admin/people/<id>`, a route that doesn't exist (harmless).
- Command K's "That person isn't on the list anymore" toast never fires: `arrive` only checks `#person-…` hashes, and person links use `?person=`. The panel's own not-found state still shows. Fix in [backend-needed.md](../backend-needed.md), section 1, bugs.

## Migrations this section needs

- `20261121000000_tag_colors` (`tags.color`, `set_tag_color`). Without it the tag list loads without colours and
  changing a colour fails with an error toast.
- `20261129000000_cancel_membership` (`membership_cancellations`, `cancel_memberships`). Without it the list fails
  to load.
- `20261124000100_payments` (`payments`, `subscriptions`): Lifetime contribution, the Payments tab and delete.
- `20261123000100_referral_names`: not read directly, but `referrals.referred_first_name/last_name` feed names in
  Activity.

## Copy to confirm

- Tier: "No tier" for people without one (column, filter, panel header, spreadsheet); "Tier" as the column, filter
  and field label. Add person's payment field: "First payment", with "Paid by" (the label the old gift dialog used).

- Activity lines for things the design didn't word, taken from the old built screen: "Referred X", "Resubscribed",
  "An email bounced", unsubscribe detail ("From an email’s unsubscribe link", "By an admin",
  "Marked an email as spam", "Imported from another tool"), and email status ("Scheduled", "Waiting for review",
  "Not sent").
- New Activity copy (28 Nov): "Joined through <link>", "Joined through a referral from <person>", "Added by an
  admin", "Imported", "Joined"; "Tagged A and B", "Removed tag A", "Tagged A, removed tag B"; "Paid $50" with
  "$25 of it for a gifted membership", and on the Payments tab only "Came in not linked, matched to them by <admin>
  on <date>"; "Name edited" / "Email edited" with "Was <old> · By <admin>"; "Card declined"
  with "No money received · PayPal will try again"; "Payments stopped" with "PayPal won't try again after 2
  declined cards"; "Chargeback of $25" with "Their bank took this money back"; "Filled in the community survey" /
  "Answered part of the community survey" with "Version N"; the locked pencil's "Paid through PayPal, so it can't
  be edited here" (the Payments sheet's wording).
- Failed save toast: "Couldn't save. Try again in a moment." (shortened from the dialogs' save-failed message).
- Import where the people were added but some tags weren't: today it shows "Added X" then the failed-save toast.
  Proposed: "Added X, but some tags weren't added. Add them from the list." (one toast instead of two).
- Bulk unsubscribe or delete that stopped part way: today the failed-save toast. Proposed: "Some changes didn't
  save. The list now shows what changed."
- Tag can't be deleted: "An automatic email starts from this tag, so it can't be deleted".
- Not-found panel: title "Person", body "That person isn’t on the list anymore" (Command K's existing wording).
- Panel details failed: "Couldn't load this person" with a "Try again" button.
- Tag colours: "Stone" is hidden with real data, because the database stores the grey as `stone`.
