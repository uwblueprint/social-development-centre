# People (/admin/people): launch gaps

The screen is `src/app/admin/people/` (the design). With `NEXT_PUBLIC_DEMO_DATA=1` it runs on demo data and the State
lab, as before. Otherwise `page.tsx` reads Supabase and the screen calls the actions below. The mapping from the
backend's shapes into the design's `Member` is `src/app/admin/people/real.ts`.

## Wired

**Reads** (`src/features/members/queries.ts`; page.tsx loads the list and the tags separately, so one failing shows
its own error with Try again and the other still works):
- `listDirectory()`: everyone with a `memberships` row, with `people` (name, email, `unsubscribed_at`), their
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
  (sdc-dev today).
- Person panel, on open: `loadPerson(id)` action → `getMember(id)` (member_timeline, member_email_history,
  member_notes, referrals) + `listPayments(id)`. Activity rows: joins ("Joined through a referral from X" or plain
  "Joined"), referrals, one line per tag save (with who), emails (name and status), unsubscribes, bounces, PayPal
  payments and chargebacks (`listPayments` now reads `kind`; refunds show as chargebacks, never "refund"). Payments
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
- Tag manager: rename (`renameTag` → `rename_tag`, Undo renames back), colour (`setTagColor` → `set_tag_color`),
  delete (`deleteTag` → `delete_tag`; now reports `in_use` instead of claiming success).
- Note: the panel's one running note is the person's latest `member_notes` row. Save edits it (`edit_note`), adds
  one when there's none (`add_note`), saving it empty deletes it (`delete_note`).
- Unsubscribe from emails (panel and selection bar): `unsubscribeMembers(ids)` → `unsubscribe_member` per person.
- Delete (panel and selection bar): `deletePeople(ids)`: anyone with a live subscription gets
  `cancelMemberSubscription` (PayPal cancel + `end_paid_membership`) first, then everyone gets `remove_member`.
- Both bulk actions take at most 200 people per call. The screen sends a bigger selection in batches of 200, one
  after another, and stops at the first failure (an error or a thrown call, e.g. a timeout): batches never sent go
  back on screen, the list is read again (`router.refresh()`) and the failed-save toast shows. A partly applied
  batch isn't guessed at; the fresh read shows what changed.
- Import from a spreadsheet: `importPeople(rows, tagUpdates)` → `add_members` (joined today, join emails off), then
  `create_tag` + `tag_members` for each tag named in the file, on new and existing people. Once `add_members` has
  run the list is always refreshed; if a tag step then fails it returns success with `tagsFailed`, the screen keeps
  the added people, shows "Added …" and then the failed-save toast, and the fresh read drops the unsaved tags.
- Export and copy emails: in the browser, from the loaded list. Export uses `toCsv`/`downloadCsv` in `csv.ts` (BOM;
  text starting with =, +, -, @, tab or CR gets a leading apostrophe; numbers stay numbers). The "Cancelled" column
  is demo only.
- URL: `?person=<id>` opens that person's panel alongside `q`, filters, sort and page. Opening adds a history entry
  (Back closes the panel); closing and stepping with J/K replace it. When the URL loses `person` (Back, or People in
  the sidebar) the panel closes. Someone not on the list gets the panel's "That person isn’t on the list anymore"
  state.
- Today: `page.tsx` reads today in America/Toronto per request and passes it down (`PeopleInitial.today`), so dates
  don't go stale on a long-running server and server and browser render the same day. Demo keeps its fixed day.
- Quick search help with real data: "Try subscribed or unsubscribed" (no cancelled memberships yet).
- Command K: `personHref` → `/admin/people?person=<id>`; its people list is read in pages of 1,000.

## Needs backend

Hidden when `DEMO_DATA` is off. The UI is ready in the files named.

- **LAUNCH BLOCKER: `delete_people(p_person_ids uuid[])`.** Today Delete calls `remove_member`, which only deletes
  the `memberships` row: the person, their notes, tags, activity and email subscription all stay, so the delete
  dialog's promise is false. The rule (PM): deleting a person removes their notes, tags, activity and email
  subscription; payments can't be deleted, because they happened, so they stay in Payments, shown as from a deleted
  person. The dialog now says "Their tags, notes and activity will be deleted. Their payments stay in Payments, from
  a deleted person." and always needs "I understand" typed. The RPC must:
  - be admin-checked (`is_admin()`, `security definer`, raise 42501 otherwise), and take at most 200 ids like the
    other bulk actions;
  - delete their `member_notes`, `member_tags` links, `member_events` / activity rows, email subscription state,
    pending `email_sends` (not yet sent; sent rows go with the activity) and the `memberships` row;
  - keep their `payments` and `subscriptions` rows, with `person_id` still set (so payments stay matched and the
    totals don't move);
  - anonymise the `people` row as a tombstone instead of deleting it: `full_name`, `first_name`, `last_name` null,
    `email` null or a unique placeholder (e.g. `deleted+<id>@invalid`) if the column must stay not null, and a new
    `people.deleted_at timestamptz` set to `now()`. Every people read (People list, Command K, add/import matching
    by email) must skip rows with `deleted_at` set;
  - run after PayPal is cancelled, like the current flow: `deletePeople` in `src/features/members/actions.ts` keeps
    calling `cancelMemberSubscription` for anyone with a live subscription first, then calls `delete_people` instead
    of `remove_member` (see payments.md, "Backend fixes" 1, for `pending` subscriptions);
  - return how many people it deleted.

  Payments reads `people.deleted_at` to show "Deleted person": `load.ts` should select `deleted_at` on its people
  reads and leave tombstones out of its name map. The frontend already shows a payment whose `person_id` points at
  someone who can't be loaded as "Deleted person" (no link, no email, counted as matched, no Match), in the table, the
  details sheet and the spreadsheet. Migration: `people.deleted_at` plus the RPC.
- **Cancel membership** (panel ⋯ menu and selection bar ⋯ menu; "Cancelled" Membership filter option, Cancelled
  badge and banner). Needs `memberships.cancelled_at timestamptz`, `cancelled_by uuid`, and
  `cancel_memberships(p_person_ids uuid[]) returns integer` (skips already cancelled; stops live PayPal
  subscriptions in the same action), and the list query must return cancelled people. UI: `MemberDirectory.tsx`
  (`cancelMemberships`), `MemberSheet.tsx` (`MoreActions`), `dialogs.tsx` (`CancelMembershipDialog`).
  Spec: `docs/backend/member-directory.md` → "Admin cancel membership".
- **"Added without payment"** Membership filter option. Needs how each person joined (admin, sign-up link,
  referral, intake) on the list query, e.g. `memberships.source text`. UI: `membershipsOf()` in `MemberDirectory.tsx`.
- **Edit person** (pencil in the panel): first name, last name, email, address. Needs
  `update_person(p_person_id uuid, p_first_name text, p_last_name text, p_email text) returns text`
  (`updated` / `email_taken`), admins only; and `people.address` if address stays. UI: `EditDetailsDialog`.
- **Record, edit and delete payments, with a tier** (Payments tab; client meeting 27 Nov: a manual payment must count
  under a tier on Payments, so cash and e-transfer payers aren't "floating"). Hidden with real data; today every
  payment shows as "Online" (PayPal). UI: `PaymentDialog` in `dialogs.tsx` (Amount, Date, Tier, Method, This pays
  for, Note), `MemberTabs` in `MemberSheet.tsx`. Amounts are typed as "$25", "25.00" or "1,200": the screen strips
  `$`, commas and spaces (`parseAmount` in `data.ts`) and sends cents.
  - Columns on `payments`: `method text check (method in ('online','cash','cheque','etransfer'))` (PayPal rows `online`),
    `note text`, `gift boolean not null default false`, `tier_id uuid references tiers(id)` (the same column
    payments.md asks for), `recorded_by uuid references people(id)`.
  - `record_manual_payment(p_person_id uuid, p_amount_cents integer, p_paid_on date, p_method text, p_tier_id uuid,
    p_note text, p_gift boolean default false) returns uuid` (the new payment's id). Admins only (`is_admin()`,
    security definer, 42501 otherwise). `p_method` is `cash`, `cheque` or `etransfer`; `p_amount_cents > 0`; `p_paid_on` not
    after today in America/Toronto; `p_tier_id` may be null (no tier). Inserts `kind = 'payment'`, `currency =
    'CAD'`, `paid_at = p_paid_on` at noon America/Toronto, `fee_cents = 0`, `recorded_by = current_person_id()`.
    When `p_tier_id` is set and not a gift, also sets `memberships.tier_id` (and `tier_chosen_at`) and adds a
    `tier_chosen` member event, so People's Tier column and Payments' per-tier views both count them.
  - `update_payment(p_payment_id uuid, p_amount_cents integer, p_paid_on date, p_method text, p_tier_id uuid,
    p_note text) returns text` (`updated` / `not_found` / `not_manual`: PayPal rows can't be edited).
  - `delete_payment(p_payment_id uuid) returns text` (`deleted` / `not_found` / `not_manual`).
  - Wiring once they exist: load the offered tiers in `page.tsx` (`listTiers()` in `src/features/tiers/queries.ts`)
    into `PeopleInitial`, pass them as `tiers` to `PaymentDialog` instead of `real ? undefined : demoTiers` in
    `MemberDirectory.tsx`, and show Record payment (`onRecordPayment: real ? undefined : ...`).
- **Add person: tier and first payment.** The dialog takes a tier (optional; blank = "No tier", e.g. a prospect)
  and a first payment (optional amount and how it was paid). An amount adds a payment to their Activity. Hidden
  with real data (`tiers={real ? undefined : demoTiers}` and `payments={!real}` on `AddMemberDialog` in
  `MemberDirectory.tsx`). Needs:
  - `set_member_tier(p_person_id uuid, p_tier_id uuid) returns text` (`updated` / `not_member` / `unavailable` for a
    deleted or unknown tier; null clears it). Admins only. Sets `memberships.tier_id`, `tier_chosen_at = now()` and
    adds a `tier_chosen` member event (with `tier_name`). `choose_tier` is the member's own and refuses a second
    choice, so admins need this one. It must refuse anyone with a live PayPal subscription (return `paypal`): their
    tier only changes by cancelling and joining again, the same rule the Tier select shows in Edit person and Record
    payment. Edit person also calls it when an admin changes a tier there (hidden with real data until it exists).
  - `record_manual_payment` above for the first payment (dated the day they're added).
  - Then `addPerson` calls `add_member`, `set_member_tier` when a tier is chosen, `record_manual_payment` when an
    amount is entered, and the tags, in that order. Better: one `add_member` that takes `p_tier_id` and
    `p_first_payment_cents` / `p_method`, so a half-added person can't happen.
  - Import: the spreadsheet's optional Tier column (matched to existing tiers like tags; an unknown name flags the row,
    blank = no tier; no tiers are created) is hidden with real data (`tiers={real ? undefined : demoTiers}` on
    `ImportMembersDialog`, which also drops Tier from the template). Once `set_member_tier` exists, `add_members`
    should take a tier id per row (or the import calls it per row), and `page.tsx` passes the loaded tiers.
- **Community survey answers** (panel tab only). `intake_submissions` has no `person_id` and no admin read policy.
  Needs `intake_submissions.person_id` (matched by email on submit or join) and an admin `select` policy, returning
  `answers` per person. UI: `IntakeAnswers`. PM decision (27 Nov): the list has no survey-based columns or filters,
  because admins edit the survey questions.
- **Last emailed** column. Needs per person the newest `email_sends.sent_at` where `status = 'sent'` (a view or a
  maintained `people.last_emailed_at`). UI: `lastEmailedAt()` in `data.ts`.
- **Email bodies** in Activity (click to open). Needs the sent subject and body (rendered text, without the
  footer) per `email_sends` row. Rows show as plain lines until then. UI: `EmailBody` in `MemberSheet.tsx`.
- **Undo** for delete, unsubscribe, tag delete and import. Needs `restore_members(ids)`,
  `undo_admin_unsubscribe(ids)` (see member-directory.md), a soft `delete_tag` that can be restored, and
  `add_members` returning the created ids. Until then these show a plain toast.
- **Tag order** (drag in the panel). Needs `member_tags.position` and `set_member_tag_order(p_person_id,
  p_tag_ids uuid[])`. Dragging is off with real data; tags show in the order they were added.
- **Who changed the note.** The note tooltip shows who wrote it first, not who last edited it.
- **Gifted memberships** ("Includes $X for gifted memberships", a dollar amount, never a count). Not stored:
  `payments.gift` above.
- **Activity, the PM's list (28 Nov)**: emails, payments in every state, how they joined, referrals, one line per
  tag save, community survey answers. Edit rules per payment state: `docs/product/payment-edit-states.md`. Shown with
  demo data, hidden with real data until these exist:
  - Declined card, PayPal retrying, payments stopped: `loadPerson` reads the person's `subscriptions` (`status`,
    `failed_attempts`, `last_failed_at`) for "Card declined" (`payment_problem`) and "Payments stopped"
    (`suspended`), or the declined `payments` rows once they exist (backend-needed.md, Payments item 10). UI: stored
    `ActivityItem`s of kind `payment` (`data.ts`).
  - Gift portion ("$25 of it for a gifted membership"): `payments.kind = 'gift'` with the charge's
    `paypal_transaction_id`, mapped to `Payment.gift` and `Payment.chargeId`.
  - "Came in not linked, matched to them by Sarah on Jun 3" (the panel's Payments tab only, not Activity: PM, 28
    Nov): `payments.matched_by`, `matched_at`, set by `assign_payment` (backend-needed.md, Payments item 6), mapped to
    `Payment.matched`.
  - "Name edited" and "Email edited" ("Was <old> · By <admin>"): `update_person` writes `member_events` rows of
    new kinds `name_edited` / `email_edited` with the old value in `body` and the admin in `by_person_id`, returned
    by `member_timeline`. Kept (PM, 28 Nov): cancelled, unsubscribed, resubscribed, an email bounced. Dropped:
    "Email address fixed" (`bounce_cleared`).
  - "Joined through <signup link>", "Added by an admin", "Imported": `memberships.source`, `source_detail`
    (item 7 above); `real.ts` passes them to `joinedTitle`.
  - Survey lines ("Filled in the community survey", "Answered part of the community survey", with the version) and
    the link to the Community survey tab: `listPersonResponses` in `loadPerson` (item 5 above).
  - One line per tag save: `tag_members` / `untag_members` write one row per tag, so `real.ts` (`activityOf`) reads
    neighbouring tag rows by the same admin within two minutes as one save. Exact: a `tag_events.save_id uuid`
    passed by one `set_member_tags(p_person_id, p_add text[], p_remove text[])` call per save.
  - Who wrote a tag line: `member_events.by_person_id` (backend-needed.md, People item 11).

## Wiring to check

- Delete: `remove_member` only deletes the membership row, so the dialog's promise isn't kept until
  `delete_people` lands (launch blocker, under "Needs backend").
- "Pays for a membership" in the delete dialog (`isPaying`) means "has any recorded payment". Someone whose PayPal
  subscription already ended is still warned. Needs "has a live subscription" on the list query.
- Add person and import send one name to `add_member` / `add_members`, which split it at the first space: "Mary
  Ann" "Smith" becomes "Mary" "Ann Smith". Needs `p_first_name` / `p_last_name`.
- Several notes per person (from the old screen): only the latest shows and is edited.
- Bounced addresses count as subscribed (the design has no bounced state).
- Non-CAD payments are summed as dollars. (Chargebacks now count against Lifetime contribution, as on Payments.)
- `src/features/members/actions.ts` `refresh()` revalidates `/admin/people/<id>`, a route that doesn't exist (harmless).
- `tests/command-k.spec.ts:130` still expects `/admin/members#person-demo-zoe`; it should expect
  `/admin/people?person=<id>`, and the demo people now come from `src/app/admin/people/data.ts`.
- Deleted the old built UI, which nothing imported: `src/features/members/directory/`, `MembersPage.tsx`,
  `src/features/people/PeopleList.tsx`, `PeoplePage.tsx`.

## Migrations this section needs

- `20261121000000_tag_colors` (`tags.color`, `set_tag_color`): not on sdc-dev. Without it the tag list loads without
  colours and changing a colour fails with an error toast.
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
- Quick search help without Cancelled: "Try subscribed or unsubscribed" (the existing sentence minus "cancelled").
- Tag can't be deleted: "An automatic email starts from this tag, so it can't be deleted".
- Not-found panel: title "Person", body "That person isn’t on the list anymore" (Command K's existing wording).
- Panel details failed: "Couldn't load this person" with a "Try again" button.
- Tag colours: "Stone" is hidden with real data, because the database stores the grey as `stone`.
