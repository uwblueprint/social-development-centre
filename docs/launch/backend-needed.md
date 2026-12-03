# Backend needed: the complete list

Every backend piece the admin portal and the member-facing pages still need, page by page. Where a file in `gaps/` disagrees with this one, this one wins. The `gaps/` files keep the per-section detail and the copy to confirm.

**How to read it**

- **Priority:** BLOCKER = must land before launch. NEEDED soon = in the first weeks after. LATER = when there's time. BUILT = done; kept here so nobody builds it twice.
- **Effort:** S = under a day. M = a few days. L = a week or more.
- **Gates:** `DEMO_DATA` (`src/lib/demoData.ts`) is on in `pnpm dev` without keys or with `NEXT_PUBLIC_DEMO_DATA=1`, and always off in a production build with Supabase keys. Anything under `DEMO_DATA &&`, `real ? undefined : …`, `!real`, `data.live`, or a page's `if (DEMO_DATA) return …` has no backend yet. Connecting a feature means loading its data in the page's server loader, then removing the gate named in the item. Gates are named by identifier, not line number, so search for them.
- **RPC conventions** (follow them for every new function): `security definer`, `set search_path = ''`, first line `if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'` for admin functions, `22023` for bad input, `revoke execute … from public, anon`, grant to `authenticated` (admin functions) or `service_role` (server-only functions). Text result codes (`'updated' | 'not_found' | …`) are preferred over error-message matching.
- **Product rules that apply everywhere:** membership is annual and auto-renews. SDC never refunds, but chargebacks happen and must be handled. Cancelling ends the membership at once. There is no pause. Tiers change over time: renames, a cost change applies to new members only, and deleting a tier keeps its members on it. Deleting a person removes their notes, tags, activity and email subscription; their payments stay, shown as "from a deleted person". Only admins sign in: members use links that identify them (unsubscribe, cancel, join, refer, survey).

**Contents**

1. [Shell: sidebar, bell, Command K, Documentation](#1-shell)
2. [People](#2-people-adminpeople)
3. [Tags](#3-tags-admintags)
4. [Outbox](#4-outbox-adminoutbox)
5. [Automatic emails](#5-automatic-emails-adminautomatic-emails)
6. [Payments](#6-payments-adminpayments)
7. [Signup links](#7-signup-links-adminsignup-links)
8. [Join page (admin) and the public join flow](#8-join-page-adminjoin-page-and-the-public-join-flow)
9. [Community survey and /survey/[token]](#9-community-survey-admincommunity-survey-and-surveytoken)
10. [Admins](#10-admins-adminadmins)
11. [Settings](#11-settings-adminsettings)
12. [Member-facing: /refer, /unsubscribe, /cancel, the old member area](#12-member-facing-pages)
13. [Sign-in](#13-sign-in)
14. [Migrations to apply, in order](#14-migrations-to-apply-in-order)
15. [Data-model changes several pages depend on](#15-data-model-changes-several-pages-depend-on)
16. [Email sending](#16-email-sending)
17. [PayPal](#17-paypal)
18. [Notifications](#18-notifications)
19. [Environment variables and cron](#19-environment-variables-and-cron)
20. [Security checklist](#20-security-checklist)
21. [Order of work](#21-order-of-work)
22. [Decisions to confirm with the PM](#22-decisions-to-confirm-with-the-pm)

---

## 1. Shell

**Works on real data today:** the sidebar (Join page included), the bell (`admin_notifications_page`, `admin_notifications_new_count`, mark done) and its link to the email alerts in Settings, its filter (browser-only, `localStorage`), Command K for pages, settings, people (`/api/admin-search`, admin-checked) and automatic emails, the admin layout gate (`getCurrentAdmin()`).

**Missing backend**

1. **One notification type has no writer:** `pausesOrTierChanges`. See [section 18](#18-notifications). LATER, S–M. (`cancels` has one since #104.)
2. **Command K hides settings that have no backend.** `NO_BACKEND` in `src/features/search/settings.ts`: `reply-to`, `support`, and any alert not in `ALERTS` (today only `alert-pausesOrTierChanges`). Remove each as it lands. There is no Command K entry for Community photo. S each.
3. **Documentation page is empty.** `src/features/documentation/DocumentationPage.tsx` renders `docs/user-guide/admin-*.md`, and none exist (the guides are frozen until just before launch). Before launch: write the admin guides, run `pnpm docs:screenshots`, and add to `next.config.ts`: `outputFileTracingIncludes: { "/admin/documentation": ["./docs/user-guide/**"], "/documentation-assets/[...path]": ["./docs/user-guide/img/**"] }`, because the files are read with `fs` at runtime and Vercel won't bundle them otherwise. Check on a preview deploy. BLOCKER (deploy risk), S plus writing.

**Bugs or mismatches**

- `src/features/search/queries.ts`: the real index selects `automatic_emails (id, name)` with no state filter, so trashed emails show up in Command K. Fix: `.neq("state", "trash")`; show "Untitled automatic email" for a blank name. S.
- `memberJoins` notifications: the copy reads `data.source` ("From the X signup link"), but `notify_member_event` (`20261128000000_admin_notifications.sql`) only stores `person`. Write the signup link name (from `join_requests.signup_link_id`, or `memberships.source_detail` once it exists, section 15) or drop that line of copy. S.
- `unsubscribes` also fires for admin unsubscribes and spam complaints (`notify_subscription_event` skips only `'imported'`). Skip `'admin'` too. S.
- Expired session on `/api/*`: `updateSession` (`src/lib/supabase/proxy.ts`) redirects to `/login/admin`, so `fetch` gets a 200 HTML page. The trash call in `AutomaticEmails.tsx` (`fetch("/api/automatic-emails/trash")`) treats that as success, so a trash is silently lost. Fix in `updateSession`: for `pathname.startsWith("/api/")` (except the public ones) return `Response.json({ error: "Unauthorized" }, { status: 401 })`. NEEDED soon, S.
- Command K's "That person isn't on the list anymore" toast can never fire. `arrive` (`src/features/search/targets.ts`) calls `onMissing` only for an `#person-…` hash, and `personHref` is `/admin/people?person=<id>` with no hash. Check `?person=` against the loaded list instead (the panel already shows its own not-found state). S.
- Command K loads the whole people list on every open (memberships paged by 1,000). Fine for now; past about 5,000 people, add `search_people(p_q text, p_limit int)` with `ilike`. LATER, M.

---

## 2. People (`/admin/people`)

**Works on real data today:** the list (`listDirectory`: memberships and cancellations with tags, tier, payments and referrer), tags on one or many people, create tag, add person, spreadsheet import, the note, unsubscribe (one or many), cancel membership (one or many, from the panel or the selection bar: `cancelMemberships` cancels PayPal first, then `cancel_memberships`), the Cancelled filter, badge and spreadsheet column, the panel's Activity, Emails and Payments tabs (read-only, all shown as "Online"), the Tier column and filter, export, and `?person=` URL state.

**Missing backend**

1. **Delete doesn't delete: `delete_people`.** BUILT (1 Dec, `20261202000000_delete_people.sql`, tests in `supabase/tests/delete_people.test.sql`): `delete_people`, `people.deleted_at`, the two foreign keys on restrict, tombstones skipped by People, Command K and Payments, and `tag_members`, `unsubscribe_member`, `add_note` and `add_referral` doing nothing for a tombstone. Differs from the plan below: `add_member` is unchanged, and Undo of Add person calls `remove_member`, so only the membership the add made comes off (the address may belong to someone with intake answers and no `people` row, so "created" is not a safe reason to delete). A join request whose subscription is still `pending` is kept, so someone who then approves in PayPal becomes a member, as a new person. Anyone with a subscription that isn't `cancelled` (linked by `person_id`) is skipped and not counted; the app stops PayPal first, which leaves it `cancelled`. `complete_join` and `begin_join` are unchanged: a tombstone's address is `deleted+<id>@invalid`, which no real address matches. Not done: the Supabase sign-in user of a deleted person stays (they can't sign in), and a kept referral still holds the friend's address. Was: BLOCKER, M.
   - Seen: the Delete dialog (panel and selection bar) says "Their tags, notes and activity will be deleted. Their payments stay in Payments, from a deleted person." Today `deletePeople` (`src/features/members/actions.ts`) cancels any live PayPal subscription (pending included) and then calls `remove_member`, which only deletes the `memberships` and `membership_cancellations` rows (`20261129000000_cancel_membership.sql`). Everything else stays.
   - Backend: `delete_people(p_person_ids uuid[]) returns integer` (how many were deleted). Admin check, at most 200 ids (`22023` otherwise), one transaction. Per person:
     - Skip anyone in `admins` (`admins.person_id` cascades and would silently remove an admin) and the caller. Not counted.
     - Delete: `member_notes` (revisions cascade), `member_tags`, `tag_events`, `member_events`, `subscription_events`, `email_sends` (every status), `email_occurrences` rows for them, `page_visits`, `memberships`, `membership_cancellations`, `survey_invites` and `survey_responses` for them, `intake_submissions` where `lower(email)` matches, `join_requests` where `email` matches, `referrals` where they're the referrer. Where they're the referred friend: set `referred_id` null and blank the referred names.
     - Scrub `admin_notifications` whose `data->'person'->>'id'` is them (names are snapshotted into jsonb).
     - Keep: `payments` and `subscriptions` with `person_id` still set, so totals don't move and payments stay "matched".
     - Keep `suppressed_emails` (keyed by hash). If the person was unsubscribed, make sure their address is in `suppressed_emails` before the email is scrubbed, so re-importing the address starts unsubscribed (CASL).
     - Tombstone the `people` row: `first_name`, `last_name` null (`full_name` is generated), `email = 'deleted+' || id || '@invalid'` (the column is `not null unique` and must be lowercase), `user_id` null, unsubscribe and bounce columns null, a new `unsubscribe_token` (so old email links stop working), and the new `people.deleted_at = now()` ([section 15](#15-data-model-changes-several-pages-depend-on)).
   - Frontend after it lands: `deletePeople` keeps calling `cancelMemberSubscription` first for anyone with a live subscription, then one `delete_people` call per batch of 200 instead of `remove_member`.
   - Every people read must skip tombstones: People list, Command K (`src/features/search/queries.ts`), add/import matching by email, `complete_join` (find by email), and Payments (`src/app/admin/payments/load.ts` people reads and `src/features/payments/queries.ts`: select `deleted_at` and leave tombstones out of the name map, so the existing `DELETED_PERSON` rendering in `payments/parts.tsx` shows "Deleted person").
   - Don't hard-delete people ever: `payments.person_id` and `subscriptions.person_id` are `on delete set null` (`20261124000100_payments.sql`), which would turn their payments into "Not linked". Change both FKs to `on delete restrict`.
   - **Undo of Add person becomes dangerous.** `MemberDirectory.tsx` undoes an add with `deletePeopleAction([id])`. `add_member` reuses an existing `people` row, so undoing the add of a former member or survey respondent would tombstone their history. Make `add_member` return whether it created the person (`returns table (result text, person_id uuid, created boolean)`) and have Undo call `remove_member` unless `created`.
2. **Record, edit and delete payments, with a tier.** BLOCKER (27 Nov: cash and e-transfer payers must count under a tier), L.
   - Seen: Payments tab "Record payment" and edit (`PaymentDialog` in `dialogs.tsx`: Amount, Date, Tier, Paid by (E-transfer, Cash or Cheque), This pays for, Note). Gates in `MemberDirectory.tsx`: `onRecordPayment` and `onEditPayment` (`real ? undefined`), `tiers={real ? undefined : demoTiers}`; `toPayment` in `real.ts` sets every payment to `method: "online"`.
   - Backend: the `payments` columns in [section 15](#15-data-model-changes-several-pages-depend-on) (`method`, `note`, `gift`, `tier_id`, `recorded_by`, nullable `paypal_transaction_id`), then:
     - `record_manual_payment(p_person_id uuid, p_amount_cents integer, p_paid_on date, p_method text, p_tier_id uuid, p_note text, p_gift boolean default false) returns uuid`. Rules: `p_amount_cents > 0`; `p_method in ('cash','cheque','etransfer')`; `p_paid_on` not after today in America/Toronto; the person has a membership. Inserts `kind = 'payment'`, `currency = 'CAD'`, `paid_at = p_paid_on` at 12:00 America/Toronto, `fee_cents = 0` (never null: `load.ts` treats a null fee as unknown and Raised shows a dash), `recorded_by = current_person_id()`. When `p_tier_id` is set and not a gift: sets `memberships.tier_id`, `tier_chosen_at`, inserts a `tier_chosen` member event. Sets `memberships.ends_at = greatest(ends_at, p_paid_on) + interval '12 months'` (confirm, section 22).
     - `update_payment` and `delete_payment` for manual rows: one signature for People and Payments, in section 6, item 15. This only fixes a mistaken entry; it is not a refund.
   - Wiring: `page.tsx` loads `listTiers()` (`src/features/tiers/queries.ts`) into `PeopleInitial`; pass them as `tiers`; `listPayments` (`src/features/members/queries.ts`) selects `method, note, gift, tier_id`; `real.ts` maps them.
   - Payments must count manual payers too (section 6, item 4).
3. **Add person: tier and first payment; Tier column on import.** NEEDED soon, M.
   - Gates in `MemberDirectory.tsx`: `tiers={real ? undefined : demoTiers}` and `payments={!real}` on `AddMemberDialog`, and `tiers` on `ImportMembersDialog`.
   - Backend: `set_member_tier(p_person_id uuid, p_tier_id uuid) returns text`: `'updated' | 'not_member' | 'unavailable' | 'paypal'` (unknown or deleted tier; admins can't newly put someone on a deleted tier; `'paypal'` for anyone with a live PayPal subscription, whose tier only changes by cancelling and joining again). Admin only. Sets `memberships.tier_id`, `tier_chosen_at = now()`, inserts `member_events` `tier_chosen` with `tier_id` and `tier_name`. Null clears the tier: add a `tier_cleared` event kind or log nothing (the `tier_chosen_has_tier` check needs a name). `choose_tier` is the member's own and refuses a second choice, so admins need this one.
   - Better: one transaction. `add_member(p_email, p_first_name, p_last_name, p_tier_id uuid default null, p_first_payment_cents integer default null, p_first_payment_method text default null, p_joined_at, p_join_emails)`, and `add_members` rows gain `first_name`, `last_name`, `tier_id`.
   - Import: an unknown tier name flags the row in the browser; blank means no tier; no tiers are created.
4. **Cancel membership (admin).** BUILT (#104): `cancel_memberships`, `membership_cancellations`, the Cancelled filter, badge, banner, spreadsheet column and Activity line. A cancelled person who comes back through `/join` or Add person gets a new membership; Activity shows "Cancelled membership" then the new join.
5. **Community survey tab in the person panel.** NEEDED soon, S (frontend only; the backend exists).
   - Gates: `DEMO_DATA &&` on the tab and its panel, and `onOpenSurvey`, in `MemberSheet.tsx`. `listPersonResponses(personId)` (`src/features/community-survey/queries.ts`, RPC `survey_person_responses(p_person_id uuid) returns jsonb`, admin-checked, returns `ResponseDetail[]`) exists but isn't called.
   - Wiring: `loadPerson` (`members/actions.ts`) calls it in its own try/catch; add `survey: ResponseDetail[] | null` to `PersonDetail` (null = failed); `real.ts` `withDetail` maps it; `surveyFailed` (`MemberSheet.tsx`) reads that flag instead of the lab.
   - Linking a response to someone added after they filled in the intake form is BUILT (`20261129000100_link_survey_responses.sql`, a trigger on `people`), not yet applied anywhere.
6. **Edit person (pencil).** NEEDED soon, S–M.
   - Gate: `onEditDetails: real ? undefined` in `MemberDirectory.tsx`; `EditDetailsDialog` (`dialogs.tsx`: first name, last name, email, address).
   - Backend: `update_person(p_person_id uuid, p_first_name text, p_last_name text, p_email text) returns text`: `'updated' | 'email_taken' | 'invalid_email' | 'not_found' | 'admin_email_locked'`. Admin only. Trims; first name required; email lowercased and trimmed. Refuses an email change for anyone in `admins` (their sign-in address; decided 9 Nov: remove and re-add instead). After an email change, re-run `apply_suppression(person)`; the existing `clear_bounce_on_email_change` trigger clears the bounce. `people.address text` only if the PM keeps the address field (nothing stores it today).
   - Confirm with the PM whether member emails are editable at all (section 22).
7. **"Added without payment" filter and "Joined via …".** NEEDED soon, M.
   - Gates in `MemberDirectory.tsx`: `membershipOptions` (drops `unpaid` on real data) and `membershipsOf` (needs `howJoined`); `real.ts` sets `howJoined: ""` and writes a plain "Joined".
   - Backend: `memberships.source` and `source_detail` ([section 15](#15-data-model-changes-several-pages-depend-on)), returned by `listDirectory` and as the body of the `joined` timeline row. "Added without payment" = source in (`admin`, `import`) and no payment.
8. **Last emailed column.** LATER, M. Gate: `optionalColumns` in `MemberDirectory.tsx` (drops `emailed` on real data). Backend: per person, newest `email_sends.sent_at` with `status = 'sent'`: a view `person_last_emailed(person_id, last_emailed_at)` or a `people.last_emailed_at` set by `record_send_result`. Add `lastEmailedAt` to `DirectoryPerson`.
9. **Email bodies in Activity.** LATER, M. Gate: `EmailBody` in `MemberSheet.tsx`. The rendered email isn't stored (`email_sends` has only `subject_override` and `body_override`). Add `email_sends.sent_subject text, sent_body text` (rendered text without the footer), written by the run route through `record_send_result`, and `email_send_body(p_send_id uuid) returns table (subject text, body text)`, admin only.
10. **Undo for unsubscribe and import.** LATER, M.
    - `undo_admin_unsubscribe(p_person_ids uuid[]) returns integer`: clears `unsubscribed_at` only where `unsubscribe_reason = 'admin'`, by this admin, within 10 minutes. Needs `subscription_events.actor_id`.
    - `unsubscribe_members(p_person_ids uuid[]) returns integer` (one transaction instead of 20 parallel `unsubscribe_member` calls).
    - `add_members` returns `person_id` and `created` per row, so import Undo can `remove_member` the created ones.
    - No Undo for delete or tag delete (recommended; section 22).
11. **Who did it, in Activity.** LATER, S. `member_timeline` returns `null::uuid as by_person_id` for `member_events` (`20261117000000_membership_tiers.sql`). Add `member_events.by_person_id` (set from `tag_events.by_person_id` in the `tag_added` trigger, and from `membership_cancellations.cancelled_by`) and `subscription_events.actor_id`.
12. **Tag order (drag).** LATER, S. Gate: `reorderable={DEMO_DATA}` in `MemberSheet.tsx`. `member_tags.position integer not null` (backfill by `added_at`), `set_member_tag_order(p_person_id uuid, p_tag_ids uuid[]) returns void` (the list must equal the person's tags).
13. **Who last edited the note.** LATER, S. No migration: select `member_notes.updated_by` in `getMember` and map `by: note.updatedBy ?? note.createdBy` in `real.ts`.
14. **Gifted membership tag and Activity line.** Built on demo data, hidden on real data. Spec: [gaps/gifted-memberships.md](./gaps/gifted-memberships.md), section 0. Comes with `payments.kind = 'gift'`.
15. **Scale.** LATER, M. `listDirectory` reads every membership, payment and referral per load and the browser filters. Add `person_contribution` (sum of CAD payments per person) or a paged `directory_page(…)` past ~5,000 people.
16. **Activity, the PM's list (28 Nov).** NEEDED soon, M. Activity shows only: emails, payments in every state, how they joined, referrals, one line per tag save, community survey answers, cancelled, unsubscribed, resubscribed, an email bounced, name edited, email edited. Not shown: tier chosen, "Email address fixed" (`bounce_cleared`), and a payment's matching (that's on the panel's Payments tab). Edit rules per payment state: `docs/product/payment-edit-states.md`, one rule in `src/features/payments/editRules.ts` for People and Payments. Real data already shows emails, PayPal payments and chargebacks, referrals, tag saves, cancelled and the plain join line. Missing, hidden with real data:
    - Declined card, retrying, payments stopped: `loadPerson` reads the person's `subscriptions` (`status`, `failed_attempts`, `last_failed_at`), or the declined `payments` rows (section 6, item 10).
    - Gift portion of a PayPal payment: `payments.kind = 'gift'` (section 6, item 11).
    - "Came in not linked, matched to them by …" on the panel's Payments tab: `payments.matched_by`, `matched_at` (section 6, item 6).
    - "Name edited" / "Email edited" ("Was <old> · By <admin>"): `update_person` (item 6) inserts `member_events` `name_edited` / `email_edited` (add both to the kind check) with the old value and `by_person_id`; `member_timeline` returns them.
    - Join source: item 7.
    - Survey lines: item 5.
    - Tag saves are grouped in the browser (same admin, within two minutes). Exact: `set_member_tags(p_person_id uuid, p_add uuid[], p_remove uuid[]) returns text`, one call per save, writing `tag_events.save_id uuid` on each row and returning it in `member_timeline`.

**Bugs or mismatches**

- `listPayments` (`src/features/members/queries.ts`): sums every currency as dollars; Payments counts CAD only. Add `.eq("currency", "CAD")`.
- `addPerson` and `importPeople` (`actions.ts`): `add_member` splits one name at the first space ("Mary Ann" "Smith" → "Mary" "Ann Smith"). Add `p_first_name`, `p_last_name`.
- `add_member` keeps the old name on conflict, so a corrected name is silently ignored. Update names when given.
- After adding, the row shows `subscribed: true` even when `apply_suppression` marked them unsubscribed. Return the state from `add_member`.
- `tagMembers` / `untagMembers` take unbounded id lists. Chunk at 500 in `saveTagChanges` (`MemberDirectory.tsx`) or cap in the RPC.
- `tags.name` has `check (length(name) <= 60)`; `create_tag` / `rename_tag` raise a check violation shown as "Couldn't save". Return `'too_long'` and put `maxLength={60}` on the inputs.
- `rename_tag` returns `'renamed'` for an id that doesn't exist. Add `if not found then return 'not_found'`.
- On real data the Tier filter only lists tiers someone holds, alphabetically (`known` is empty off demo data in `MemberDirectory.tsx`). Pass `listTiers()` through `PeopleInitial`.
- The delete dialog's "pays for a membership" warning (`isPaying`) means "has any payment". Add "has a live subscription" to `DirectoryPerson`.
- `deletePeople` runs 20 PayPal cancels in parallel; PayPal rate-limits. Use 5, as `cancelMemberships` does.
- `actions.ts` `refresh()` revalidates `/admin/people/<id>`, which doesn't exist. Harmless.

---

## 3. Tags (`/admin/tags`)

**Works on real data today:** everything on the page: the list with colours, create, rename, recolour, delete, people per tag, and which automatic emails use each tag (`create_tag`, `rename_tag`, `set_tag_color`, `delete_tag`, `listDirectoryTags`, `countPeopleByTag`, `listAutomaticEmails`).

**Missing backend**

1. **`tag_people_counts`.** DONE (1 Dec, `20261202000300_tag_counts.sql`). Was: NEEDED soon (scale), S. `countPeopleByTag` (`src/features/tags/queries.ts`) reads one row per membership. Add `tag_people_counts() returns table (tag_id uuid, people integer)`, admin only: `select mt.tag_id, count(distinct mt.person_id)::integer from public.member_tags mt join public.memberships m on m.person_id = mt.person_id group by mt.tag_id`. Then `countPeopleByTag` is one `rpc` call reduced to `Record<string, number>` (missing tags read as 0).
2. **Cancelled people and tag counts.** LATER, S. Cancelled people show in People since #104, but tag counts count current members only, and the People link from a tag leaves Cancelled out on real data (`EVERY_MEMBERSHIP` in `tags/parts.tsx`), so the two agree. To count cancelled people too, change both together: join `membership_cancellations` in the count and drop the `DEMO_DATA` check on `EVERY_MEMBERSHIP`.
3. **`delete_tag` refuses for removed condition rows.** NEEDED soon, S. Not safe as written below (checked 1 Dec): `automatic_email_matches` and the editor's Send to box read the lists whatever `rows` says, so stripping a "removed" list can widen a draft from "people with tag A" to every member. Fix the page instead: have `emailUsesByTag` count a list whether or not its kind is in `rows`, so Delete is disabled whenever `delete_tag` would refuse. Original note: The latest `delete_tag` (`20261112000000_automatic_emails_editor.sql`) returns `'in_use'` when `conditions.only/never/require` hold the tag even if that kind isn't in `conditions.rows`. The page enables Delete and the click fails. Fix: count a list only when `conditions->'rows' ? '<kind>'`, keep `trigger_tag_id = p_tag_id`, and strip the tag from leftover lists on every email, not only trashed ones.
4. **Deleting a tag with many people.** LATER, S. `delete_tag` calls `untag_members` for everyone (one `tag_events` row each, slowly). Bulk insert then delete.

**Bugs or mismatches:** the `rename_tag` and 60-character items under People. `tags/parts.tsx` hides "Stone" on real data on purpose (the grey is stored as `stone`); not a gap.

---

## 4. Outbox (`/admin/outbox`)

**Works on real data today:** For review, Scheduled, Past due and Couldn't send (`outbox_upcoming`, `outbox_not_sent`, paged), the calendar, the person panel, approve, delete, edit and reset through `/api/outbox/commit` with a 9-second Undo in the browser, and `?tab=`.

**Missing backend**

1. **Undo is browser-only.** NEEDED soon, M. `HOLD_FOR = 9000` (`src/features/outbox/commit.ts`). A delete held in the browser at 10:30 misses the run, so the email still goes. Either refuse or flush holds within ~10 seconds of the run, or write changes at once and make Undo a reverse RPC.
2. **Resend a bounced send.** NEEDED soon once bounces are detected (section 16, item 6). `canResend: false` is hard-coded (`OutboxPage.tsx`, `_outboxData.tsx`, `_longText.ts`). `resend_send(p_occurrence_id uuid, p_person_id uuid) returns void`: admin only, moves a `not_sent` / `bounced` send back to `pending`, `55000` if it already left the tab. Add `{ kind: "resend", items }` to `OutboxChange` and the commit route. M.
3. **Edit conflicts, validation and rate limits** (lab-only states). LATER, M. `edit_send` (`20261111000000_automatic_emails.sql`) is last-write-wins: add `p_expected_updated_at` and raise `40001` with the other version; reject an empty body; cap body size.

**Bugs or mismatches**

- `src/app/api/outbox/commit/route.ts`: the first RPC error returns 500 for the whole batch although earlier changes saved. Return a result per change.
- `src/features/outbox/queries.ts`: "after the send" falls back to `torontoHour() >= 11` when `email_runs` has no row; wrong on a day the run failed. Fixed by the run always calling `finish_email_run` (section 16).
- `outbox_upcoming` computes every email's sends for one email's page. Add `p_email_id`. LATER, S.

---

## 5. Automatic emails (`/admin/automatic-emails`)

Split by a tag was removed from the product (PM, 28 Nov); see [migrations.md](./migrations.md).

**Works on real data today:** list, tags, backup text, footer, new email, autosave, publish and unpublish, trash, duplicate, audience count for published emails (`getEmailOutbox`), send once on a set date (#103).

**Missing backend**

1. **Tier audience rows (Tier, Exclude tier).** NEEDED soon, M. Gates: `tiersOn = DEMO_DATA && !real` (`EmailEditor.tsx`), `tiersOn` in `EmailList.tsx`, `_real.ts` drops tier rows, `toDesign` returns `tiers: []`. Backend: `conditions` gains `"tiers": [uuid]` and `"not_tiers": [uuid]` (rows kinds `tier`, `not_tier`). `validate_conditions` accepts and casts them. `automatic_email_matches` filters on `memberships.tier_id`: people without a tier never match Tier and are never excluded by Exclude tier. Deleted (archived) tiers keep their ids and still match. Then load tiers in `page.tsx`, add `tiers` / `notTiers` to `Audience` (`model.ts`), and remove the gates. Step-by-step SQL: [gaps/automatic-emails.md](./gaps/automatic-emails.md), "Send by tier". "Gifted membership" as one more tier value: [gaps/gifted-memberships.md](./gaps/gifted-memberships.md), section 0.
2. **Send test to my inbox.** NEEDED soon, S. Button in `EmailDialogs.tsx` ("Send test to my inbox", demo only). Server action `sendAutomaticEmailTest(emailId: string, personId: string | null): Promise<ActionState>`: `requireAdmin()`, renders with `renderDelivery` using that person's (or sample) fields, sends only to the signed-in admin, subject prefixed "[Test]", unsubscribe link points at a harmless page, rate-limited (e.g. 10 an hour per admin). Never calls `record_send_result`.
3. **Audience preview for drafts.** NEEDED soon, M. UI ready: `real.eligible` (`EmailEditor.tsx`), `EligibleAccordion` (`AutomaticEmails.tsx`, `!real`). `automatic_email_preview(p_patch jsonb) returns table (person_id uuid, full_name text, email text, due_on date)`: people whose trigger has happened and whose send date is ahead, under the unsaved rule. Admin only.
4. **"N people missed this email while it was unpublished".** LATER, S. `confirmCopy` in `AutomaticEmails.tsx` (`if (!real)`). `automatic_email_missed(p_id uuid) returns integer`.
5. **Images and attachments.** NEEDED soon, L. Gates: `files={false}` (`EmailEditor.tsx`), the attachment check skipped (`AutomaticEmails.tsx`). A Supabase Storage bucket (public read, since mail clients fetch images; admin-only write), `uploadEmailImage(file): Promise<{ url: string }>` (HTTPS URL; JPEG/PNG/GIF/WebP; size cap), `automatic_emails.attachments jsonb` plus nodemailer `attachments`, and a cleanup job for unused uploads. Rendering already allows `emailImage` with https `src`.
6. **A renewal reminder.** LATER, M–L. A `before_end` trigger evaluated against `memberships.ends_at`, and variables `tier_name`, `renewal_date`, `renewal_amount` (`src/features/email-editor/variables.ts`). Needs `ends_at` kept up to date first (section 15). Until then the user guide's workaround is "11 months after joining".

**Bugs or mismatches**

- `trash_automatic_email` raises `55000` when already trashed, so a retried trash returns 500. Return success.
- `trashAutomaticEmail` server action (`src/features/automatic-emails/actions.ts`) is unused.
- No server-side size or shape check on email content. `automatic_emails.subject` is capped at 300 characters, but `body` and `subject_doc` (jsonb) are stored as sent by `save_automatic_email` and `edit_send`, at any size and any shape. Rendering escapes text, so it's not an injection risk, but a huge or malformed body breaks the editor and the run. Check `jsonb_typeof(body) = 'object'`, `body ->> 'type' = 'doc'` and a size cap (e.g. `pg_column_size(body) <= 200000`) in both. NEEDED soon, S.

---

## 6. Payments (`/admin/payments`)

Cancelling ends the membership at once (decided 27 Nov, confirmed 29 Nov, built in #104). Nothing creates a `cancelling` subscription any more; `load.ts` still counts an old `cancelling` row as cancelled.

**Works on real data today:** Overview (Raised net of fees and chargebacks, Active members, the Earned chart by week/month/quarter/year), Transactions (search, Type, linked/not linked, paging, details sheet), the spreadsheet (built in the browser) and Match (`assign_payment`). PayPal subscription payments only, read by `load.ts` 1,000 rows at a time. Tiers are edited on the Join page now (`/admin/payments?tab=tiers` redirects there; section 8).

**Missing backend**

1. **The PayPal fee is never back-filled.** BLOCKER, S. `load.ts` turns a null `fee_cents` on a payment into `NaN`; any range with one shows Raised as "–" ("PayPal hasn't sent the fee for N payments"), forever. Cause: `saleCompleted` (`webhook.ts`) upserts with `ignoreDuplicates: true`, so a later event with the fee never updates. Fix in [section 17](#17-paypal), item 4.
2. **Tier on every payment.** BLOCKER, S–M. Hidden on real data: the Earned by tier card (`showTiers` in `PaymentsPage.tsx`), the Tier column, Tier filter and spreadsheet column (`data.live` checks in `parts.tsx`), `?tier=` (`url.ts`). Backend: `payments.tier_id` ([section 15](#15-data-model-changes-several-pages-depend-on)), set by the webhook from `subscriptions.tier_id` (which joins set since #106), copied by refunds/chargebacks from the original sale, set by `assign_payment` from the member's tier, and back-filled. Then `load.ts` reads `tierId: p.tier_id` (`Payment.tierId: string | null`) and the gates go.
3. **What each person pays.** NEEDED soon, S. `load.ts` sets `Person.pays` to the tier's current price, wrong after a reprice. For a join since #106 the real price is `tier_plans.price_cad` for the subscription's `paypal_plan_id`; read that, and `subscriptions.tier_id` for a cancelled person's tier.
4. **Manual payers count as members.** BLOCKER (with section 2, item 2), S. In `load.ts` someone with no subscription gets status `pending` and is never counted in Active members. Rule: active on a date = has a membership and (a live subscription, or `ends_at >= date`). Set `Person.status = 'active'`, `nextPaymentAt = ends_at`. Read `payments.method` into `Payment.method`; the "Paid by" filter and spreadsheet column are hidden on real data until then (`url.ts`, `parts.tsx`).
5. **Payer email and suggestions for Match.** NEEDED soon, S–M. `payments.payer_email` exists but the webhook never writes it, so unmatched rows say "No email from PayPal" and Match has no suggestions (`MatchDialog`). See [section 17](#17-paypal), item 6. Plus `suggest_payers(p_payment_id uuid) returns table (person_id uuid, full_name text, email text, score numeric)`, admin only: rank by exact lower email, then name tokens against the payer name, then amount equal to their subscription price.
6. **Undo a match.** NEEDED soon, S. No Undo on real data (`PaymentsPage.tsx`, "There's no unassign_payment yet"). `unassign_payment(p_payment_id uuid) returns text` (`'unassigned' | 'not_found' | 'not_assigned'`), admin only; clears `person_id` and `tier_id`. Add `payments.matched_by uuid`, `matched_at timestamptz`. Make `assign_payment` return `text` (`'assigned' | 'not_member' | 'already_assigned'`) plus the other admin's name for "Another admin matched this payment to {name}".
7. **Restore a deleted tier.** LATER, S. Removing a tier on the Join page archives it, and nothing can bring it back. If SDC wants that: `unarchive_tier(p_tier_id uuid) returns text` (`'restored' | 'name_taken' | 'not_found'`; the unique index on active names can block it), and a way to list archived tiers on the Join page.
8. **Tier price history.** NEEDED soon, M. `update_tier` (`20261117000000_membership_tiers.sql`) changes the price in place. Rule: a new price applies to new members only. Since #106 a new price gets a new PayPal plan the first time someone picks it, and existing subscribers keep theirs (`tier_plans`, one row per tier and price, with no dates). For Payments' tier breakdowns add `tier_price_history (tier_id uuid, price_cad integer, until date)` written by `update_tier`, and load it into `Tier.history: { price: number; until: string }[]` (oldest first; `data.ts`).
9. **"PayPal is behind" / "isn't set up" notice.** NEEDED soon, S–M. `PageNotices` (`states.tsx`), `Chart.tsx`, `parts.tsx`; `load.ts` never sets it. No table: read `paypal_events` (unprocessed rows with an error, or no events for N days while subscriptions are active) → `behind`; missing PayPal keys or webhook id → `not_set_up`. Add `paypal: { status: 'ok' | 'behind' | 'not_set_up'; completeThrough: string }` to `LiveInfo` (`data.ts`).
10. **Declined payments in Transactions.** NEEDED soon, M. The "Declined" type is hidden on real data (`url.ts`, `parts.tsx`). `paymentFailed` (`webhook.ts`) only bumps a counter. Write a `payments` row: `kind = 'declined'`, `amount_cents = 0`, `fee_cents = 0`, tier and person from the subscription, `paid_at` = event time, `paypal_event_id` = the event id (new column, since there's no transaction id). Also handle `PAYMENT.SALE.DENIED`. Declined rows never count as money.
11. **Gifted memberships card and Gifted type.** LATER (gifts stay off until [gaps/gifted-memberships.md](./gaps/gifted-memberships.md) is done), M. Hidden on real data (`parts.tsx`, `url.ts`). The split into `payment` and `gift` rows is specified there.
12. **Raised by signup link.** LATER, M. `load.ts` returns `sources: []` (the Sources card draws only when non-empty). Since #106 `complete_join` writes the person on the signup link's `join` event (`signup_link_events.person_id`), and links can't be deleted, so a person's link can be read from there; or add `memberships.signup_link_id` (section 15), copied to `payments.signup_link_id` at insert. Shape: `Source { id: string; name: string }[]`, `Person.sourceId`.
13. **Sandbox rows in production.** NEEDED soon, S. `tier_plans` has `live`, but `payments` and `subscriptions` have no environment. Add `env text not null default 'live' check (env in ('sandbox','live'))` from `paypalEnvironment()`, and filter `env = 'live'` in production, or keep separate databases and say so.
14. **Server-side totals.** LATER, L. Past ~20,000 payments: `payments_numbers(p_from date, p_to date)`, `payments_series(p_from, p_to, p_bucket text)`, `payments_by_tier(p_from, p_to)`, `payments_page(…)`, all America/Toronto, returning null (never 0) for an unknown fee.
15. **Edit and delete a manual payment.** NEEDED soon (with item 4), S. Demo only: `PaymentsPage.tsx` passes `onEdit` to `PaymentSheet` only off real data; People's Payments tab has the same edit (section 2, item 2). One signature for both pages:
    - `update_payment(p_payment_id uuid, p_tier_id uuid, p_amount_cents integer, p_paid_on date, p_method text, p_note text default null) returns text` (`'updated' | 'not_found' | 'not_manual' | 'invalid'`), admin only; refuses PayPal rows (`method = 'online'` or `paypal_transaction_id is not null`); `p_amount_cents > 0`; `p_method in ('cash','cheque','etransfer')`; writes an activity or audit row (admin, old and new tier and amount).
    - `delete_payment(p_payment_id uuid) returns text`: `'deleted' | 'not_found' | 'not_manual'`. A mistaken entry only; not a refund.
    - Details: [gaps/payments.md](./gaps/payments.md), item 9.

**Bugs or mismatches**

- `20261124000100_payments.sql`: `paypal_transaction_id text not null unique` blocks manual, gift and declined rows. Make it nullable and add `check (method <> 'online' or paypal_transaction_id is not null)`.
- The `kind` check lists `payment, refund, reversal`; the frontend's `PaymentKind` also has `gift`, `declined`.
- The `payment_sign` check `(kind = 'payment') = (amount_cents >= 0)` blocks gifts and zero-amount declines. Replace with `(kind in ('payment','gift') and amount_cents > 0) or (kind in ('refund','reversal') and amount_cents < 0) or (kind = 'declined' and amount_cents = 0)`.
- `subscriptions.person_id`, `payments.person_id` `on delete set null` → `on delete restrict` (section 2, item 1).
- `assign_payment` returns void and raises `22023` with two messages; `matchPayment` (`src/app/admin/payments/actions.ts`) tells them apart by regex on the message. Return text codes (item 6).
- `src/features/payments/queries.ts`: `listMemberPayments` and `listUnmatchedPayments` (with `paidThisYearCents`, which sums every currency, gross) are unused; `src/features/tiers/actions.ts` and `TiersSection.tsx` are unused. Delete.
- A sale in another currency is dropped from the page (`load.ts`, CAD only). Fine, but say so in the details.

---

## 7. Signup links (`/admin/signup-links`)

**Works on real data today:** list (`signup_link_counts`), create (`create_signup_link`), QR, copy, spreadsheet, click counting from `/join` (`record_signup_link_click`), and joins: `complete_join` counts the join on the server once someone has paid, with the person (#106; `record_signup_link_join` is revoked).

**Missing backend**

1. **Raised per link.** LATER, S. Add `raised integer` (whole dollars, net of fees; say so) to `signup_link_counts`, from `signup_link_events.person_id` (section 6, item 12).

**Bugs or mismatches**

- `src/features/signup-links/links.ts`: links use `NEXT_PUBLIC_JOIN_URL` (baked in at build). Unset, they use the address the admin has the portal open on (2 Dec: the Vercel project's own production domain turned out to be one nobody uses). `join.socialdevelopmentcentre.ca` doesn't exist. Before any QR code is printed: pick SDC's address for the join page (e.g. `join.waterlooregion.org`), point its DNS at the Vercel project, add it as a domain there, and set `NEXT_PUBLIC_JOIN_URL` to `https://<it>/join`.
- No delete by design (slugs are fixed by `keep_signup_link_slug`).

---

## 8. Join page (`/admin/join-page`) and the public join flow

**Works on real data today:** `/admin/join-page` reads `get_join_page()` and publishes with `publish_join_page()` (content and tiers together); `/join` and `/join/thank-you` read `get_join_page()` and fall back to today's copy (`DEFAULT_JOIN_PAGE`) when nothing is published or the read fails. `/join` takes a real payment: Pay with PayPal starts a yearly subscription, and PayPal confirming it makes them a member (#106). Spec: [docs/backend/join.md](../backend/join.md).

**Missing backend**

1. **Join page content and tiers.** BUILT (`20261128000400_join_page.sql`, tests in `supabase/tests/join_page.test.sql`). Spec: [gaps/join-page.md](./gaps/join-page.md). Swapping or rotating tiers' names in one publish works since `20261202002010_swap_tier_names.sql`.
2. **Joining without signing in.** BUILT (#106): `startJoin` (`src/features/join/actions.ts`) makes the tier's yearly plan the first time it's picked (`tier_plans`), creates the subscription and saves who's joining (`begin_join`, `join_requests`); `complete_join` (from the webhook or `/join/thank-you`, whichever comes first) finds or adds the person, sets the tier, links early payments, counts the signup link's join and credits the referral. Tests: `supabase/tests/join.test.sql`. Left:
   - **Never run against PayPal.** `createYearlyPlan`, `createSubscription` and the webhook path are typechecked only. Do one sandbox join before live keys. BLOCKER, S.
   - **`memberships.ends_at` isn't moved by payments** (section 15). BLOCKER, S.
   - **A cash member who pays online is charged at once.** `complete_join` keeps their membership and sets the new tier, but nothing delays the first charge to their current `ends_at` (PayPal `start_time`). NEEDED soon, S.
   - **Rate limit per IP.** `begin_join` refuses a sixth join for one address within an hour; nothing limits by IP. NEEDED soon, S.
   - **Remove the old single plan:** `PLANS` and `PAYPAL_PLAN_ID_INDIVIDUAL` (`src/features/payments/config.ts`), with the old member area (section 12, item 4).
   - **Tier edits don't reach PayPal.** A new price gets a new plan the next time someone picks it, which is right. A rename leaves the PayPal plan's old name ("Gold membership" on the approval page and receipts), and deleting a tier leaves its plan active in PayPal (`startJoin` refuses archived tiers, so no new join can use it). LATER, S.
   - **Gifted memberships stay off.** The "Support gifted memberships" checkbox is behind `giftEnabled`, on only on the design page. [gaps/gifted-memberships.md](./gaps/gifted-memberships.md) lists what has to exist first.
3. **Community photo** (the refer page's banner; on the Join page since 28 Nov). LATER, L. Spec: [gaps/join-page.md](./gaps/join-page.md), "Community photo". Hidden on real data: `JoinPageLive.tsx` passes no `photo` prop.

---

## 9. Community survey (`/admin/community-survey`) and `/survey/[token]`

**Works on real data today, once its migrations are applied** (not on sdc-dev yet; [migrations.md](./migrations.md)): the whole admin page (insights, responses, sends, the questions editor: `save_survey_draft`, `discard_survey_draft`, `publish_survey_draft`), personal survey links in emails, and the public survey (`survey_open`, `survey_save_answer`, `survey_view_question`, `survey_finish`; rate limit 120 writes a minute per invite; closed after 60 days or when not a member). The only gate is the demo branch in `page.tsx`.

**Community survey link in emails.** NEEDED, not BLOCKER: the rest of launch works without it. It becomes a BLOCKER only if the survey is sent at launch.
- The chip is in the editor's "@" menu in demo and real mode (one shared list, `src/features/email-editor/variables.ts`). On real data it needs `20261126000000_community_survey.sql` and `20261128000500_email_deliveries_survey_link.sql`.
- The daily run calls `create_survey_invites()` after `prepare_due_sends()` and before sending.
- End-to-end check, not done yet: a sent email holds a working personal `/survey/<token>` link, and a send with the chip but no invite is held, not sent without it.

**Missing backend**

1. **Filters the page shows but the backend ignores.** NEEDED soon, M (or hide them on real data first, S). `filterArgs` (`queries.ts`) sends only `p_period`, `p_version`, `p_tag`, and `view.ts` passes only the first tag. Joined, Membership, Not tagged, Interests, Ways, Location and Availability (`components/filters.tsx`) do nothing; counts are wrong. Add to `survey_scope`, `survey_answers_insights`, `survey_responses_list` and `survey_sends_insights`: `p_tags uuid[]`, `p_tag_mode text`, `p_not_tags uuid[]`, `p_joined_op text`, `p_joined_from date`, `p_joined_to date`, `p_membership text[]` (default subscribed), `p_interests text[]`, `p_ways text[]`, `p_location text[]`, `p_availability text[]`. Spec: [docs/backend/community-survey.md](../backend/community-survey.md).
2. **Download spreadsheet.** LATER, M. The real page never passes `onDownload`. `survey_responses_export(<same filters>) returns jsonb` (`ResponseDetail[]` across versions) plus an xlsx writer (none in the dependencies) or CSV.
3. **Ranking spread and one response against everyone.** LATER, M. `survey_answers_insights` doesn't return `RankAverage.positions` or per-response `ChoiceCount`.
4. **Person panel tab.** See section 2, item 5.

**Bugs or mismatches**

- `src/app/survey/[token]/page.tsx`: `openInvite` throws on any RPC error and the page has no handling, so an outage shows the generic error page. Catch it and show a `SurveyMessage` with Try again. S.
- "Opened" counts include link scanners (`link_opened` at most once per 10 minutes). Known, accepted.
- Intake labels are matched as text into survey choices (`survey_intake_choice`). Changing `src/features/intake/copy.ts` labels silently turns mirrored answers into Other; keep `tests/community-survey.db.spec.ts` passing.

---

## 10. Admins (`/admin/admins`)

**Works on real data today:** list, invite (`add_admin`), resend invite (`resendSignInLink`), remove or leave (`remove_admin`, last-admin guard). Invite and Resend invite say so when the email didn't send (#106). The `DEMO_DATA` checks in `AdminsPage.tsx` and `page.tsx` only switch between demo and real calls; nothing is hidden.

**Missing backend:** none.

**Bugs or mismatches**

- `remove_admin` keeps no record of who removed whom. LATER.

---

## 11. Settings (`/admin/settings`)

**Works on real data today:** your name (`update_own_name`), your email (read-only), the email footer and refer-link words (`set_email_footer`), 12 of the 13 email alerts (`admin_alert_settings`, `set_admin_alerts`, from #102; Membership cancelled since #104), theme, Developer mode (this browser only), delete your account (`remove_admin` on yourself).

**Missing backend**

1. **Email alerts: Tier changed stays on demo data.** Settings shows the alerts in `ALERTS` (`src/features/notifications/alerts.ts`) on real data; Tier changed isn't there, because nothing writes `pausesOrTierChanges` (section 18). The backend already stores and sends it: once a writer exists, add it to `ALERTS`. S. Details: [docs/backend/notifications.md, "Email alerts"](../backend/notifications.md#email-alerts).
2. **Reply-to address.** NEEDED soon, S. Hidden on real data (`DEMO_DATA` in `SettingsPage.tsx`). Today `REPLY_TO` is hard-coded (`src/features/automatic-emails/footer.ts`). `app_settings (id boolean primary key default true check (id), reply_to text check (reply_to ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'), updated_by uuid, updated_at timestamptz)`, `get_reply_to() returns text` (admin), `set_reply_to(p_email text) returns void` (admin). The run reads it with the secret client and falls back to the constant.
3. **Support row.** S, no backend. Hidden on real data. `SUPPORT_EMAIL = "bsf-support@example.com"` (`SettingsPage.tsx`) is a placeholder; use the contract address (`BSF_SUPPORT_EMAIL` in `src/lib/contact.ts`) and show the row.
4. **Community photo:** moved to the Join page (section 8, item 3).

---

## 12. Member-facing pages

**Works on real data today:** `/refer/[token]` (`referral_page`, `refer_friend`: anon, 10 new referrals per referrer a day, one invite per address ever, never says whether the friend is a member; the friend link is `/join?ref=<referral id>`, credited by `complete_join`), the footer's Unsubscribe, Cancel membership and refer links (`SENT_LINKS` in `src/features/email-footer/doc.ts`; `email_deliveries.can_refer`), `/unsubscribe/[token]` (`unsubscribe_by_token`, `resubscribe_by_token`; opening the page changes nothing; it links to the cancel page), `/unsubscribe/[token]/one-click` (POST), `/cancel/[token]` (#104: reason, confirm, done; `cancelByToken` cancels any PayPal subscription, pending included, then `cancel_by_token`; safe to repeat), `/survey/[token]` (section 9), `/join` (section 8), `/intake-form` (`submit_intake`), `/goodbye` (static, after an admin leaves).

**Missing backend**

1. **The member's cancellation email.** BUILT (1 Dec, `20261201000150_cancellation_email.sql`, `src/features/cancel-membership/email.ts`); the PM still confirms the copy. Was: BLOCKER (promised to SDC on 1 Dec), S. Spec: [docs/backend/system-emails.md](../backend/system-emails.md), section 4. Owners and plan: [checklist.md](./checklist.md), "From the 1 Dec call".
2. **Unsubscribe reason question.** LATER (unless SDC insists), M. `/unsubscribe/[token]` doesn't pass `askReason`. `people.unsubscribe_why text check (unsubscribe_why in ('too-many','not-relevant','done'))`, cleared by `resubscribe_by_token`; `give_unsubscribe_reason(p_token uuid, p_reason text) returns boolean`, anon, sets it only while unsubscribed, keeps the first answer. Don't reuse `unsubscribe_reason` (that's `self | admin | complaint | imported`). Show it in the People panel.
3. **Referral invite emails are never sent.** DONE (1 Dec): sent right after the request and retried by the daily run; see [referrals.md](../backend/referrals.md#invite-emails). Was: BLOCKER if "Email them for me" stays on `/refer`, M. `refer_friend` sets `referrals.invite_requested_at` and the page says "we've taken it from here", but nothing reads it or writes `invite_sent_at`. Add `claim_referral_invites(p_limit integer) returns table (referral_id uuid, friend_email text, friend_link text, referrer_name text)` (service role; re-checks the friend is still emailable: not a member, not unsubscribed, bounced or suppressed; claims with `for update skip locked`) and `mark_referral_invite_sent(p_referral_id uuid) returns void`, called from the daily run. One email ever per address, no reminders, unsubscribe link included, names the referrer, says why they got it.
4. **Retire the old member area.** NEEDED soon, M. `/` (`MembershipCard`: pay, cancel, resume), `/membership/thanks` and `/tiers` all need `requireMember` and a member sign-in, which goes against "only admins sign in". `/join`, `/cancel/<token>` and PayPal's own "manage payments" page replace them. No member can reach them, since members don't sign in. Delete them with `MembershipCard.tsx`, `AutoRefresh.tsx`, `startSubscription`, `cancelMyMembership`, `resumeMyMembership`, `reactivate` and `settlePending` (`src/features/payments/actions.ts`), `planOptions` and `getMyMembership` (`src/features/payments/queries.ts`), `PLANS`, `chooseTier` (`src/features/tiers/actions.ts`), `TierPicker.tsx`, and the `choose_tier` and `list_offered_tiers` RPCs once nothing calls them.
5. **Retention offers on the cancel page.** BUILT (3 Dec, [unsubscribe.md](../backend/unsubscribe.md), "Pay less instead"); needs one PayPal sandbox switch. Was: LATER (the client decides). The design (`/design/cancel-membership`) offers "Switch to a lower tier" and unsubscribing instead; the real page leaves both out. A lower tier needs `change_tier_by_token(p_token uuid, p_tier_id uuid) returns text` plus a PayPal plan revise (section 17, item 1).

---

## 13. Sign-in

**Works on real data today:** the admin magic link (`can_sign_in` via the secret client, `signInWithOtp`, `/auth/confirm` → `verifyOtp` → `record_sign_in` → `is_admin`), 7-day admin sessions, expired and no-access messages.

**Missing backend**

1. **Link scanners burn the sign-in link.** NEEDED soon, S. `/auth/confirm` consumes the one-time token on GET; Microsoft SafeLinks and similar (waterlooregion.org) prefetch it, so the admin sees "expired". Make the email link (`supabase/templates/sign-in.html`) open a page with a button that POSTs to verify.
2. **No app-level rate limit on sign-in emails.** NEEDED soon, S. `sendSignInLink` is a public action. Add a limit per IP and per email (the Gmail daily quota is shared with member emails).
3. **Sign-in links built from the `Origin` header.** LATER, S. `src/features/auth/links.ts` uses the request origin and throws without one. Use `APP_ORIGIN`; check Supabase's redirect allow-list has no broad wildcards.
4. **Member sign-in.** NEEDED soon, S. `/login` with `can_sign_in(…, 'member')` tells non-members "not allowed" (reveals who's a member) and shows placeholders "{SDC contact email}" and two URLs (`src/lib/contact.ts`, `SignIn.tsx`). Turn the member portal off with the old member area (section 12, item 4).

---

## 14. Migrations to apply, in order

The full table, what each adds, what fails without it, and how to apply them: [migrations.md](./migrations.md).

1. **Apply every file in `supabase/migrations/`, in filename order.** Version numbers are unique now (#100, #104), and a fresh database replays from scratch (`supabase/tests/run.sh`). The launch migrations, in order:
   1. `20261120000000_referrals.sql`
   2. `20261121000000_tag_colors.sql`
   3. `20261121000100_automatic_email_description.sql`
   4. `20261121000200_send_to_unsubscribed.sql`
   5. `20261121000300_split_automatic_email.sql` (not needed any more: split by a tag was removed; applying it is harmless)
   6. `20261123000100_referral_names.sql`
   7. `20261124000000_email_footer.sql`
   8. `20261124000100_payments.sql`
   9. `20261126000000_community_survey.sql`
   10. `20261127000000_payments_cancel_at_period_end.sql`
   11. `20261127000100_footer_refer_link.sql`
   12. `20261128000000_admin_notifications.sql`
   13. `20261128000100_payment_notifications.sql`
   14. `20261128000200_admin_alerts.sql`
   15. `20261128000300_automatic_email_date_trigger.sql`
   16. `20261128000400_join_page.sql`
   17. `20261128000500_email_deliveries_survey_link.sql` (after 9 and 11)
   18. `20261129000000_cancel_membership.sql`
   19. `20261129000100_link_survey_responses.sql` (after 9)
   20. `20261130000000_join.sql`
   - Then every later file in `supabase/migrations/`, in filename order. One of them is `20261202002400_survey_intro.sql` (the survey's welcome letter, after 9).
   - Then run `notify pgrst, 'reload schema';`.
2. **sdc-dev** has all of them except 9, 17 and 19, the community survey's three (checked 1 Dec). `supabase db push --include-all` applies those three, in order.
3. **Production:** unknown. Run `supabase migration list` against it first. If it shows payments recorded as `20261124000000` (#100), record `20261124000100` as applied instead of running it again: `supabase migration repair --status applied 20261124000100`.
4. After applying, regenerate `src/lib/supabase/database.types.ts`. Today it matches the migrations.

---

## 15. Data-model changes several pages depend on

Do these as a small number of reviewed migrations. Each line names who reads it.

**people**
- `deleted_at timestamptz` (tombstone; People delete, Payments "Deleted person", Command K, add/import matching, `complete_join`). Every people read skips `deleted_at is not null`.
- FKs from `payments.person_id` and `subscriptions.person_id` → `on delete restrict`.
- Optional: `address text` (Edit person), `unsubscribe_why text` (unsubscribe reason), `last_emailed_at timestamptz` (Last emailed).

**memberships**
- `ends_at date not null` **already exists** (`20261028000000_membership_ends.sql`, default join date + 12 months, `set_membership_end`), but nothing moves it, joins included. It must be the paid-through date:
  - on `ACTIVATED` and every `PAYMENT.SALE.COMPLETED`: `ends_at = (next_billing_time at time zone 'America/Toronto')::date`, through `renew_membership(p_person_id uuid, p_ends_at date) returns void` (service role; only moves forward), or in `complete_join` for the first payment;
  - on a manual payment: `greatest(ends_at, paid_on) + 12 months`;
  - a daily job ends memberships whose `ends_at` plus a grace period has passed and that have no live subscription (cash members who didn't renew, PayPal subscriptions that stopped), through `end_membership(…, 'expired')` (add the source). Grace period: SDC to decide. Without this, a member who stops paying stays a member forever.
  - People shows "Renews {date}" (PayPal) or "Ends {date}" (manual) from it.
- `source text check (source in ('admin','import','signup_link','referral','intake','join'))`, `source_detail text` (link name), `signup_link_id uuid references signup_links on delete set null`. Set by `add_member`, `add_members` and `complete_join` (which has `join_requests.signup_link_id` and `referral_id`). Read by People ("Added without payment", "Joined via"), Payments (Raised by link), the `memberJoins` notification.
- `tier_id` exists. Written by `complete_join` today; also by `set_member_tier` and `record_manual_payment` once they exist.

**Cancelled memberships:** BUILT (#104). `membership_cancellations (person_id, joined_at, tier_id, cancelled_at, cancelled_by, source in ('member','admin','paypal'), reason)`, admin read policy; `end_membership()` moves the `memberships` row there, adds a `cancelled` member event and, unless an admin cancelled, the `cancels` notification. A `memberships` row still means "a member now". `membership_cancellations.person_id` is `on delete cascade`.

**payments**
- `tier_id uuid references tiers(id)` (no cascade, nullable). Back-fill: `update payments p set tier_id = s.tier_id from subscriptions s where s.id = p.subscription_id`.
- `method text not null default 'online' check (method in ('online','cash','cheque','etransfer'))`. PayPal rows are `online`. Cash and cheque are separate values (commit 26c51bb): `PaymentDialog` offers E-transfer, Cash and Cheque, and Payments filters and exports by them. No column exists yet, so there are no rows to split; never add a combined `cash_or_cheque` value.
- `note text`, `recorded_by uuid references people(id) on delete set null`, `matched_by uuid`, `matched_at timestamptz`, `paypal_event_id text`, `dispute_id text`, `signup_link_id uuid`, `env text` (section 6, item 13).
- `paypal_transaction_id` nullable, with `check (method <> 'online' or paypal_transaction_id is not null or kind = 'declined')`.
- `kind` check adds `gift`, `declined`; the `payment_sign` check rewritten (section 6, bugs).
- Fee on chargebacks: store PayPal's dispute fee as `fee_cents` on the `reversal` row when the payload has it.

**subscriptions**
- `tier_id` BUILT (#106), set by `begin_join`. Not set on subscriptions started from the old member area.
- The price: `tier_plans.price_cad` for the subscription's `paypal_plan_id` (joins since #106). No `price_cad` column needed unless the old member area's subscriptions must be priced.
- `gifts_membership boolean not null default false` (gifts; [gaps/gifted-memberships.md](./gaps/gifted-memberships.md)).

**tiers**
- `tier_plans` BUILT (#106): `(tier_id, price_cad, live, paypal_plan_id)`, one PayPal plan per tier, price and environment, made the first time someone picks the tier at that price.
- `tier_price_history (tier_id uuid references tiers(id), price_cad integer, until date)` (section 6, item 8).

---

## 16. Email sending

The daily run (`src/app/api/automatic-emails/run/route.ts`) renders and sends everything: automatic emails, Outbox edits, survey links, the footer links and the alert digest. Fix these before launch, in this order:

1. **Production without SMTP settings.** BUILT (#104): in production the run stops with a 500 when the SMTP settings are missing (`canSend()`, `src/features/automatic-emails/sender.ts`). Set them before launch.
2. **A retried send ignores a new unsubscribe or bounce.** BUILT (`20261202000900_recheck_retried_sends.sql`): a send still `sending` from an earlier run is checked again by `prepare_due_sends` with the first-time rules (unsubscribed, bounced, not a member, no longer matches) and recorded `not_sent` with the same reasons; `email_deliveries()` never hands one out.
3. **Double sends and throughput.** BLOCKER, M.
   - No claim step: two overlapping runs (cron plus `?force=1`, or a retried invocation) send the same rows. Add `claim_sends(p_limit integer) returns <email_deliveries' columns>`: `update email_sends set attempts = attempts + 1, claimed_at = now() where status = 'sending' and (claimed_at is null or claimed_at < now() - interval '15 minutes') … for update skip locked returning …` (new columns `attempts integer not null default 0`, `claimed_at timestamptz`).
   - If SMTP succeeds and `record_send_result` fails (only logged), the email goes again tomorrow. Retry `record_send_result` and reuse the Message-ID.
   - `TIME_BUDGET_MS = 50_000`, `maxDuration = 60`, one new SMTP connection per email: about 25–50 emails a run, and leftovers wait a day (the second cron is skipped by the hour check). Use `pool: true` with a few parallel sends, raise `maxDuration` (Vercel Pro or Fluid), or loop the route until nothing is left.
   - Gmail limits: 500 a day (free) or 2,000 (Workspace), shared with Supabase sign-in emails.
   - An early 500 (deliveries, fallbacks or footer failing) skips `finish_email_run` and `refresh_outbox_notifications`. Wrap so both always run.
4. **The default footer has no mailing address.** BLOCKER (CASL), S. `defaultFooterDoc` (`src/features/email-footer/doc.ts`) says "Mailing address to come". Save SDC's real address in Settings before launch; make the run refuse to send when no `email_footer` row exists.
5. **Links take the request's host.** NEEDED soon, S. `renderDelivery(delivery, request.nextUrl.origin, …)` builds permanent unsubscribe, cancel, refer and survey links from whatever host the cron hit. Add `APP_ORIGIN` and use it here, in `src/features/referrals/actions.ts`, in `startJoin`'s return URLs, and in sign-in links.
6. **List-Unsubscribe-Post one-click.** BUILT: every email with an unsubscribe link sends `List-Unsubscribe: <…/unsubscribe/<token>/one-click>` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (`unsubscribeHeaders`, `sender.ts`); the footer link stays on the page URL. Still on the request's host until `APP_ORIGIN` (item 5). No `mailto:` address is offered.
7. **Bounce detection.** NEEDED soon, L. Nothing marks a bounce: `record_email_event(email, 'hard_bounce' | 'complaint', detail)` exists (service role) but has no caller, because Gmail SMTP returns bounces as emails. Move to a provider with webhooks (Postmark, SES, Resend or SendGrid; the `Sender` interface and `provider_message_id` are ready), add `POST /api/webhooks/email` (signature-verified, public in `signInPathFor`) calling `record_email_event` and a new `record_send_bounce(p_provider_message_id text, p_detail text) returns void` that sets a new `email_sends.bounced_at` (a sent row can't flip to `not_sent` under `sent_has_time`). `outbox_not_sent` returns sent-then-bounced rows. Treat an SMTP 5xx "mailbox doesn't exist" as a hard bounce at once, not three days of retries. Then Outbox Resend (section 4, item 2).
8. **Reply-To** from Settings (section 11, item 2). LATER, S.
9. **Referral invites** are sent by the same run (section 12, item 3).
10. **Potluck and membership emails.** The admin invite, the redesigned notifications digest, and the two member confirmations (cancelled, tier changed): copy, triggers and changes in [system-emails.md](../backend/system-emails.md). The member's cancellation email is a BLOCKER (section 12, item 1); the rest are NEEDED soon, S–M. The sign-in template is already updated there; it needs pasting into Supabase.

---

## 17. PayPal

> **Gifts, tier plans and payments not linked to a person: [gaps/gifted-memberships.md](./gaps/gifted-memberships.md).** It covers the gift plans, `startJoin` with the "Support gifted memberships" choice (behind `giftEnabled`), the webhook's amount check and gift split, and the guarded fixes for payments not linked to a person. Where it's more specific than the items below, it wins.

Code: `src/features/payments/` (`paypal.ts`, `webhook.ts`, `actions.ts`, `config.ts`), `src/features/join/` (`startJoin`, `completeJoin`), `src/app/api/webhooks/paypal/route.ts` (signature verified through PayPal, events logged in `paypal_events`, skipped when already processed). Handled: `BILLING.SUBSCRIPTION.ACTIVATED`, `RE-ACTIVATED`, `PAYMENT.FAILED`, `SUSPENDED`, `CANCELLED`, `EXPIRED`, `PAYMENT.SALE.COMPLETED`, `REFUNDED`, `REVERSED` (the list in `webhook.ts`).

1. **Yearly plans per tier.** BUILT (#106): `planFor` in `src/features/join/actions.ts` creates a yearly CAD plan the first time a tier is picked at its price and keeps it in `tier_plans`; a new price gets a new plan, and existing subscribers keep theirs. Left:
   - One sandbox run before live keys (section 8, item 2).
   - Renaming or deleting a tier doesn't touch its PayPal plan (section 8, item 2). LATER.
   - Tier change mid-year (LATER; the client decides): `POST /v1/billing/subscriptions/{id}/revise` (applies at the next yearly charge; may need buyer approval), handle `BILLING.SUBSCRIPTION.UPDATED`.
   - `FAILED_ATTEMPTS_BEFORE_SUSPEND = 2` (`config.ts`) was tuned for monthly; check it for a yearly charge.
2. **Cancelled before approval keeps billing.** BUILT (#104): every cancel (member, admin, Delete) cancels a `pending` subscription at PayPal too, and `subscriptionActivated` cancels at PayPal when our row is already cancelled.
3. **"Already cancelled" counts as success.** BUILT (#104): `stopSubscription` (`paypal.ts`) treats 404 and 422 as done. Left: `settlePending` (`actions.ts`) treats only 422 as done; it's only reached from the old member area's Pay (section 12, item 4).
4. **Fee back-fill.** BLOCKER, S. In `saleCompleted`: when the row exists with `fee_cents is null` and the event has `transaction_fee`, `update payments set fee_cents = $1 where paypal_transaction_id = $2 and fee_cents is null` (don't use `ignoreDuplicates` for that case). When the event has no fee, fetch `GET /v1/payments/sale/{id}`. Backstop: a nightly job over the Transaction Search API (`/v1/reporting/transactions`, `transaction_info.fee_amount`) that fills null fees and inserts sales the webhook missed.
5. **A stale CANCELLED event deletes a new membership.** BUILT (#104): `end_paid_membership` acts only when the subscription isn't already cancelled.
6. **Payer email and out-of-order events.** NEEDED soon, S–M. The sale resource has no payer email. When the subscription isn't ours, call `getSubscription(billing_agreement_id)` and store `subscriber.email_address` in `payer_email` (add `subscriber` to `PayPalSubscription`). A sale for a subscription we have a row for is linked when `complete_join` runs (#106); a sale that arrives before we have any row is saved with no person and no `subscription_id`, forever: re-link it when the row appears.
7. **Chargebacks.** NEEDED soon, M. `PAYMENT.SALE.REVERSED` becomes a negative `reversal` row (`moneyBack`, `webhook.ts`), but: it finds the sale only by `sale_id` (verify the reversal payload has it; fall back to `parent_payment`); a refund or reversal that arrives before its sale loses the person (return 500 so PayPal retries, a few times); no tier is copied; the chargeback fee isn't stored. Handle `CUSTOMER.DISPUTE.CREATED` / `UPDATED` / `RESOLVED`: store `dispute_id`, and notify admins on CREATED so SDC can respond in PayPal (`refunds` with `kind: 'reversal'`, or a new type). What happens to the membership after a chargeback is SDC's call (section 22). No refund UI: SDC never refunds; a refund made directly in PayPal arrives as `REFUNDED` and is recorded the same way.
8. **Renewals.** BLOCKER, S. Each yearly charge refreshes `subscriptions.next_billing_at` (`saleCompleted`) but not `memberships.ends_at` (section 15). The renewal reminder is section 5, item 6.
9. **Notifications from the webhook.** See section 18.
10. **Smaller fixes.** `PAYMENT.FAILED` isn't idempotent: `failed_attempts` goes up on every delivery, so a replay can suspend early; dedupe by event id. `isPayPalConfigured()` (`paypal.ts`) ignores `PAYPAL_WEBHOOK_ID`, so the route 502s instead of saying "not set up". `PAYPAL_ENV` defaults to sandbox (`config.ts`): in production, refuse to start without it.
11. **Go-live steps:** a live PayPal app, the webhook registered for the handled events (plus `PAYMENT.SALE.DENIED`, `BILLING.SUBSCRIPTION.UPDATED` and the dispute events once handled), ids into Vercel, `PAYPAL_ENV=live`. Plans are made by the app, so none need making by hand.

---

## 18. Notifications

`notifyAdmins(type, groupKey, data)` (`src/features/notifications/notify.ts`, server only, never throws, calls `notify_admins`, service role) **has no caller**: every type built so far is written in the database, by a trigger, by `end_membership()`, or by the daily run. The 13 types are in `src/features/notifications/types.ts` and the `admin_notifications` check constraint.

| Type | Created today by | What to add |
|---|---|---|
| `outboxWaiting`, `outboxPastDue`, `outboxFailed` | `refresh_outbox_notifications()` at the end of the daily run | Make sure the run always reaches it (section 16, item 3). Bounces aren't counted. |
| `memberJoins` | trigger `notify_member_event` on `member_events.joined` | Write `source` (the signup link name) or drop that copy |
| `referralJoins` | the same trigger, when `referral_id` is set | – |
| `unsubscribes` | trigger `notify_subscription_event` (skips `imported`) | Also skip `admin` unsubscribes |
| `paymentDeclined`, `paymentsStopped` | triggers on `subscriptions` (`20261128000100_payment_notifications.sql`, #102) | – |
| `paymentUnmatched`, `refunds`, `paymentReceived` | triggers on `payments` (the same migration) | – |
| `cancels` | `end_membership()` (#104), when a member cancels by link or in PayPal; not for an admin's own cancel. Key `cancels:<person id>:<joined_at>`, so our cancel and PayPal's echo make one | – |
| `pausesOrTierChanges` | nothing | There is no pause: rename to `tierChanges` in `types.ts`, the check constraint and Settings. Create it from `set_member_tier` and tier changes, `{ person, tier }`. Then add its alert to `ALERTS` (section 11, item 1). LATER |

**Email alerts digest:** built in #102; the new layout and what goes in are in [system-emails.md](../backend/system-emails.md#3-notifications-digest). `sendAlertEmails()` in the daily run sends each admin on any alert one email listing what's new for their types since their last one (`admin_alert_digests`, `record_admin_alert_sent`, `src/features/notifications/digest.ts`); nothing new, no email. Details: [notifications.md, "Email alerts"](../backend/notifications.md#email-alerts).

---

## 19. Environment variables and cron

**Read today**

| Variable | Used by | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | everything | Without the URL and with the demo flag, sign-in is skipped. Must be set in production. |
| `SUPABASE_SECRET_KEY` | run route, webhook, join, cancel and unsubscribe lookups, sign-in checks, `notifyAdmins` | server only |
| `CRON_SECRET` | `/api/automatic-emails/run` | compared with `!==`; use a constant-time compare |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | `sender.ts` | missing in production stops the run (section 16, item 1) |
| `EMAIL_TEST_ALLOWLIST` | non-production sends | |
| `VERCEL_ENV` | `sender.ts` | set by Vercel |
| `NEXT_PUBLIC_DEMO_DATA` | `demoData.ts` | never set in production. The demo deployment (potluck-admin-demo) sets it |
| `NEXT_PUBLIC_JOIN_URL` | `signup-links/links.ts` | SDC's join page address, e.g. `https://join.waterlooregion.org/join`; unset, links use this site's own address |
| `PAYPAL_ENV` | `config.ts` | `live` or sandbox; default sandbox |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | `paypal.ts` | |
| `PAYPAL_WEBHOOK_ID` | `verifyWebhook` (`paypal.ts`) | required to verify webhooks |
| `PAYPAL_PLAN_ID_INDIVIDUAL` | `config.ts` | the old member area only; remove with it |

**New:** `APP_ORIGIN` (canonical site URL for email, refer, survey, cancel, join return and sign-in links), the email provider's API key and webhook secret (bounces).

**Cron today** (`vercel.json`): `/api/automatic-emails/run` at `30 14 * * *` and `30 15 * * *`; the route runs only when it's 10 am in Toronto, so one of the two fires (EDT or EST). Nothing else is scheduled.

**Cron needed** (fold into the daily run, since Hobby allows two entries, or move to Pro):
- referral invites (section 12, item 3)
- PayPal fee back-fill and missed sales (section 17, item 4)
- ending memberships past `ends_at` plus grace (section 15)
- cleanup of unused image and photo uploads (sections 5 and 8)

---

## 20. Security checklist

- **Admin checks.** Every admin server action calls `requireAdmin()` or an `is_admin()`-checked RPC (checked). Every new RPC in this file: admin check first line, `revoke … from public, anon`.
- **Revoke from `authenticated`:** `apply_suppression(uuid)`, `can_email(uuid)`, `recheck_member(uuid)` run for any signed-in user without an admin check. Low risk, but revoke. `recheck_member` is an empty stub (its body is a bare `select`, `20261021021813_member_directory.sql`) and nothing calls it: drop it.
- **Public token routes** (`signInPathFor` in `src/features/auth/portals.ts`): `/unsubscribe/*`, `/cancel/*`, `/refer/*`, `/survey/*`, `/join*`, `/intake-form*`, `/goodbye`, `/auth/*`, `/login*`, `/api/webhooks/paypal`, `/api/automatic-emails/run` (secret), `/api/intake/page-visits`. Add `/api/webhooks/email` with bounce detection. Rules for each token page: opening it changes nothing (link scanners), a POST makes the change, unknown tokens get the same message as expired ones (no enumeration), the page shows only the first name, tokens are random UUIDs, and writes are rate-limited (the survey has 120 a minute per invite; refer has 10 a day per referrer; join has 5 an hour per address). Deleting a person rotates their `unsubscribe_token`.
- **Webhooks** verify signatures (PayPal does through the verify API); the email webhook must too.
- **Sign-in:** the scanner interstitial, the rate limit, `APP_ORIGIN` for links, turn off member sign-in (section 13).
- **`/api/*` and expired sessions** return 401 JSON, not a redirect (section 1).
- **Demo mode:** production must have `NEXT_PUBLIC_SUPABASE_URL` and must never set `NEXT_PUBLIC_DEMO_DATA`.
- **Privacy:** `delete_people` removes survey, intake, join, referral and notification copies of the person (section 2, item 1).
- **Email HTML** escapes all text, allows only http(s) links and https images (checked).

---

## 21. Order of work

1. **Database.** Apply the migrations to production in order (section 14), regenerate types.
2. **Email safety.** SMTP set in production; `can_email` on retries; `claim_sends`; mailing address in the footer; `APP_ORIGIN`; one-click headers (section 16, items 2–6). The member's cancellation email (section 12, item 1).
3. **PayPal.** One sandbox join; fee back-fill; `ends_at` moved by joins and renewals (sections 8, 15, 17).
4. **Delete that deletes.** `people.deleted_at`, `delete_people`, FKs to `restrict`, tombstone skips in Payments, Command K and `complete_join`, the Add-person Undo fix (section 2, item 1).
5. **Tiers and money.** `payments.tier_id` / `method` / nullable transaction id and the new checks, back-fill; `record_manual_payment`, `update_payment`, `delete_payment`, `set_member_tier`; Payments counts manual payers (sections 2, 6, 15).
6. **The expiry job** that ends memberships past `ends_at` plus grace (section 15).
7. **Before go-live:** Documentation guides and file tracing; the Command K trash fix; the sign-in scanner interstitial; referral invites (or hide "Email them for me").
8. **Soon after:** retire the old member area; reply-to; edit person; survey tab and survey filters; tier audience rows and send test; `tag_people_counts` and the `delete_tag` fix; payer email and Match suggestions; unassign and unarchive; bounce detection and Resend.
9. **Later:** everything else marked LATER above.

---

## 22. Decisions to confirm with the PM

1. Can admins edit a member's email, or only name? (9 Nov: admins' own sign-in emails can't change. `EditDetailsDialog` has an email field.)
2. Does a cash or e-transfer payment set the membership's end date to the payment date plus 12 months?
3. Grace period after `ends_at` before a membership ends.
4. What happens to a membership after a chargeback: kept, or ended?
5. Do chargebacks come off a person's Lifetime contribution?
6. Should admin-initiated cancels notify the other admins? (Today they don't.)
7. When a deleted person was someone's referred friend, keep the referral record without names, or remove it?
8. No Undo for delete and tag delete (recommended).
9. Does "Email them for me" on the refer page ship at launch? If so, referral invites are a blocker.
10. Mid-year tier changes: allowed, and from when (PayPal applies a plan change at the next yearly charge)?
