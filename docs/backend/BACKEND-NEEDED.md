# Backend needed: the complete list

This is the one list of every backend piece the admin portal and the member-facing pages need but don't have yet. It was checked against the code on `gaurav/admin-launch` on 28 Nov 2026 (every gate, every RPC call, every migration). Where an older file in `launch-gaps/` disagrees with this one, this one wins. The section files stay useful for background and copy.

**How to read it**

- **Priority:** BLOCKER = must land before launch. NEEDED soon = in the first weeks after. LATER = when there's time.
- **Effort:** S = under a day. M = a few days. L = a week or more.
- **Gates:** `DEMO_DATA` (`src/lib/demoData.ts`) is on in `pnpm dev` without keys or with `NEXT_PUBLIC_DEMO_DATA=1`, and always off in a production build with Supabase keys. Anything under `DEMO_DATA &&`, `real ? undefined : …`, `!real`, or a page's `if (DEMO_DATA) return …` has no backend yet. Connecting a feature means loading its data in the page's server loader, then removing the gate named in the item.
- **RPC conventions** (follow them for every new function): `security definer`, `set search_path = ''`, first line `if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'` for admin functions, `22023` for bad input, `revoke execute … from public, anon`, grant to `authenticated` (admin functions) or `service_role` (server-only functions). Text result codes (`'updated' | 'not_found' | …`) are preferred over error-message matching.
- **Product rules that apply everywhere:** membership is annual and auto-renews. SDC never refunds, but chargebacks happen and must be handled. Cancelling takes effect immediately. There is no pause. Tiers change over time: renames, a cost change applies to new members only, and deleting a tier keeps its members on it. Deleting a person removes their notes, tags, activity and email subscription; their payments stay, shown as "from a deleted person". Only admins sign in: members use links that identify them (unsubscribe, cancel, join, refer, survey).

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
12. [Member-facing: /refer, /unsubscribe, cancel, /membership, /tiers](#12-member-facing-pages)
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

**Works on real data today:** sidebar, the bell (`admin_notifications_page`, `admin_notifications_new_count`, mark done) and its Settings link to the email alerts, its filter (browser-only, `localStorage`), Command K for pages, settings, people (`/api/admin-search`, admin-checked) and automatic emails, the admin layout gate (`getCurrentAdmin()`).

**Missing backend**

1. **Join page is hidden from the sidebar.** `src/app/admin/_components/adminNav.ts:79` (`demoOnly: true`, filtered at :111). Unhide it when section 8, item 1 lands. LATER, S.
2. **Two notification types have no writer:** `cancels` and `pausesOrTierChanges`. See [section 18](#18-notifications). BLOCKER for cancels, S–M.
3. **Command K hides settings that have no backend.** `src/features/search/settings.ts` (`NO_BACKEND`: `reply-to`, `support`, and the two alerts with no writer, `alert-cancels` and `alert-pausesOrTierChanges`). Remove each key as it lands. There is no Command K entry for Community photos. S each.
4. **Documentation page is empty.** `src/app/admin/documentation` renders `docs/user-guide/admin-*.md`, and none exist (the guides are frozen until just before launch). Before launch: write the admin guides, run `pnpm docs:screenshots`, and add to `next.config.ts`: `outputFileTracingIncludes: { "/admin/documentation": ["./docs/user-guide/**"], "/documentation-assets/[...path]": ["./docs/user-guide/img/**"] }`, because the files are read with `fs` at runtime and Vercel won't bundle them otherwise. Check on a preview deploy. BLOCKER (deploy risk), S plus writing.

**Bugs or mismatches**

- `src/features/search/queries.ts:41`: the real index selects `automatic_emails (id, name)` with no state filter, so trashed emails show up in Command K. Fix: `.neq("state", "trash")`; show "Untitled automatic email" for a blank name. S.
- `memberJoins` notifications: the copy reads `data.source` ("From the X signup link"), but `notify_member_event` (`20261128000000_admin_notifications.sql:~114`) only stores `person`. Write the signup link name (from `memberships.source_detail`, section 15) or drop that line of copy. S.
- `unsubscribes` also fires for admin unsubscribes and spam complaints (`notify_subscription_event` skips only `'imported'`). Skip `'admin'` too. S.
- Expired session on `/api/*`: `proxy.ts` redirects to `/login/admin`, so `fetch` gets a 200 HTML page. `AutomaticEmails.tsx:562` treats that as success, so a trash is silently lost. Fix in `updateSession`: for `pathname.startsWith("/api/")` (except the public ones) return `Response.json({ error: "Unauthorized" }, { status: 401 })`. NEEDED soon, S.
- Command K loads the whole people list on every open (memberships paged by 1,000). Fine for now; past about 5,000 people, add `search_people(p_q text, p_limit int)` with `ilike`. LATER, M.

---

## 2. People (`/admin/people`)

**Works on real data today:** the list (`listDirectory`: memberships with tags, tier, payments and referrer), tags on one or many people, create tag, add person, spreadsheet import, the note, unsubscribe (one or many), the panel's Activity, Emails and Payments tabs (read-only, all shown as "Online"), the Tier column and filter, export, and `?person=` URL state.

**Missing backend**

1. **Delete doesn't delete: `delete_people`.** BLOCKER, M.
   - Seen: the Delete dialog (panel and selection bar) says "Their tags, notes and activity will be deleted. Their payments stay in Payments, from a deleted person." Today `deletePeople` (`src/features/members/actions.ts:413`) calls `remove_member`, which only deletes the `memberships` row (`20261021021938_one_membership.sql:72`). Everything else stays.
   - Backend: `delete_people(p_person_ids uuid[]) returns integer` (how many were deleted). Admin check, at most 200 ids (`22023` otherwise), one transaction. Per person:
     - Skip anyone in `admins` (`admins.person_id` cascades and would silently remove an admin) and the caller. Not counted.
     - Delete: `member_notes` (revisions cascade), `member_tags`, `tag_events`, `member_events`, `subscription_events`, `email_sends` (every status), `email_occurrences` rows for them, `page_visits`, `memberships`, `survey_invites` and `survey_responses` for them, `intake_submissions` where `lower(email)` matches, `referrals` where they're the referrer. Where they're the referred friend: set `referred_id` null and blank the referred names.
     - Scrub `admin_notifications` whose `data->'person'->>'id'` is them (names are snapshotted into jsonb).
     - Keep: `payments` and `subscriptions` with `person_id` still set, so totals don't move and payments stay "matched".
     - Keep `suppressed_emails` (keyed by hash). If the person was unsubscribed, make sure their address is in `suppressed_emails` before the email is scrubbed, so re-importing the address starts unsubscribed (CASL).
     - Tombstone the `people` row: `first_name`, `last_name` null (`full_name` is generated), `email = 'deleted+' || id || '@invalid'` (the column is `not null unique` and must be lowercase), `user_id` null, unsubscribe and bounce columns null, a new `unsubscribe_token` (so old email links stop working), and the new `people.deleted_at = now()` ([section 15](#15-data-model-changes-several-pages-depend-on)).
   - Frontend after it lands: `deletePeople` keeps calling `cancelMemberSubscription` first for anyone with a live subscription, then one `delete_people` call per batch of 200 instead of `remove_member`.
   - Every people read must skip tombstones: People list, Command K (`src/features/search/queries.ts:30`), add/import matching by email, and Payments (`src/app/admin/payments/load.ts:60,67,81` and `src/features/payments/queries.ts:100`: select `deleted_at` and leave tombstones out of the name map, so the existing `DELETED_PERSON` rendering in `payments/parts.tsx:442` shows "Deleted person").
   - Don't hard-delete people ever: `payments.person_id` and `subscriptions.person_id` are `on delete set null` (`20261124000100_payments.sql:16,48`), which would turn their payments into "Not linked". Change both FKs to `on delete restrict`.
   - **Undo of Add person becomes dangerous.** `MemberDirectory.tsx:~2984` undoes an add with `deletePeopleAction([id])`. `add_member` reuses an existing `people` row, so undoing the add of a former member or survey respondent would tombstone their history. Make `add_member` return whether it created the person (`returns table (result text, person_id uuid, created boolean)`) and have Undo call `remove_member` unless `created`.
2. **Record, edit and delete payments, with a tier.** BLOCKER (27 Nov: cash and e-transfer payers must count under a tier), L.
   - Seen: Payments tab "Record payment" and edit (`PaymentDialog` in `dialogs.tsx`: Amount, Date, Tier, Method, This pays for, Note). Gates: `MemberDirectory.tsx:2928-2929` (`onRecordPayment` / `onEditPayment: real ? undefined`), `:3058` (`tiers={real ? undefined : demoTiers}`), `real.ts:39` (every payment `method: "online"`).
   - Backend: the `payments` columns in [section 15](#15-data-model-changes-several-pages-depend-on) (`method`, `note`, `gift`, `tier_id`, `recorded_by`, nullable `paypal_transaction_id`), then:
     - `record_manual_payment(p_person_id uuid, p_amount_cents integer, p_paid_on date, p_method text, p_tier_id uuid, p_note text, p_gift boolean default false) returns uuid`. Rules: `p_amount_cents > 0`; `p_method in ('cash','cheque','etransfer')`; `p_paid_on` not after today in America/Toronto; the person has a membership. Inserts `kind = 'payment'`, `currency = 'CAD'`, `paid_at = p_paid_on` at 12:00 America/Toronto, `fee_cents = 0` (never null: `load.ts:150` treats a null fee as unknown and Raised shows a dash), `recorded_by = current_person_id()`. When `p_tier_id` is set and not a gift: sets `memberships.tier_id`, `tier_chosen_at`, inserts a `tier_chosen` member event. Sets `memberships.ends_at = greatest(ends_at, p_paid_on) + interval '12 months'` (confirm, section 22).
     - `update_payment(p_payment_id uuid, p_amount_cents integer, p_paid_on date, p_method text, p_tier_id uuid, p_note text) returns text`: `'updated' | 'not_found' | 'not_manual'`. PayPal rows can't be edited.
     - `delete_payment(p_payment_id uuid) returns text`: `'deleted' | 'not_found' | 'not_manual'`. This only fixes a mistaken entry; it is not a refund.
   - Wiring: `page.tsx` loads `listTiers()` (`src/features/tiers/queries.ts`) into `PeopleInitial`; pass them as `tiers`; `listPayments` (`src/features/members/queries.ts:239`) selects `method, note, gift, tier_id`; `real.ts` maps them.
   - Payments must count manual payers too (section 6, item 4).
3. **Add person: tier and first payment; Tier column on import.** NEEDED soon, M.
   - Gates: `MemberDirectory.tsx:2953-2954` (`tiers={real ? undefined : demoTiers}`, `payments={!real}` on `AddMemberDialog`), `:3032` (`ImportMembersDialog tiers`), `:1697-1698`.
   - Backend: `set_member_tier(p_person_id uuid, p_tier_id uuid) returns text`: `'updated' | 'not_member' | 'unavailable'` (unknown or deleted tier; admins can't newly put someone on a deleted tier). Admin only. Sets `memberships.tier_id`, `tier_chosen_at = now()`, inserts `member_events` `tier_chosen` with `tier_id` and `tier_name`. Null clears the tier: add a `tier_cleared` event kind or log nothing (the `tier_chosen_has_tier` check needs a name). `choose_tier` is the member's own and refuses a second choice, so admins need this one.
   - Better: one transaction. `add_member(p_email, p_first_name, p_last_name, p_tier_id uuid default null, p_first_payment_cents integer default null, p_first_payment_method text default null, p_joined_at, p_join_emails)`, and `add_members` rows gain `first_name`, `last_name`, `tier_id`.
   - Import: an unknown tier name flags the row in the browser; blank means no tier; no tiers are created.
4. **Cancel membership (admin).** NEEDED soon, L.
   - Seen: panel ⋯ menu and selection bar ⋯ menu "Cancel membership", the "Cancelled" Membership filter, Cancelled badge and banner, the "Cancelled" spreadsheet column. Gates: `MemberDirectory.tsx:688` (`membershipOptions`), `:1103` (CSV column), `:2858` (menu item), `:2927` (`onCancelMembership: real ? undefined`), `quickFilters.ts:191`, `tags/parts.tsx:46`.
   - Recommended model (see [section 15](#15-data-model-changes-several-pages-depend-on), "Cancelled memberships"): keep "a `memberships` row means a current member", which 16 migrations and many readers rely on. On cancel, copy the row to a new `membership_cancellations` table and delete it.
   - Backend: `cancel_memberships(p_person_ids uuid[]) returns integer`. Admin only, at most 200, skips people with no membership, one transaction, writes `membership_cancellations` (`cancelled_by = current_person_id()`, `source = 'admin'`) and a `member_events` `cancelled` row (add the kind to the check). The server action cancels live PayPal subscriptions first (as `deletePeople` does), and calls `notifyAdmins('cancels', 'cancels:' || subscription_id, …)` only for member-initiated cancels (decide, section 22).
   - `listDirectory` also returns cancelled people: union `membership_cancellations` (latest per person, where the person has no current membership) and map `cancelled_at` to `DirectoryPerson.cancelledAt` → `Member.cancelledAt`.
   - Rules: immediate; payments are kept; no refund; cancelling doesn't unsubscribe; no Undo for someone who paid through PayPal (the PayPal cancel can't be reversed). Rejoining clears nothing: a new `memberships` row is a new membership.
5. **Community survey tab in the person panel.** NEEDED soon, S (frontend only; the backend exists).
   - Gates: `MemberSheet.tsx:1791` and `:1818` (`DEMO_DATA &&` on the tab and its panel). `listPersonResponses(personId)` (`src/features/community-survey/queries.ts:85`, RPC `survey_person_responses(p_person_id uuid) returns jsonb`, admin-checked, returns `ResponseDetail[]`) exists but isn't called.
   - Wiring: `loadPerson` (`members/actions.ts:~250`) calls it in its own try/catch; add `survey: ResponseDetail[] | null` to `PersonDetail` (null = failed); `real.ts` `withDetail` maps it; `surveyFailed` (`MemberSheet.tsx:~978`) reads that flag instead of the lab.
   - Backend gap: `survey_responses.person_id` is set only at submit time by email. Someone added after filling the intake never links. In `add_member` / `add_members`: `update survey_responses set person_id = <id> where person_id is null and lower(email) = <email>`. S.
6. **Edit person (pencil).** NEEDED soon, S–M.
   - Gate: `MemberDirectory.tsx:2925` (`onEditDetails: real ? undefined`), `EditDetailsDialog` (`dialogs.tsx:~354-366`: first name, last name, email, address).
   - Backend: `update_person(p_person_id uuid, p_first_name text, p_last_name text, p_email text) returns text`: `'updated' | 'email_taken' | 'invalid_email' | 'not_found' | 'admin_email_locked'`. Admin only. Trims; first name required; email lowercased and trimmed. Refuses an email change for anyone in `admins` (their sign-in address; decided 9 Nov: remove and re-add instead). After an email change, re-run `apply_suppression(person)`; the existing `clear_bounce_on_email_change` trigger clears the bounce. `people.address text` only if the PM keeps the address field (nothing stores it today).
   - Confirm with the PM whether member emails are editable at all (section 22).
7. **"Added without payment" filter and "Joined via …".** NEEDED soon, M.
   - Gates: `MemberDirectory.tsx:688` (option dropped), `:692-694` (`membershipsOf` needs `howJoined`), `real.ts` sets `howJoined: ""` and writes a plain "Joined".
   - Backend: `memberships.source` and `source_detail` ([section 15](#15-data-model-changes-several-pages-depend-on)), returned by `listDirectory` and as the body of the `joined` timeline row. "Added without payment" = source in (`admin`, `import`) and no payment.
8. **Last emailed column.** LATER, M. Gate: `MemberDirectory.tsx:1015`. Backend: per person, newest `email_sends.sent_at` with `status = 'sent'`: a view `person_last_emailed(person_id, last_emailed_at)` or a `people.last_emailed_at` set by `record_send_result`. Add `lastEmailedAt` to `DirectoryPerson`.
9. **Email bodies in Activity.** LATER, M. Gate: `EmailBody`, `MemberSheet.tsx:1964`. The rendered email isn't stored (`email_sends` has only `subject_override` and `body_override`). Add `email_sends.sent_subject text, sent_body text` (rendered text without the footer), written by the run route through `record_send_result`, and `email_send_body(p_send_id uuid) returns table (subject text, body text)`, admin only.
10. **Undo for unsubscribe and import.** LATER, M. Gates: `MemberDirectory.tsx:2406-2409`, `:2447-2448`, import toast `~1726`.
    - `undo_admin_unsubscribe(p_person_ids uuid[]) returns integer`: clears `unsubscribed_at` only where `unsubscribe_reason = 'admin'`, by this admin, within 10 minutes. Needs `subscription_events.actor_id`.
    - `unsubscribe_members(p_person_ids uuid[]) returns integer` (one transaction instead of 20 parallel `unsubscribe_member` calls).
    - `add_members` returns `person_id` and `created` per row, so import Undo can `remove_member` the created ones.
    - No Undo for delete or tag delete (recommended; section 22).
11. **Who did it, in Activity.** LATER, S. `member_timeline` returns `null::uuid as by_person_id` for `member_events` (`20261117000000_membership_tiers.sql:~44`). Add `member_events.by_person_id` (set from `tag_events.by_person_id` in the `tag_added` trigger) and `subscription_events.actor_id`.
12. **Tag order (drag).** LATER, S. Gate: `MemberSheet.tsx:1315` (`reorderable={DEMO_DATA}`). `member_tags.position integer not null` (backfill by `added_at`), `set_member_tag_order(p_person_id uuid, p_tag_ids uuid[]) returns void` (the list must equal the person's tags).
13. **Who last edited the note.** LATER, S. No migration: select `member_notes.updated_by` in `getMember` and map `by: note.updatedBy ?? note.createdBy` in `real.ts`.
14. **Gifted memberships line** ("Includes $X for gifted memberships"). LATER, comes with `payments.gift`.
15. **Scale.** LATER, M. `listDirectory` reads every membership, payment and referral per load and the browser filters. Add `person_contribution` (sum of CAD payments per person) or a paged `directory_page(…)` past ~5,000 people.
16. **Activity, the PM's list (28 Nov).** NEEDED soon, M. Activity shows only: emails, payments in every state, how they joined, referrals, one line per tag save, community survey answers, cancelled, unsubscribed, resubscribed, an email bounced, name edited, email edited. Not shown: tier chosen, "Email address fixed" (`bounce_cleared`), and a payment's matching (that's on the panel's Payments tab). Edit rules per payment state: `docs/product/payment-edit-states.md`, one rule in `src/features/payments/editRules.ts` for People and Payments. Real data already shows emails, PayPal payments and chargebacks, referrals, tag saves and the plain join line. Missing, hidden with real data:
    - Declined card, retrying, payments stopped: `loadPerson` reads the person's `subscriptions` (`status`, `failed_attempts`, `last_failed_at`), or the declined `payments` rows (section 6, item 10).
    - Gift portion of a PayPal payment: `payments.kind = 'gift'` (section 6, item 11).
    - "Came in not linked, matched to them by …" on the panel's Payments tab: `payments.matched_by`, `matched_at` (section 6, item 6).
    - "Name edited" / "Email edited" ("Was <old> · By <admin>"): `update_person` (item 6) inserts `member_events` `name_edited` / `email_edited` (add both to the kind check) with the old value and `by_person_id`; `member_timeline` returns them.
    - Join source: item 7.
    - Survey lines: item 5.
    - Tag saves are grouped in the browser (same admin, within two minutes). Exact: `set_member_tags(p_person_id uuid, p_add uuid[], p_remove uuid[]) returns text`, one call per save, writing `tag_events.save_id uuid` on each row and returning it in `member_timeline`.

**Bugs or mismatches**

- `src/features/members/queries.ts:239-250` (`listPayments`): sums every currency as dollars; Payments counts CAD only. Add `.eq("currency", "CAD")`.
- Fixed 28 Nov: `listPayments` now reads `kind` and includes chargebacks (negative), shown as "Chargeback of $N" rows, never "refund".
- `actions.ts:329` (`addPerson`) and `:~447` (`importPeople`): `add_member` splits one name at the first space ("Mary Ann" "Smith" → "Mary" "Ann Smith"). Add `p_first_name`, `p_last_name`.
- `add_member` keeps the old name on conflict, so a corrected name is silently ignored. Update names when given.
- `MemberDirectory.tsx:~2975`: after adding, the row shows `subscribed: true` even when `apply_suppression` marked them unsubscribed. Return the state from `add_member`.
- `tagMembers` / `untagMembers` take unbounded id lists. Chunk at 500 in `saveTagChanges` (`MemberDirectory.tsx:1297`) or cap in the RPC.
- `tags.name` has `check (length(name) <= 60)`; `create_tag` / `rename_tag` raise a check violation shown as "Couldn't save". Return `'too_long'` and put `maxLength={60}` on the inputs.
- `rename_tag` returns `'renamed'` for an id that doesn't exist. Add `if not found then return 'not_found'`.
- `MemberDirectory.tsx:736`: on real data the Tier filter only lists tiers someone holds, alphabetically. Pass `listTiers()` through `PeopleInitial` for `known`.
- The delete dialog's "pays for a membership" warning (`isPaying`) means "has any payment". Add "has a live subscription" to `DirectoryPerson`.
- `deletePeople` runs 20 PayPal cancels in parallel; PayPal rate-limits. Use 5.
- `actions.ts` `refresh()` revalidates `/admin/people/<id>`, which doesn't exist. Harmless.

---

## 3. Tags (`/admin/tags`)

**Works on real data today:** everything on the page: the list with colours, create, rename, recolour, delete, people per tag, and which automatic emails use each tag (`create_tag`, `rename_tag`, `set_tag_color`, `delete_tag`, `listDirectoryTags`, `countPeopleByTag`, `listAutomaticEmails`).

**Missing backend**

1. **`tag_people_counts`.** NEEDED soon (scale), S. `countPeopleByTag` (`src/features/tags/queries.ts:12-27`) reads one row per membership. Add `tag_people_counts() returns table (tag_id uuid, people integer)`, admin only: `select mt.tag_id, count(distinct mt.person_id)::integer from public.member_tags mt join public.memberships m on m.person_id = mt.person_id group by mt.tag_id`. Then `countPeopleByTag` is one `rpc` call reduced to `Record<string, number>` (missing tags read as 0). Once cancelled people show in People (section 2, item 4), include them, because the tag link counts everyone People lists.
2. **The People link ticks "cancelled".** LATER, S. `tags/parts.tsx:46` (`EVERY_MEMBERSHIP`). Remove the gate once cancelled memberships exist.
3. **`delete_tag` refuses for removed condition rows.** NEEDED soon, S. The latest `delete_tag` (`20261112000000_automatic_emails_editor.sql:78-110`) returns `'in_use'` when `conditions.only/never/require` hold the tag even if that kind isn't in `conditions.rows`. The page enables Delete and the click fails. Fix: count a list only when `conditions->'rows' ? '<kind>'`, keep `trigger_tag_id = p_tag_id`, and strip the tag from leftover lists on every email, not only trashed ones.
4. **Deleting a tag with many people.** LATER, S. `delete_tag` calls `untag_members` for everyone (one `tag_events` row each, slowly). Bulk insert then delete.

**Bugs or mismatches:** the `rename_tag` and 60-character items under People. `tags/parts.tsx:55` hides "Stone" on real data on purpose (the grey is stored as `stone`); not a gap.

---

## 4. Outbox (`/admin/outbox`)

**Works on real data today:** For review, Scheduled, Past due and Couldn't send (`outbox_upcoming`, `outbox_not_sent`, paged), the calendar, the person panel, approve, delete, edit and reset through `/api/outbox/commit` with a 9-second Undo in the browser, and `?tab=`.

**Missing backend**

1. **Undo is browser-only.** NEEDED soon, M. `HOLD_FOR = 9000` (`commit.ts`). A delete held in the browser at 10:30 misses the run, so the email still goes. Either refuse or flush holds within ~10 seconds of the run, or write changes at once and make Undo a reverse RPC.
2. **Resend a bounced send.** NEEDED soon once bounces are detected (section 16, item 6). `canResend: false` is hard-coded (`OutboxPage.tsx:279`, `_outboxData.tsx:23`, `_longText.ts:61`). `resend_send(p_occurrence_id uuid, p_person_id uuid) returns void`: admin only, moves a `not_sent` / `bounced` send back to `pending`, `55000` if it already left the tab. Add `{ kind: "resend", items }` to `OutboxChange` and the commit route. M.
3. **Edit conflicts, validation and rate limits** (lab-only states). LATER, M. `edit_send` (`20261111000000_automatic_emails.sql:617`) is last-write-wins: add `p_expected_updated_at` and raise `40001` with the other version; reject an empty body; cap body size.

**Bugs or mismatches**

- `src/app/api/outbox/commit/route.ts:35,45`: the first RPC error returns 500 for the whole batch although earlier changes saved. Return a result per change.
- `queries.ts:98`: "after the send" falls back to `torontoHour() >= 11` when `email_runs` has no row; wrong on a day the run failed. Fixed by the run always calling `finish_email_run` (section 16).
- `outbox_upcoming` computes every email's sends for one email's page (`queries.ts:60`). Add `p_email_id`. LATER, S.

---

## 5. Automatic emails (`/admin/automatic-emails`)

Split by a tag was removed from the product (PM decision, 28 Nov); see item 4 under the migrations below.

**Works on real data today:** list, tags, backup text, footer, new email, autosave, publish and unpublish, trash, duplicate, audience count for published emails (`getEmailOutbox`).

**Missing backend**

1. **Tier audience rows (Tier, Exclude tier).** NEEDED soon, M. Gates: `EmailEditor.tsx:727` (`tiersOn = DEMO_DATA && !real`), `EmailList.tsx:593` (`tiersOn = DEMO_DATA`), `_real.ts` drops tier rows, `toDesign` returns `tiers: []`, `_data.ts:65`. Backend: `conditions` gains `"tiers": [uuid]` and `"not_tiers": [uuid]` (rows kinds `tier`, `not_tier`). `validate_conditions` accepts and casts them. `automatic_email_matches` filters on `memberships.tier_id`: people without a tier never match Tier and are never excluded by Exclude tier. Deleted (archived) tiers keep their ids and still match. Then load tiers in `page.tsx`, add `tiers` / `notTiers` to `Audience` (`model.ts`), and remove the gates.
2. **Send test to my inbox.** NEEDED soon, S. Gate: `EmailDialogs.tsx:196-203`. Server action `sendAutomaticEmailTest(emailId: string, personId: string | null): Promise<ActionState>`: `requireAdmin()`, renders with `renderDelivery` using that person's (or sample) fields, sends only to the signed-in admin, subject prefixed "[Test]", unsubscribe link points at a harmless page, rate-limited (e.g. 10 an hour per admin). Never calls `record_send_result`.
3. **Audience preview for drafts.** NEEDED soon, M. UI ready: `real.eligible` (`EmailEditor.tsx:1038`), `EligibleAccordion` (`AutomaticEmails.tsx:957`, `!real`). `automatic_email_preview(p_patch jsonb) returns table (person_id uuid, full_name text, email text, due_on date)`: people whose trigger has happened and whose send date is ahead, under the unsaved rule. Admin only.
4. **"N people missed this email while it was unpublished".** LATER, S. `AutomaticEmails.tsx:911`. `automatic_email_missed(p_id uuid) returns integer`.
5. **Images and attachments.** NEEDED soon, L. Gates: `files={false}` (`EmailEditor.tsx:1209`), the attachment check skipped (`AutomaticEmails.tsx:893`). A Supabase Storage bucket (public read, since mail clients fetch images; admin-only write), `uploadEmailImage(file): Promise<{ url: string }>` (HTTPS URL; JPEG/PNG/GIF/WebP; size cap), `automatic_emails.attachments jsonb` plus nodemailer `attachments`, and a cleanup job for unused uploads. Rendering already allows `emailImage` with https `src`.

**Bugs or mismatches**

- `trash_automatic_email` raises `55000` when already trashed, so a retried trash returns 500. Return success.
- `trashAutomaticEmail` server action (`actions.ts:~88`) is unused.

---

## 6. Payments (`/admin/payments`)

> **Undecided: what Cancel does.** Main's #91 (`20261127000000_payments_cancel_at_period_end.sql`, `actions.ts` `stopPayments`) says "Cancelling stops payment, not membership (decision, 27 Nov 2026)": an active subscription is paused in PayPal until `cancel_at` (status `cancelling`), the membership stays, and Resubscribe before then reactivates it. The client meeting the same day (`docs/product/client-meeting-2026-11-27-implications.md`, "Cancel ends benefits immediately") says cancelling ends membership and voting at once, and the product rules above say "Cancelling takes effect immediately". The PM hasn't picked one. The code does what #91 does; nothing here changes until the PM decides. Frontend today: Payments counts a `cancelling` person as cancelled (not paying) from `cancelled_at`, with no next payment (`load.ts`); People still lists them as a member, because their `memberships` row stays.

**Works on real data today:** Overview (Raised net of fees and chargebacks, Active members, the Earned chart by week/month/quarter/year), Transactions (search, Type, linked/not linked, paging, details sheet), the spreadsheet (built in the browser), Match (`assign_payment`), and the Tiers tab (`add_tier`, `update_tier`, `archive_tier`, `reorder_tiers`). PayPal subscription payments only, read by `load.ts` 1,000 rows at a time.

**Missing backend**

1. **The PayPal fee is never back-filled.** BLOCKER, S. `load.ts:150` turns a null `fee_cents` on a payment into `NaN`; any range with one shows Raised as "–" ("PayPal hasn't sent the fee for N payments"), forever. Cause: `webhook.ts:198` upserts with `ignoreDuplicates: true`, so a later event with the fee never updates. Fix in [section 17](#17-paypal), item 3.
2. **Tier on every payment.** BLOCKER, S–M. Hidden: `PaymentsPage.tsx:267` (Earned by tier), `parts.tsx:901` (Tier column), `:932` (Tier filter), `:1080`, `:1158` (spreadsheet columns), `url.ts:70` (`?tier=` ignored), `Tiers.tsx:745-746` (footnotes), `:610`. Backend: `payments.tier_id` ([section 15](#15-data-model-changes-several-pages-depend-on)), set by the webhook from `subscriptions.tier_id`, copied by refunds/chargebacks from the original sale, set by `assign_payment` from the member's tier, and back-filled. Then `load.ts:144` reads `tierId: p.tier_id` (`Payment.tierId: string | null`) and the gates go.
3. **What each person pays, by tier, on a past date.** NEEDED soon, S (comes with `subscriptions.tier_id` and `price_cad`). `load.ts:125` sets `Person.pays` to the tier's current price, wrong after a reprice. `Tiers.tsx:610` shows "N paying" only when the range ends today, because the tier is lost when the membership row is deleted on cancel. Read `subscriptions.price_cad` for `pays` and `subscriptions.tier_id` for a cancelled person's tier.
4. **Manual payers count as members.** BLOCKER (with section 2, item 2), S. `load.ts:118`: someone with no subscription gets status `pending` and is never counted in Active members. Rule: active on a date = has a membership and (a live subscription, or `ends_at >= date`). Set `Person.status = 'active'`, `nextPaymentAt = ends_at`. Add `method` to the `Payment` type and show it in the details sheet instead of the PayPal id.
5. **Payer email and suggestions for Match.** NEEDED soon, S–M. `payments.payer_email` exists but the webhook never writes it, so unmatched rows say "No email from PayPal" and Match has no suggestions (`MatchDialog`, `parts.tsx:~1332`). See [section 17](#17-paypal), item 6. Plus `suggest_payers(p_payment_id uuid) returns table (person_id uuid, full_name text, email text, score numeric)`, admin only: rank by exact lower email, then name tokens against the payer name, then amount equal to their subscription price.
6. **Undo a match.** NEEDED soon, S. `PaymentsPage.tsx:114` (no Undo on real data). `unassign_payment(p_payment_id uuid) returns text` (`'unassigned' | 'not_found' | 'not_assigned'`), admin only; clears `person_id` and `tier_id`. Add `payments.matched_by uuid`, `matched_at timestamptz`. Make `assign_payment` return `text` (`'assigned' | 'not_member' | 'already_assigned'`) plus the other admin's name for "Another admin matched this payment to {name}".
7. **Restore a deleted tier.** LATER, S. Removing a tier on the Join page archives it, and nothing can bring it back (the editor has no deleted tiers to show). If SDC wants that: `unarchive_tier(p_tier_id uuid) returns text` (`'restored' | 'name_taken' | 'not_found'`; the unique index on active names can block it), and a way to list archived tiers on the Join page.
8. **Tier price history and "new members only".** NEEDED soon, M. `update_tier` (`20261117000000_membership_tiers.sql`) changes the price in place, and its comment says it applies to everyone. Rule: a new price applies to new members only. Existing subscribers stay on their PayPal plan ([section 17](#17-paypal), item 1). Add `tier_price_history (tier_id uuid, price_cad integer, until date)` written by `update_tier`, and load it into `Tier.history: { price: number; until: string }[]` (oldest first; `data.ts`) for Payments' tier breakdowns. The Join page publishes prices through `update_tier`, so this applies there too.
9. **"PayPal is behind" / "isn't set up" notice.** NEEDED soon, S–M. `states.tsx` `PageNotices`, `Chart.tsx:309`, `parts.tsx:565,655`; `load.ts` never sets it. No table: read `paypal_events` (unprocessed rows with an error, or no events for N days while subscriptions are active) → `behind`; missing PayPal keys, webhook id or plans → `not_set_up`. Add `paypal: { status: 'ok' | 'behind' | 'not_set_up'; completeThrough: string }` to `LiveInfo` (`data.ts:~110`).
10. **Declined payments in Transactions.** NEEDED soon, M. Hidden "Declined" type (`url.ts:71`, `parts.tsx:914`). `paymentFailed` (`webhook.ts:113`) only bumps a counter. Write a `payments` row: `kind = 'declined'`, `amount_cents = 0`, `fee_cents = 0`, tier and person from the subscription, `paid_at` = event time, `paypal_event_id` = the event id (new column, since there's no transaction id). Also handle `PAYMENT.SALE.DENIED`. Declined rows never count as money.
11. **Gifted memberships card and Gifted type.** LATER (unless the join page offers gifting at launch), M. `parts.tsx:681`, `:914`, `url.ts:71`. `subscriptions.gifts_membership boolean not null default false`; `payments.kind` gains `'gift'`; the webhook splits a gifting subscriber's sale into a `payment` row and a `gift` row (fee split to the cent, last row takes the remainder, as `splitFee` in `data.ts`); the unique key becomes `(paypal_transaction_id, kind)`.
12. **Raised by signup link.** LATER, M. `load.ts:180` (`sources: []`; the Sources card draws only when non-empty). `memberships.source_detail` / `signup_link_id` ([section 15](#15-data-model-changes-several-pages-depend-on)), copied to `payments.signup_link_id` at insert, and the link's name kept when the link is gone ("Deleted link", `data.ts:632`). Shape: `Source { id: string; name: string }[]`, `Person.sourceId`.
13. **Sandbox rows in production.** NEEDED soon, S. `payments` and `subscriptions` have no environment. Add `env text not null default 'live' check (env in ('sandbox','live'))` from `paypalEnvironment()`, and filter `env = 'live'` in production, or keep separate databases and say so.
14. **Server-side totals.** LATER, L. Past ~20,000 payments: `payments_numbers(p_from date, p_to date)`, `payments_series(p_from, p_to, p_bucket text)`, `payments_by_tier(p_from, p_to)`, `payments_page(…)`, all America/Toronto, returning null (never 0) for an unknown fee.
15. **Edit a manual payment's tier and amount.** NEEDED soon (with item 4), S. Demo only: `PaymentsPage.tsx` passes `onEdit` to `PaymentSheet` only off real data. `update_payment(p_payment_id uuid, p_tier_id uuid, p_amount_cents integer, p_paid_on date, p_method text) returns text` (`'updated' | 'not_found' | 'not_manual' | 'invalid'`), admin only; refuses PayPal rows (`method = 'online'` or `paypal_transaction_id is not null`); `p_amount_cents > 0`; writes an activity or audit row (admin, old and new tier and amount). Needs `payments.method` and `payments.tier_id` read in `load.ts`. Supersedes the signature in section 2 (which adds `p_note`). Details: [launch-gaps/payments.md](./launch-gaps/payments.md), item 12.

**Bugs or mismatches**

- `20261124000100_payments.sql:57`: `paypal_transaction_id text not null unique` blocks manual, gift and declined rows. Make it nullable and add `check (method <> 'online' or paypal_transaction_id is not null)`.
- `:50` `kind` check lists `payment, refund, reversal`; the frontend's `PaymentKind` also has `gift`, `declined`.
- `:60` `payment_sign` check `(kind = 'payment') = (amount_cents >= 0)` blocks gifts and zero-amount declines. Replace with `(kind in ('payment','gift') and amount_cents > 0) or (kind in ('refund','reversal') and amount_cents < 0) or (kind = 'declined' and amount_cents = 0)`.
- `:16,48`: `subscriptions.person_id`, `payments.person_id` `on delete set null` → `on delete restrict` (section 2, item 1).
- `assign_payment` (`:107-124`) returns void and raises `22023` with two messages; `matchPayment` (`src/app/admin/payments/actions.ts:41-42`) tells them apart by regex on the message. Return text codes (item 6).
- `src/features/payments/queries.ts`: `listMemberPayments`, `listUnmatchedPayments` and `paidThisYearCents` (sums every currency, gross) are unused; `src/features/tiers/actions.ts` and `TiersSection.tsx` are unused. Delete.
- A sale in another currency is dropped from the page (`load.ts:97,157`, CAD only). Fine, but say so in the details.

---

## 7. Signup links (`/admin/signup-links`)

**Works on real data today:** list (`signup_link_counts`), create (`create_signup_link`), QR, copy, spreadsheet, and click counting from `/join` (`record_signup_link_click`).

**Missing backend**

1. **Joins can be faked and are never tied to a person.** BUILT (30 Nov): `complete_join` counts the join on the server with the person, and `record_signup_link_join` is revoked ([join.md](./join.md)). Was: `JoinStep.tsx` calls `recordSignupLinkJoin` when `/join/thank-you` loads; `record_signup_link_join(p_source text, p_visit_id uuid)` (`20261103000000_signup_links.sql:117`) only needs an earlier click with that visit id, which is in the URL. `signup_link_events.person_id` is never set. Fix: stop calling it from the page; carry `source` and `visit` through the join steps onto the subscription (or `memberships.signup_link_id`); record the join on the server when the membership is paid (webhook `ACTIVATED`): `record_signup_link_join(p_source text, p_visit_id uuid, p_person_id uuid) returns void`, service role only, idempotent per (link, person) (the `one_join_per_person` index exists). Revoke anon execute on the join RPC; the click RPC stays anon. Unknown slug: ignore.
2. **Raised per link.** LATER, S (after item 1). Add `raised integer` (whole dollars, net of fees; say so) to `signup_link_counts`.

**Bugs or mismatches**

- `src/features/signup-links/links.ts`: links use `NEXT_PUBLIC_JOIN_URL` (baked in at build). Unset, they fall back to the Vercel project's production domain (`NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL`), then the page's own origin. The old default, `join.socialdevelopmentcentre.ca`, doesn't exist (the domain isn't registered). Before any QR code is printed: pick SDC's address for the join page (e.g. `join.waterlooregion.org`), point its DNS at the Vercel project, add it as a domain there, and set `NEXT_PUBLIC_JOIN_URL` to `https://<it>/join`.
- No delete by design (slugs are fixed by `keep_signup_link_slug`).

---

## 8. Join page (`/admin/join-page`) and the public join flow

**Works on real data today, once `20261128000400_join_page.sql` is applied (section 14):** `/admin/join-page` reads `get_join_page()` and publishes with `publish_join_page()` (content and tiers together); `/join`, `/join/thank-you` and the design pages read `get_join_page()` and fall back to today's copy (`DEFAULT_JOIN_PAGE`) when nothing is published or the read fails.

**Missing backend**

1. **Join page content and tiers.** BUILT (28 Nov), not applied. `supabase/migrations/20261128000400_join_page.sql`, tests in `supabase/tests/join_page.test.sql` (written, not run here: no local Postgres). Spec: [launch-gaps/join-page.md](./launch-gaps/join-page.md).
   - `public.join_page` (one row: `content`, `published_at`, `published_by` → `people`), RLS on, no policies.
   - `get_join_page() returns jsonb` (`{ content, published_at, tiers: [{ id, name, price_cad }] }`), anon and authenticated.
   - `publish_join_page(p_content jsonb, p_tiers jsonb default null) returns timestamptz`, admins only: checks the content (`join_page_content_valid`), then applies the tier list through `archive_tier`, `update_tier` and `add_tier` in the same transaction (no reordering: tiers keep their stored order, new ones last). `42501` not an admin, `22023` invalid, `23505` a tier name clash.
   - App: `src/features/join-page/queries.ts` (`loadJoinPage`, `getJoinPage`), `actions.ts` (`publishJoinPage`, with `requireAdmin()`), `src/app/admin/join-page/JoinPageLive.tsx`. The sidebar entry shows in production.
   - Left: a rename that swaps two tiers' names in one publish fails with "Another tier already has this name" (`update_tier` hits the unique index mid-way); publish twice instead.
2. **Nobody can join on their own.** BUILT (30 Nov), not yet tried against PayPal: [join.md](./join.md). Left from the list below: the thank-you page's renewal wording, `ends_at` from PayPal, and removing `PLANS`. Was:
   - `/join/details` and `/join/payment` are placeholders (`src/app/join/details/page.tsx`, `payment/page.tsx`). `startSubscription` (`src/features/payments/actions.ts:47`) needs a signed-in member (`requireMember`), and members don't sign in. The design is `src/app/design/membership/` and `/design/membership/welcome`.
   - Needed:
     - `list_public_tiers() returns table (id uuid, name text, price_cad integer, description text, position integer)`, granted to anon (today `list_offered_tiers` raises `42501` for non-members). Offered, non-archived tiers only.
     - A public server action `startJoin({ firstName, lastName, email, tierId, source?, visit?, referralId? })`: find or create the person by lower(email) (never reveal whether they exist), create the PayPal subscription on the tier's current yearly plan with `custom_id` = person id, insert a `pending` subscription with `tier_id` and `price_cad`, return PayPal's approve URL. Rate-limit per IP and per email. If the person already has a current manual membership, pass `start_time = ends_at` so they aren't charged twice.
     - The membership is created only by the webhook (`BILLING.SUBSCRIPTION.ACTIVATED` / `PAYMENT.SALE.COMPLETED`), never by the redirect: `add_member` (with `source = 'signup_link' | 'referral' | 'join'`), tier set, `ends_at` from PayPal, signup-link join and referral credit recorded.
     - `/join/thank-you` reads the new membership by a signed, short-lived token in the return URL (not a sign-in) and shows "Your membership renews {date}" while pending shows a waiting state.
     - Remove `PLANS` / `PAYPAL_PLAN_ID_INDIVIDUAL` (`config.ts:19`).

---

## 9. Community survey (`/admin/community-survey`) and `/survey/[token]`

**Works on real data today:** the whole admin page (insights, responses, sends, the questions editor: `save_survey_draft`, `discard_survey_draft`, `publish_survey_draft`), personal survey links in emails, and the public survey (`survey_open`, `survey_save_answer`, `survey_view_question`, `survey_finish`; rate limit 120 writes a minute per invite; closed after 60 days or when not a member). The only gate is `page.tsx:25` (demo branch).


**Community survey link in emails: Not completed yet.** NEEDED, not BLOCKER: the rest of launch works without it. It becomes a BLOCKER only if the survey is sent at launch.
- The chip is in the editor's "@" menu in demo and real mode (one shared list, `src/features/email-editor/variables.ts`). On real data it needs `20261126000000_community_survey.sql` applied (`survey_invites`, `create_survey_invites`, `email_deliveries.community_survey_link`), then `20261127000100_footer_refer_link.sql` and `20261128000500_email_deliveries_survey_link.sql` after it.
- The daily run must call `create_survey_invites()` after `prepare_due_sends()` and before sending.
- End-to-end check, not done yet: a sent email holds a working personal `/survey/<token>` link, and a send with the chip but no invite is held, not sent without it.

**Missing backend**

1. **Filters the page shows but the backend ignores.** NEEDED soon, M (or hide them on real data first, S). `queries.ts` `filterArgs` sends only `p_period`, `p_version`, `p_tag`, and `view.ts:246` passes only the first tag. Joined, Membership, Not tagged, Interests, Ways, Location and Availability (`components/filters.tsx`) do nothing; counts are wrong. Add to `survey_scope`, `survey_answers_insights`, `survey_responses_list` and `survey_sends_insights`: `p_tags uuid[]`, `p_tag_mode text`, `p_not_tags uuid[]`, `p_joined_op text`, `p_joined_from date`, `p_joined_to date`, `p_membership text[]` (default subscribed), `p_interests text[]`, `p_ways text[]`, `p_location text[]`, `p_availability text[]`. Spec: `docs/backend/community-survey.md`, "Filters the page has that the RPCs don't take yet".
2. **Download spreadsheet.** LATER, M. The real page never passes `onDownload`. `survey_responses_export(<same filters>) returns jsonb` (`ResponseDetail[]` across versions) plus an xlsx writer (none in the dependencies) or CSV.
3. **Ranking spread and one response against everyone.** LATER, M. `survey_answers_insights` doesn't return `RankAverage.positions` or per-response `ChoiceCount`.
4. **Person panel tab.** See section 2, item 5.

**Bugs or mismatches**

- `src/app/survey/[token]/page.tsx`: `openInvite` throws on any RPC error and the page has no handling, so an outage shows the generic error page. Catch it and show a `SurveyMessage` with Try again. S.
- "Opened" counts include link scanners (`link_opened` at most once per 10 minutes). Known, accepted.
- Intake labels are matched as text into survey choices (`survey_intake_choice`). Changing `src/features/intake/copy.ts` labels silently turns mirrored answers into Other; keep `tests/community-survey.db.spec.ts` passing.

---

## 10. Admins (`/admin/admins`)

**Works on real data today:** list, invite (`add_admin`), resend invite (`resendSignInLink`), remove or leave (`remove_admin`, last-admin guard). The `DEMO_DATA` checks (`AdminsPage.tsx:169,192,298`, `page.tsx:10`) only switch between demo and real calls; nothing is hidden.

**Missing backend:** none.

**Bugs or mismatches**

- "Invite sent" can show when the email failed. NEEDED soon, S. `addAdmin` (`src/features/admins/actions.ts:37`) and `resendSignInLink` (`src/features/people/actions.ts:10`) call `sendSignInLink`, which reports `"sent"` on any failure to avoid revealing addresses (`src/features/auth/actions.ts:44`). Both callers are admin-only, so call the inner `emailSignInLink` and return its real error; keep the masking only on the public sign-in form.
- `remove_admin` keeps no record of who removed whom. LATER.

---

## 11. Settings (`/admin/settings`)

**Works on real data today:** your name (`update_own_name`), your email (read-only), the email footer and refer-link words (`set_email_footer`), 11 of the 13 email alerts (`admin_alert_settings`, `set_admin_alerts`, from #102), theme, delete your account (`remove_admin` on yourself).

**Missing backend**

1. **Email alerts: two rows stay on demo data.** Built in #102 (`20261128000200_admin_alerts.sql`, `getAlertSettings`, `saveAlerts`, the daily digest; see [notifications.md, "Email alerts"](./notifications.md#email-alerts)). On real data Settings shows the 11 alerts in `ALERTS` (`src/features/notifications/alerts.ts`); **Membership cancelled** and **Tier changed** show on demo data only, because nothing writes `cancels` or `pausesOrTierChanges` yet (section 18). The backend already stores and sends both: once a writer exists, add them to `ALERTS`. S.
2. **Reply-to address.** NEEDED soon, S. Gates: `SettingsPage.tsx:134`, `:373`. Today `REPLY_TO` is hard-coded (`src/features/automatic-emails/footer.ts:7`). `app_settings (id boolean primary key default true check (id), reply_to text check (reply_to ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'), updated_by uuid, updated_at timestamptz)`, `get_reply_to() returns text` (admin), `set_reply_to(p_email text) returns void` (admin). The run reads it with the secret client and falls back to the constant.
3. **Community photo** (for the refer page; moved from Settings to the Join page on 28 Nov). LATER, L. Gate: `src/app/admin/join-page/JoinPageDemo.tsx` passes the editor's `photo` prop; `JoinPageLive.tsx` passes none, so it's hidden in production. Spec: [launch-gaps/join-page.md](./launch-gaps/join-page.md), "Community photo". Storage bucket `community-photos` (public read, admin write), `community_photo (id boolean primary key default true check (id), path text, file_name text, alt text check (length(alt) <= 250), updated_by uuid, updated_at timestamptz)`, actions `uploadCommunityPhoto(file)`, `saveCommunityPhoto({ path, alt } | null)`, `getCommunityPhoto()`, a server-side type and size check (JPEG, PNG, WebP, 5 MB), cleanup of unused uploads, and the Supabase host in `images.remotePatterns`. The refer page still uses the static `referral-photo.jpg`.
4. **Support row.** S, no backend. Gate: `SettingsPage.tsx:446`. `SUPPORT_EMAIL = "bsf-support@example.com"` (`:39`) is a placeholder; use the contract address (`BSF_SUPPORT_EMAIL` in `@/lib/contact`) and show the row.

---

## 12. Member-facing pages

**Works on real data today:** `/refer/[token]` (`referral_page`, `refer_friend`: anon, 10 new referrals per referrer a day, one invite per address ever, never says whether the friend is a member), the footer refer link (`email_deliveries.can_refer`), `/unsubscribe/[token]` (`unsubscribe_by_token`, `resubscribe_by_token`; opening the page changes nothing), `/unsubscribe/[token]/one-click` (POST), `/survey/[token]` (section 9), `/intake-form` (`submit_intake`), `/goodbye` (static, after an admin leaves).

**Missing backend**

1. **Cancel membership by link.** BLOCKER (the footer's Cancel link and the unsubscribe page's Cancel button have no page), M.
   - Today: cancel exists only for a signed-in member (`cancelMyMembership`, `src/features/payments/actions.ts:93`) and for admins. The footer leaves the Cancel link out (`SENT_LINKS = ["unsubscribe", "refer"]` in `src/features/email-footer/doc.ts`). The unsubscribe page doesn't pass `cancelHref`. Design: `/design/cancel-membership` (reason, "Switch to a lower tier", confirm, "kept", "cancelled").
   - Backend: a public route `/cancel/[token]` (add to `signInPathFor` in `src/features/auth/portals.ts`; opening it changes nothing, the button POSTs) and a server action `cancelByToken(token: string, reason?: string): Promise<ActionState>` using the secret client:
     - resolve `people.unsubscribe_token` → person; unknown token → the same "link doesn't work" message;
     - live subscription not pending → PayPal cancel, treating 404/422 as already cancelled; pending → cancel at PayPal too (section 17, item 4);
     - then end the membership (the cancellation model in [section 15](#15-data-model-changes-several-pages-depend-on): write `membership_cancellations` with `source = 'member'` and the reason, delete the `memberships` row). A member with no subscription (cash) just has the membership ended;
     - safe to repeat; `notifyAdmins('cancels', 'cancels:' || coalesce(subscription_id, person_id), { person, reason })`.
     - Or as one RPC for the database part: `cancel_by_token(p_token uuid, p_reason text default null) returns text` (`'cancelled' | 'not_member' | 'not_found'`), service role only, called after PayPal.
   - Then add `"cancel"` to `SENT_LINKS`, render `/cancel/<token>` in `render.ts`, and pass `cancelHref` on the unsubscribe page for members.
   - "Switch to a lower tier" on the cancel page: `change_tier_by_token(p_token uuid, p_tier_id uuid) returns text`, plus a PayPal plan revise (section 17, item 1). LATER (the client decides).
2. **Unsubscribe reason question.** LATER (unless SDC insists), M. `/unsubscribe/[token]` doesn't pass `askReason`. `people.unsubscribe_why text check (unsubscribe_why in ('too-many','not-relevant','done'))`, cleared by `resubscribe_by_token`; `give_unsubscribe_reason(p_token uuid, p_reason text) returns boolean`, anon, sets it only while unsubscribed, keeps the first answer. Don't reuse `unsubscribe_reason` (that's `self | admin | complaint | imported`). Show it in the People panel.
3. **Referral invite emails are never sent.** DONE (1 Dec): sent right after the request and retried by the daily run; see [referrals.md](./referrals.md#invite-emails). Was: BLOCKER if "Email them for me" stays on `/refer`, M. `refer_friend` sets `referrals.invite_requested_at` and the page says "we've taken it from here", but nothing reads it or writes `invite_sent_at`. Add `claim_referral_invites(p_limit integer) returns table (referral_id uuid, friend_email text, friend_link text, referrer_name text)` (service role; re-checks the friend is still emailable: not a member, not unsubscribed, bounced or suppressed; claims with `for update skip locked`) and `mark_referral_invite_sent(p_referral_id uuid) returns void`, called from the daily run. One email ever per address, no reminders, unsubscribe link included, names the referrer, says why they got it.
4. **Friend link target.** DONE (30 Nov): `/join?ref=<referral id>`, credited by `complete_join`. Was: `friendLinkPath` (`src/features/referrals/types.ts:36`) points at `/intake-form/sdc-members?r=<id>`; the plan is `/join?via=referral&ref=<code>`, which `/join` doesn't read. Pick one; the real join flow (section 8, item 2) must credit the referral by id or by email match.
5. **Retire the member area.** NEEDED soon, M. `/` (`MembershipCard`: pay, cancel, resume), `/membership/thanks` and `/tiers` all need `requireMember` and a member sign-in, which goes against "only admins sign in". Replace them with the join flow (section 8), the cancel link (item 1) and PayPal's own "manage payments" page. `choose_tier` is once-only; tier changes go through `set_member_tier` (admins) or `change_tier_by_token`.

---

## 13. Sign-in

**Works on real data today:** the admin magic link (`can_sign_in` via the secret client, `signInWithOtp`, `/auth/confirm` → `verifyOtp` → `record_sign_in` → `is_admin`), 7-day admin sessions, expired and no-access messages.

**Missing backend**

1. **Link scanners burn the sign-in link.** NEEDED soon, S. `/auth/confirm` consumes the one-time token on GET; Microsoft SafeLinks and similar (waterlooregion.org) prefetch it, so the admin sees "expired". Make the email link (`supabase/templates/sign-in.html:28`) open a page with a button that POSTs to verify.
2. **No app-level rate limit on sign-in emails.** NEEDED soon, S. `sendSignInLink` is a public action. Add a limit per IP and per email (the Gmail daily quota is shared with member emails).
3. **Sign-in links built from the `Origin` header.** LATER, S. `links.ts` uses the request origin and throws without one. Use `APP_ORIGIN`; check Supabase's redirect allow-list has no broad wildcards.
4. **Member sign-in.** NEEDED soon, S. `/login` with `can_sign_in(…, 'member')` tells non-members "not allowed" (reveals who's a member) and shows placeholders "{SDC contact email}" and two URLs (`lib/contact.ts`, `SignIn.tsx:502-510`). Turn the member portal off.

---

## 14. Migrations to apply, in order

1. **Fix the two version clashes first.** `supabase db push` records one version per number, so the second file of each pair is skipped or errors.
   - Done (#100, 28 Nov): payments was renamed from `20261124000000` to `20261124000100_payments.sql`, so it no longer shares a version with `20261124000000_email_footer.sql`. On production, where it already ran under the old version, record the new version as applied instead of running it again (see #100).
   - `20261027000000_intake_page_visits.sql` and `20261027000000_rename_page_visit_link_token.sql`: `intake_page_visits` runs `create table public.page_visits` although `20261008000000_page_visits.sql` already created it, and the rename file renames a column on the old table. Production ran them by hand. Fix: add `drop table if exists public.page_visits cascade;` at the top of `intake_page_visits.sql` and delete the rename file (or give it its own number and make it a no-op when the column doesn't exist). `tests/db/harness.ts:41-51` works around this; `supabase/tests/run.sh` doesn't, so a fresh replay fails.
   - Before renaming, check `supabase_migrations.schema_migrations` on sdc-dev and production: if a version is already recorded, rename to a number that isn't.
2. **Apply to production, in order** (tables, columns and functions only):
   1. `20261121000000_tag_colors.sql`: `tags.color`, `set_tag_color`
   2. `20261121000100_automatic_email_description.sql`: `automatic_emails.description`
   3. `20261121000200_send_to_unsubscribed.sql`: the per-email "also send to unsubscribed" flag
   4. `20261121000300_split_automatic_email.sql`: not needed any more. Split by a tag was removed from the product (PM decision, 28 Nov) and nothing reads it. Skipping it and dropping the file is cleaner; applying it is harmless.
   5. (Was `20261123000000_admin_notifications.sql`, the bell. Dropped: it's the same file as main's `20261128000000_admin_notifications.sql`, number 11, so only main's version stays.)
   6. `20261123000100_referral_names.sql`: `split_referred_name`, `refer_friend` with a first-name greeting
   7. `20261124000000_email_footer.sql`: `email_footer`, `set_email_footer`
   8. `20261124000100_payments.sql` (renamed): `subscriptions`, `payments`, `paypal_events`, `end_paid_membership`, `assign_payment`
   9. `20261126000000_community_survey.sql`: the survey, personal survey links, the intake backfill and trigger, `email_field_available` with `community_survey_link`, and a new `email_deliveries` with the survey link
   10. `20261127000100_footer_refer_link.sql`: the refer link in every footer (`set_email_footer` needs exactly one refer link; label rules) and `email_deliveries` again with `can_refer`. This is main's file from Carolyn's #99, unchanged (it may already be applied on production). Written before the survey, it drops `community_survey_link`; number 16 puts it back.
   11. `20261128000000_admin_notifications.sql` (main's, #102): the bell, `admin_notifications` and the triggers that write them. Main's files 11–14 are unchanged and may already be applied on production.
   12. `20261128000100_payment_notifications.sql` (main's, #102): the payment notifications, from triggers on `payments` and `subscriptions`
   13. `20261128000200_admin_alerts.sql` (main's, #102): email alerts (`admin_alert_settings`, `set_admin_alerts`) and the digest functions
   14. `20261128000300_automatic_email_date_trigger.sql` (main's, #103): `automatic_emails.send_on` and the `on_date` trigger (send once on a set date)
   15. `20261128000400_join_page.sql`: `join_page`, `get_join_page`, `publish_join_page` (the Join page and its tiers). Needs `tiers` (`20261117000000_membership_tiers.sql`).
   16. `20261128000500_email_deliveries_survey_link.sql`: `email_deliveries` with both `can_refer` and `community_survey_link` (the `survey_invites` join). Without it every survey email is held. If 10 is already applied on production and 9 isn't, `supabase db push --include-all` applies 9; 16 runs after both.
   - Then run `notify pgrst, 'reload schema';`.
3. **sdc-dev** is missing at least `tag_colors`, `split_automatic_email` (no longer needed) and `admin_notifications` (so Automatic emails and the bell show their error states there until `tag_colors` and `admin_notifications` are applied). Nothing records whether `email_footer`, `payments`, `community_survey` or `footer_refer_link` are on sdc-dev or production. Check with `supabase migration list` against each project before pushing.
4. `docs/backend/database-changes-to-apply.md` row 1 names `20261112000000_referrals.sql`; the file is `20261120000000_referrals.sql`.
5. After every new migration from this list, regenerate `src/lib/supabase/database.types.ts`. Today it matches the migrations exactly, and every `.rpc()` and `.from()` in `src` exists in a migration.

---

## 15. Data-model changes several pages depend on

Do these as a small number of reviewed migrations. Each line names who reads it.

**people**
- `deleted_at timestamptz` (tombstone; People delete, Payments "Deleted person", Command K, add/import matching). Every people read skips `deleted_at is not null`.
- FKs from `payments.person_id` and `subscriptions.person_id` → `on delete restrict`.
- Optional: `address text` (Edit person), `unsubscribe_why text` (unsubscribe reason), `last_emailed_at timestamptz` (Last emailed).

**memberships**
- `ends_at date not null` **already exists** (`20261028000000_membership_ends.sql`, default join date + 12 months, `set_membership_end`), but nothing moves it. It must be the paid-through date:
  - on `ACTIVATED` and every `PAYMENT.SALE.COMPLETED`: `ends_at = (next_billing_time at time zone 'America/Toronto')::date`, through `renew_membership(p_person_id uuid, p_ends_at date) returns void` (service role; only moves forward);
  - on a manual payment: `greatest(ends_at, paid_on) + 12 months`;
  - a daily job ends memberships whose `ends_at` plus a grace period has passed and that have no live subscription (cash members who didn't renew, PayPal subscriptions that stopped). Grace period: SDC to decide. Without this, a member who stops paying stays a member forever.
  - People shows "Renews {date}" (PayPal) or "Ends {date}" (manual) from it.
- `source text check (source in ('admin','import','signup_link','referral','intake','join'))`, `source_detail text` (link name), `signup_link_id uuid references signup_links on delete set null`. Set by `add_member`, `add_members` and the join flow. Read by People ("Added without payment", "Joined via"), Payments (Raised by link), the `memberJoins` notification.
- `tier_id` exists. Written by `set_member_tier`, `record_manual_payment` and the join webhook.

**Cancelled memberships** (People's Cancelled filter, cancel by link, admin cancel)
- Keep "a `memberships` row = a current member": 16 migrations and many readers (email eligibility, Outbox, survey invites, referrals, Payments, Command K, tiers, unsubscribe page) rely on it, and `end_paid_membership` already deletes the row. Adding `cancelled_at` to `memberships` would mean adding `and cancelled_at is null` to all of them.
- New table `membership_cancellations (id uuid primary key default gen_random_uuid(), person_id uuid not null references people(id) on delete restrict, joined_at date, tier_id uuid references tiers(id), subscription_id uuid references subscriptions(id), cancelled_at timestamptz not null default now(), cancelled_by uuid references people(id) on delete set null, source text check (source in ('member','admin','paypal','expired')), reason text)`. Admin read policy.
- `end_paid_membership` writes a row here before deleting the membership (source `paypal` from the webhook, `admin` or `member` from the actions). People unions the latest row for people with no current membership.
- `member_events` kind check gains `cancelled` (and `tier_cleared`).

**payments**
- `tier_id uuid references tiers(id)` (no cascade, nullable). Back-fill: `update payments p set tier_id = s.tier_id from subscriptions s where s.id = p.subscription_id`.
- `method text not null default 'online' check (method in ('online','cash','cheque','etransfer'))`. PayPal rows are `online`. Cash and cheque are separate values (1 Dec): `PaymentDialog` offers E-transfer, Cash and Cheque, and Payments filters and exports by them. No rows exist yet, so there is nothing to split; never add a combined `cash_or_cheque` value.
- `note text`, `gift boolean not null default false`, `recorded_by uuid references people(id) on delete set null`, `matched_by uuid`, `matched_at timestamptz`, `paypal_event_id text`, `dispute_id text`, `signup_link_id uuid`, `env text` (section 6, item 13).
- `paypal_transaction_id` nullable, with `check (method <> 'online' or paypal_transaction_id is not null or kind = 'declined')`.
- `kind` check adds `gift`, `declined`; the `payment_sign` check rewritten (section 6, bugs).
- Fee on chargebacks: store PayPal's dispute fee as `fee_cents` on the `reversal` row when the payload has it.

**subscriptions**
- `tier_id uuid references tiers(id)` and `price_cad integer` (what PayPal actually charges, whole dollars), set at start from the plan. Read by Payments (`Person.pays`, tier on a past date), the webhook (tier on each payment), automatic-email tier rules.
- `gifts_membership boolean not null default false` (LATER, gifts).

**tiers**
- `tier_plans (id uuid primary key default gen_random_uuid(), tier_id uuid not null references tiers(id), price_cad integer not null, paypal_plan_id text not null unique, active boolean not null default true, created_at timestamptz default now())`: one yearly PayPal plan per tier and price.
- `tier_price_history (tier_id uuid references tiers(id), price_cad integer, until date)`.

---

## 16. Email sending

The daily run (`src/app/api/automatic-emails/run/route.ts`) renders and sends everything: automatic emails, Outbox edits, survey links, the refer link and the footer. Fix these before launch, in this order:

1. **Production without SMTP settings marks every email "sent".** BLOCKER, S. `createSender()` (`src/features/automatic-emails/sender.ts:29-30`) falls back to the log-only sender when `SMTP_*` is missing, and that sender returns `ok: true` (`:84`), so `record_send_result` writes `sent`. In production (`VERCEL_ENV === "production"`), return 500 before `prepare_due_sends` when SMTP isn't configured.
2. **A retried send ignores a new unsubscribe or bounce.** BLOCKER (CASL), S. A failed send stays `sending` and is retried the next day; `email_deliveries()` (last recreated in `20261128000500_email_deliveries_survey_link.sql`) selects `status = 'sending' and state = 'published'` without checking the person. Add `and (e.send_to_unsubscribed or public.can_email(s.person_id))`, and mark the excluded ones `not_sent` with reason `unsubscribed` or `bounced`.
3. **Double sends and throughput.** BLOCKER, M.
   - No claim step: two overlapping runs (cron plus `?force=1`, or a retried invocation) send the same rows. Add `claim_sends(p_limit integer) returns <email_deliveries' columns>`: `update email_sends set attempts = attempts + 1, claimed_at = now() where status = 'sending' and (claimed_at is null or claimed_at < now() - interval '15 minutes') … for update skip locked returning …` (new columns `attempts integer not null default 0`, `claimed_at timestamptz`).
   - If SMTP succeeds and `record_send_result` fails (`route.ts:86-93`, only logged), the email goes again tomorrow. Retry `record_send_result` and reuse the Message-ID.
   - `TIME_BUDGET_MS = 50_000`, `maxDuration = 60`, one new SMTP connection per email: about 25–50 emails a run, and leftovers wait a day (the second cron is skipped by the hour check, `route.ts:23`). Use `pool: true` with a few parallel sends, raise `maxDuration` (Vercel Pro or Fluid), or loop the route until nothing is left.
   - Gmail limits: 500 a day (free) or 2,000 (Workspace), shared with Supabase sign-in emails.
   - An early 500 (`route.ts:49-67`: deliveries, fallbacks or footer failing) skips `finish_email_run` and `refresh_outbox_notifications`. Wrap so both always run.
4. **The default footer has no mailing address.** BLOCKER (CASL), S. `defaultFooterDoc` (`src/features/email-footer/doc.ts:125`) says "Mailing address to come". Save SDC's real address in Settings before launch; make the run refuse to send when no `email_footer` row exists.
5. **Links take the request's host.** NEEDED soon, S. `renderDelivery(delivery, request.nextUrl.origin, …)` (`route.ts:85`) builds permanent unsubscribe, refer and survey links from whatever host the cron hit. Add `APP_ORIGIN` and use it here, in `src/features/referrals/actions.ts`, and in sign-in links.
6. **List-Unsubscribe-Post one-click.** NEEDED soon (Gmail and Yahoo require it for bulk senders), S. `sender.ts:69` sends only `List-Unsubscribe: <…/unsubscribe/<token>>`. Send `List-Unsubscribe: <${APP_ORIGIN}/unsubscribe/<token>/one-click>, <mailto:…?subject=unsubscribe>` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`. The POST route exists and answers 200 for unknown tokens; keep the footer link on the page URL.
7. **Bounce detection.** NEEDED soon, L. Nothing marks a bounce: `record_email_event(email, 'hard_bounce' | 'complaint', detail)` exists (service role) but has no caller, because Gmail SMTP returns bounces as emails. Move to a provider with webhooks (Postmark, SES, Resend or SendGrid; the `Sender` interface and `provider_message_id` are ready), add `POST /api/webhooks/email` (signature-verified, public in `signInPathFor`) calling `record_email_event` and a new `record_send_bounce(p_provider_message_id text, p_detail text) returns void` that sets a new `email_sends.bounced_at` (a sent row can't flip to `not_sent` under `sent_has_time`). `outbox_not_sent` returns sent-then-bounced rows. Treat an SMTP 5xx "mailbox doesn't exist" as a hard bounce at once, not three days of retries. Then Outbox Resend (section 4, item 2).
8. **Cancel by link.** See section 12, item 1 (`cancelByToken` / `cancel_by_token`, then add `"cancel"` to `SENT_LINKS`).
9. **Reply-To** from Settings (section 11, item 2). LATER, S.
10. **Referral invites** are sent by the same run (section 12, item 3).
11. **Potluck and membership emails.** NEEDED soon, S–M. The admin invite, the redesigned notifications digest, and the two member confirmations (cancelled, tier changed): copy, triggers and changes in [system-emails.md](./system-emails.md). The sign-in template is already updated there; it needs pasting into Supabase.

---

## 17. PayPal

> **Checklist for the join flow's PayPal work: [launch-gaps/gifted-memberships.md](./launch-gaps/gifted-memberships.md).** It covers creating tier plans on Publish (a tier edit needs a PayPal step: never change a plan's price in place), `startJoin` with the "Support gifted memberships" choice (the join page's checkbox is built behind `giftEnabled`), the webhook's amount check and gift split, and the guarded fixes for payments not linked to a person. Where it's more specific than items 1, 2 and 6 below, it wins.

Code: `src/features/payments/` (`paypal.ts`, `webhook.ts`, `actions.ts`, `config.ts`), `src/app/api/webhooks/paypal/route.ts` (signature verified through PayPal, events logged in `paypal_events`, skipped when already processed). Handled: `BILLING.SUBSCRIPTION.ACTIVATED`, `RE-ACTIVATED`, `PAYMENT.FAILED`, `SUSPENDED`, `CANCELLED`, `EXPIRED`, `PAYMENT.SALE.COMPLETED`, `REFUNDED`, `REVERSED` (`webhook.ts:22`; `RE-ACTIVATED` also brings a `cancelling` one back).

1. **Yearly plans per tier.** BLOCKER, M–L. Today there's one plan (`PLANS` in `config.ts:19`, `PAYPAL_PLAN_ID_INDIVIDUAL`) and no tier on a subscription.
   - `tier_plans` ([section 15](#15-data-model-changes-several-pages-depend-on)): one plan per (tier, price). A price change creates a new plan for new members; existing subscribers keep theirs (rule: new members only). The webhook finds the tier through `tier_plans.paypal_plan_id = resource.plan_id` when there's no local row.
   - Creating plans: either SDC makes them in PayPal and pastes ids into the Tiers tab (simplest), or `createPlan()` in `paypal.ts` called by `addTierAction` / `updateTierAction`: `POST /v1/catalogs/products` once (`PAYPAL_PRODUCT_ID`), then `POST /v1/billing/plans` with `billing_cycles: [{ tenure_type: "REGULAR", sequence: 1, total_cycles: 0, frequency: { interval_unit: "YEAR", interval_count: 1 }, pricing_scheme: { fixed_price: { value, currency_code: "CAD" } } }]`, `payment_preferences: { auto_bill_outstanding: true, payment_failure_threshold: 1 }`, then activate.
   - `startSubscription` takes a tier id, refuses deleted tiers for new members, sets `subscriptions.tier_id` and `price_cad`.
   - Deleting a tier: members keep `tier_id` and renew on their plan.
   - Tier change mid-year (LATER; the client decides): `POST /v1/billing/subscriptions/{id}/revise` (applies at the next yearly charge; may need buyer approval), handle `BILLING.SUBSCRIPTION.UPDATED`.
   - `FAILED_ATTEMPTS_BEFORE_SUSPEND = 2` (`config.ts:220`) was tuned for monthly; check it for a yearly charge.
2. **Cancelled before approval keeps billing.** BLOCKER, S. Partly fixed by #91: Cancel no longer takes a `pending` subscription (`PAYING`, `actions.ts:24`), and Pay asks PayPal about a pending one first (`settlePending`, `actions.ts:195`: ACTIVE is kept, APPROVED is cancelled, otherwise replaced). Still open: deleting someone from People leaves a `pending` (or `cancelling`) subscription untouched in PayPal (`deletePeople`, `src/features/members/actions.ts`), and `subscriptionActivated` returns when the local row is `cancelled` (`webhook.ts:84`), so a person who approves afterwards is billed every year. Fix: in `subscriptionActivated`, when the local row is `cancelled` or the person is gone, call `cancelSubscription(resource.id, "Cancelled before it was approved")`; and cancel pending subscriptions at PayPal when a person is deleted.
3. **"Already cancelled" counts as success.** BLOCKER, S. Fixed for member and admin cancels by #91 (`endForGood`, `actions.ts:176`, treats 404 and 422 as done); `settlePending` (`actions.ts:227`) still treats only 422 as done. `cancelSubscription` (`paypal.ts:151`) throws on any non-2xx. Treat 422 (`SUBSCRIPTION_STATUS_INVALID`) and 404 as done, so a retry after "PayPal cancelled but our save failed" works. Verify the codes on sandbox.
4. **Fee back-fill.** BLOCKER, S. In `saleCompleted`: when the row exists with `fee_cents is null` and the event has `transaction_fee`, `update payments set fee_cents = $1 where paypal_transaction_id = $2 and fee_cents is null` (don't use `ignoreDuplicates` for that case, `webhook.ts:198`). When the event has no fee, fetch `GET /v1/payments/sale/{id}`. Backstop: a nightly job over the Transaction Search API (`/v1/reporting/transactions`, `transaction_info.fee_amount`) that fills null fees and inserts sales the webhook missed.
5. **A stale CANCELLED event deletes a new membership.** BLOCKER if the PM picks "cancel ends membership", S. Since #91, `end_paid_membership` (`20261127000000_payments_cancel_at_period_end.sql`) only marks the subscription cancelled and keeps the membership, so this can't happen today; it comes back if Cancel ends membership again (see the note at the top of section 6). The old `end_paid_membership` (`20261124000100_payments.sql:85-104`) deleted the person's membership even when the subscription was already cancelled. A delayed or retried `CANCELLED` after the person rejoined removes the new membership. Fix: `update subscriptions set status = 'cancelled' … where id = p_subscription_id and status <> 'cancelled'; if not found then return; end if;` before the delete.
6. **Payer email and out-of-order events.** NEEDED soon, S–M. The sale resource has no payer email. When the subscription isn't ours (`webhook.ts:183`), call `getSubscription(billing_agreement_id)` and store `subscriber.email_address` in `payer_email` (add `subscriber` to `PayPalSubscription`, `paypal.ts:100`). A sale that arrives before `ACTIVATED` is saved with no person forever (`webhook.ts:183-199`): when `ACTIVATED` creates the subscription, re-link earlier payments with that `billing_agreement_id`.
7. **Chargebacks.** NEEDED soon, M. `PAYMENT.SALE.REVERSED` becomes a negative `reversal` row (`moneyBack`, `webhook.ts:226-254`), but: it finds the sale only by `sale_id` (verify the reversal payload has it; fall back to `parent_payment`); a refund or reversal that arrives before its sale loses the person (return 500 so PayPal retries, a few times); no tier is copied; the chargeback fee isn't stored. Handle `CUSTOMER.DISPUTE.CREATED` / `UPDATED` / `RESOLVED`: store `dispute_id`, and notify admins on CREATED so SDC can respond in PayPal (`refunds` with `kind: 'reversal'`, or a new type). What happens to the membership after a chargeback is SDC's call (section 22). No refund UI: SDC never refunds; a refund made directly in PayPal arrives as `REFUNDED` and is recorded the same way.
8. **Renewals.** BLOCKER, S. Each yearly charge refreshes `next_billing_at` (`webhook.ts:204-222`) but not `memberships.ends_at` (section 15). The "renews in a month" reminder needs a `before_end` trigger in `automatic_emails` and variables `tier_name`, `renewal_date`, `renewal_amount` (`src/features/email-editor/variables.ts:27-50`). LATER, M–L.
9. **Notifications from the webhook.** See section 18.
10. **Smaller fixes.** Fixed by #91: `startSubscription` asks PayPal before replacing a stale pending row (`settlePending`). `PAYMENT.FAILED` isn't idempotent: `failed_attempts` goes up on every delivery (`webhook.ts:118`), so a replay can suspend early; dedupe by event id. `isPayPalConfigured()` (`paypal.ts:21`) ignores `PAYPAL_WEBHOOK_ID`, so the route 502s instead of saying "not set up". `PAYPAL_ENV` defaults to sandbox (`config.ts:35`): in production, refuse to start without it.
11. **Go-live steps:** a live PayPal app, a yearly plan per tier, the webhook registered for the handled events (plus `PAYMENT.SALE.DENIED`, `BILLING.SUBSCRIPTION.UPDATED` and the dispute events once handled), ids into Vercel, `PAYPAL_ENV=live`.

---

## 18. Notifications

`notifyAdmins(type, groupKey, data)` (`src/features/notifications/notify.ts`, server only, never throws, calls `notify_admins`, service role) **has no caller yet**: every type built so far is written by a database trigger or the daily run. The 13 types are in `src/features/notifications/types.ts` and the `admin_notifications` check constraint.

| Type | Created today by | What to add |
|---|---|---|
| `outboxWaiting`, `outboxPastDue`, `outboxFailed` | `refresh_outbox_notifications()` at the end of the daily run (`route.ts:110`) | Make sure the run always reaches it (section 16, item 3). Bounces aren't counted. |
| `memberJoins` | trigger `notify_member_event` on `member_events.joined` | Write `source` (the signup link name) or drop that copy |
| `referralJoins` | the same trigger, when `referral_id` is set | – |
| `unsubscribes` | trigger `notify_subscription_event` (skips `imported`) | Also skip `admin` unsubscribes |
| `paymentDeclined`, `paymentsStopped` | triggers on `subscriptions` (`20261128000100_payment_notifications.sql`, #102) | – |
| `paymentUnmatched`, `refunds`, `paymentReceived` | triggers on `payments` (the same migration) | – |
| `cancels` | nothing | `cancelByToken`, `cancelMyMembership`, `cancelMemberSubscription` (if admins want their own cancels), and `subscriptionEnded` on `CANCELLED` (not `EXPIRED`): one key `cancels:<subscription id>` so our cancel and PayPal's echo make one notification; `{ person, reason? }`. Then add its alert to `ALERTS` (section 11, item 1) |
| `pausesOrTierChanges` | nothing | There is no pause: rename to `tierChanges` in `types.ts:21,63`, the check constraint and Settings. Create it from `set_member_tier` and tier changes, `{ person, tier }`. LATER |

For a deleted person, build the `PersonRef` from the row at the time. Priority: `cancels` is BLOCKER (SDC expects it), S–M.

**Email alerts digest:** built in #102; the new layout and what goes in are in [system-emails.md](./system-emails.md#3-notifications-digest). `sendAlertEmails()` in the daily run (`src/app/api/automatic-emails/run/route.ts`) sends each admin on any alert one email listing what's new for their types since their last one (`admin_alert_digests`, `record_admin_alert_sent`, `src/features/notifications/digest.ts`); nothing new, no email. Details: [notifications.md, "Email alerts"](./notifications.md#email-alerts).

---

## 19. Environment variables and cron

**Read today**

| Variable | Used by | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | everything | Without the URL and with the demo flag, sign-in is skipped. Must be set in production. |
| `SUPABASE_SECRET_KEY` | run route, webhook, unsubscribe lookup, sign-in checks, `notifyAdmins` | server only |
| `CRON_SECRET` | `/api/automatic-emails/run` | compared with `!==`; use a constant-time compare |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | `sender.ts:49` | missing in production must fail the run (section 16) |
| `EMAIL_TEST_ALLOWLIST` | non-production sends | |
| `VERCEL_ENV` | `sender.ts:45` | set by Vercel |
| `NEXT_PUBLIC_DEMO_DATA` | `demoData.ts` | never set in production |
| `NEXT_PUBLIC_JOIN_URL` | `signup-links/links.ts` | SDC's join page address, e.g. `https://join.waterlooregion.org/join`; unset, links use the Vercel production domain |
| `PAYPAL_ENV` | `config.ts:35` | `live` or sandbox; default sandbox |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | `paypal.ts` | |
| `PAYPAL_WEBHOOK_ID` | `paypal.ts:170` | required to verify webhooks |
| `PAYPAL_PLAN_ID_INDIVIDUAL` | `config.ts:19` | remove once `tier_plans` exists |

**New:** `APP_ORIGIN` (canonical site URL for email, refer, survey, cancel and sign-in links), `PAYPAL_PRODUCT_ID` (if plans are made through the API), the email provider's API key and webhook secret (bounces).

**Cron today** (`vercel.json`): `/api/automatic-emails/run` at `30 14 * * *` and `30 15 * * *`; the route runs only when it's 10 am in Toronto, so one of the two fires (EDT or EST). Nothing else is scheduled.

**Cron needed** (fold into the daily run, since Hobby allows two entries, or move to Pro):
- referral invites (section 12, item 3)
- PayPal fee back-fill and missed sales (section 17, item 4)
- ending memberships past `ends_at` plus grace (section 15)
- cleanup of unused image and photo uploads (sections 5 and 11)

---

## 20. Security checklist

- **Admin checks.** Every admin server action calls `requireAdmin()` or an `is_admin()`-checked RPC (checked). Every new RPC in this file: admin check first line, `revoke … from public, anon`.
- **Revoke from `authenticated`:** `apply_suppression(uuid)`, `can_email(uuid)`, `recheck_member(uuid)` run for any signed-in user without an admin check. Low risk, but revoke.
- **Public token routes** (`signInPathFor` in `src/features/auth/portals.ts`): `/unsubscribe/*`, `/refer/*`, `/survey/*`, `/join*`, `/intake-form*`, `/goodbye`, `/auth/*`, `/login*`, `/api/webhooks/paypal`, `/api/automatic-emails/run` (secret), `/api/intake/page-visits`. Add `/cancel/*` and `/api/webhooks/email`. Rules for each token page: opening it changes nothing (link scanners), a POST makes the change, unknown tokens get the same message as expired ones (no enumeration), the page shows only the first name, tokens are random UUIDs, and writes are rate-limited (the survey has 120 a minute per invite; refer has 10 a day per referrer). Deleting a person rotates their `unsubscribe_token`.
- **Webhooks** verify signatures (PayPal does through the verify API); the email webhook must too.
- **Spoofable signup joins** (section 7, item 1): move to the server.
- **Sign-in:** the scanner interstitial, the rate limit, `APP_ORIGIN` for links, turn off member sign-in (section 13).
- **`/api/*` and expired sessions** return 401 JSON, not a redirect (section 1).
- **Demo mode:** production must have `NEXT_PUBLIC_SUPABASE_URL` and must never set `NEXT_PUBLIC_DEMO_DATA`.
- **Privacy:** `delete_people` removes survey, intake, referral and notification copies of the person (section 2, item 1).
- **Email HTML** escapes all text, allows only http(s) links and https images (checked).

---

## 21. Order of work

1. **Database safety.** Fix the two version clashes, apply migrations 1–16 to production in order (section 14), regenerate types.
2. **Email safety.** SMTP missing fails the run; `can_email` on retries; `claim_sends`; mailing address in the footer; `APP_ORIGIN`; one-click headers (section 16, items 1–6).
3. **PayPal safety.** Cancel pending subscriptions and cancelled-before-approval; 404/422 as success; guard `end_paid_membership` against stale events; fee back-fill (section 17, items 2–5).
4. **Delete that deletes.** `people.deleted_at`, `delete_people`, FKs to `restrict`, tombstone skips in Payments and Command K, the Add-person Undo fix (section 2, item 1).
5. **Tiers and money.** `tier_plans`, `subscriptions.tier_id` and `price_cad`, `payments.tier_id` / `method` / nullable transaction id and the new checks, back-fill; `ends_at` moved by renewals and manual payments; `record_manual_payment`, `update_payment`, `delete_payment`, `set_member_tier`; Payments counts manual payers (sections 2, 6, 15, 17).
6. **Joining and leaving without signing in.** The real join flow with server-side signup-link and referral credit; `/cancel/[token]` with `membership_cancellations`; the expiry job (sections 7, 8, 12).
7. **Notifications.** `cancels` (section 18). The payment notifications and email alerts are built (#102).
8. **Before go-live:** Documentation guides and file tracing; the Command K trash fix; the admin invite false success; the sign-in scanner interstitial; referral invites (or hide "Email them for me").
9. **Soon after:** reply-to; admin cancel in People; edit person; survey tab and survey filters; tier audience rows and send test; `tag_people_counts` and the `delete_tag` fix; payer email and Match suggestions; unassign and unarchive; bounce detection and Resend. (Join page storage: built, section 8.)
10. **Later:** everything else marked LATER above.

---

## 22. Decisions to confirm with the PM

1. Can admins edit a member's email, or only name? (9 Nov: admins' own sign-in emails can't change. `EditDetailsDialog` has an email field.)
2. Does a cash or e-transfer payment set the membership's end date to the payment date plus 12 months?
3. Grace period after `ends_at` before a membership ends.
4. What happens to a membership after a chargeback: kept, or ended?
5. Do chargebacks come off a person's Lifetime contribution?
6. Should admin-initiated cancels notify the other admins?
7. When a deleted person was someone's referred friend, keep the referral record without names, or remove it?
8. No Undo for delete and tag delete (recommended).
9. Does "Email them for me" on the refer page ship at launch? If so, referral invites are a blocker.
10. Mid-year tier changes: allowed, and from when (PayPal applies a plan change at the next yearly charge)?
