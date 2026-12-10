# People (member directory): backend

The screen is `/admin/people` (`src/app/admin/people/`). `real.ts` maps the backend's shapes into the design's
`Member` type. Product decisions: [../decisions/directory.md](../decisions/directory.md). What is wired, what is
hidden in production and what is still missing, item by item: [People launch gaps](../launch/gaps/people.md).

This file is the data model the screen reads and writes, and the specs for the pieces that don't exist yet.

## Migrations
`20261021021813_member_directory.sql`, then `20261021021938_one_membership.sql` (one kind of member),
`20261023000000_member_events.sql`, `20261028000000_membership_ends.sql`, `20261121000000_tag_colors.sql`,
`20261129000000_cancel_membership.sql`, `20261203000600_membership_expiry.sql`,
`20261203000610_cancellation_ends_at.sql`. Reads go through RLS (admins see everything); every write goes through a
function.

## People and memberships
- `people.first_name`, `people.last_name` are stored; `full_name` is generated from them. `add_member` and
  `add_members` take one name and split it at the first space ("Mary Ann" "Smith" becomes "Mary" "Ann Smith").
- `add_member` and `add_members` only store an address `usable_email` accepts (`20261202000500_usable_email.sql`): one
  plain address of at most 254 characters, with no spaces, separators, quotes, brackets or colon, and a domain of
  letters, digits and hyphens joined by single dots. Anything else returns `invalid_email` and nothing changes.
  `usableEmail` in `src/lib/email.ts` is the same rule, used by the import's review step, Add person and Invite admin.
  `add_admin` itself doesn't check.
- A `memberships` row means "a member now". `joined_at` defaults to now; `add_member(..., p_joined_at)` backdates a
  new member. `tier_id` is the tier they joined on ([tiers.md](./tiers.md)).
- `memberships.join_emails`: the admin's "Send join emails" choice when adding (default true). Automatic emails skip
  the join trigger when it's false. `add_members` (import) always sets it false.
- `memberships.ends_at`: 12 months after joining unless moved by `set_membership_end`. The person panel on People
  shows it as "Ends {date}", or "Renews {date}" with `subscriptions.next_billing_at` (Toronto's calendar) when their
  subscription is `active` and that day is today or later. Nothing on the People screen sets it.
- Adding a member sends no sign-in link. Members never sign in ([../auth.md](../auth.md)).

## Cancelling
Cancelling ends the membership at once (client, 27 Nov 2026; `20261129000000_cancel_membership.sql`). There is no
cancel at period end and no pause.
- `end_membership(person, source, reason, by)` deletes the `memberships` row and writes a
  `membership_cancellations` row (`joined_at`, `tier_id`, `cancelled_at`, `cancelled_by`, `source`: `member`,
  `admin`, `paypal` or `expired` ([Expiry](#expiry)), `reason`) and a `cancelled` member event. Member and PayPal cancels also notify admins
  ([notifications.md](./notifications.md)). It returns false when they weren't a member, so a second call is safe.
- `cancel_memberships(ids)`: admins, from People (panel and selection bar), at most 200 at a time. The
  `cancelMemberships` action first cancels any live PayPal subscription (`cancelMemberSubscription`, which also ends
  the membership through `end_paid_membership`), then calls this for the rest. No Undo: nothing is refunded and the
  PayPal cancel can't be reversed.
- `cancel_by_token(token, reason)`: the member's own cancel page, `/cancel/<token>` ([unsubscribe.md](./unsubscribe.md)).
- Rejoining is a new membership: a new join date and a new payment. `listDirectory()` lists someone who cancelled once,
  by their latest cancellation, unless they have rejoined. People's Membership filter has a Cancelled option.
- Cancelling doesn't unsubscribe anyone. Automatic emails only match members, so a cancelled person gets none.

## Expiry
A membership ends by itself 30 days after `memberships.ends_at` (owner, 3 Dec 2026;
`20261203000600_membership_expiry.sql`, tests in `supabase/tests/membership_expiry.test.sql`). Without it, someone who
paid cash once stayed a member, and kept getting member emails, forever.
- **When:** the first daily run on or after day 31, by Toronto's calendar (`membership_expiry_due`): a membership
  ending 1 January is still a member on 31 January and ends on 1 February.
- **Never:** a membership with a PayPal subscription in any status but `cancelled` (`pending`, `active`,
  `payment_problem`, `suspended` and `cancelling` all keep it, so a suspended subscription nobody cancels keeps its
  member); one whose address has a join waiting on PayPal (`join_requests`); a deleted person
  (`membership_can_expire`).
- **Checked under a lock:** `expire_memberships(p_limit)` (service role) takes each person and membership row with
  `skip locked`, so someone whose payment is being recorded, whose renewal is arriving or who is being deleted at
  that moment is left for the next run. It then works the end date out again (`recompute_membership_end`; here the
  date only ever moves later, so a payment the stored date missed keeps them) and checks the rules again before
  ending anything. At most 200 a run, whatever it is asked.
- **What it writes:** `end_membership(person, 'expired')`: the `membership_cancellations` row has `source = 'expired'`
  and everything that reads cancellations treats it as a cancel (the Cancelled filter, adding the person again,
  Undo of an add, Delete, which payments belong to the current membership). The Activity entry is the `cancelled`
  member event, worded as a cancel. The row keeps the membership's end date (`ends_at`,
  `20261203000610_cancellation_ends_at.sql`): Payments counts an expired manual payer as gone from the day after it,
  the same day as before the membership was ended (`src/app/admin/payments/load.ts`).
- **No emails, no notification:** an expiry sends no "Your membership is cancelled" (it says they won't be charged
  again; the row is written with `email_settled_at` set), starts no "a member cancels" automatic email
  (`queue_cancellation_occurrences` skips the source) and writes no `cancels` notification.
- **Where it runs:** `expireMemberships` (`src/features/members/expire.ts`), a step of the daily run
  (`/api/automatic-emails/run`) after the emails and before the fee fill, only with 10 seconds left before the run's
  deadline. Its answer is the run's `expiry` field (`{ expired }`, plus `skipped` or `error`); an error is logged and
  never fails the run. Running it twice ends nothing more.
- **Turning it off:** set `MEMBERSHIP_EXPIRY=off` (also `0`, `false`, `no`) in the environment and redeploy. Unset
  means on.

## Email subscription
One state per person, for every email. **Check `can_email(person_id)` before every send.**
- `unsubscribed_at` + `unsubscribe_reason`: `self` (their link), `admin`, `complaint` (spam report), `imported` (an
  uploaded list of existing unsubscribes).
- `bounced_at` + `bounce_detail`: one hard bounce. Cleared automatically when the email changes.
- `unsubscribe_token`: the secret in every member link (unsubscribe, cancel, refer). `unsubscribe_by_token` /
  `resubscribe_by_token` work signed out and return the first name (`''` when there is none, `null` for an unknown
  link).
- `unsubscribe_member(id)`: an admin stops someone's emails. There is no admin resubscribe. The People screen calls it
  once per person (`unsubscribeMembers`).
- `import_unsubscribes(emails[])`: known addresses are unsubscribed; unknown ones go to `suppressed_emails` (hashed),
  and `add_member` starts that person out unsubscribed if they're added later.
- `record_email_event(email, 'hard_bounce' | 'complaint', detail)`: for a provider webhook, service role only. Gmail
  SMTP reports neither, so nothing calls it yet.
- `subscription_events`: every unsubscribe, resubscribe, bounce and cleared bounce.

## Tags
- `tags` (name unique, case-insensitive), `member_tags` (who has what now, with `added_at`), `tag_events` (every add
  and remove, with who and when; kept, with `tag_name`, after the tag is deleted).
- `create_tag(name)` returns the existing tag for a name already in use (the import and People use it). The Tags page's New tag uses `create_new_tag(name)`, which returns null instead, so it never recolours or claims a tag another admin just made. `rename_tag` returns `renamed`, `taken`, or `gone` when the tag was deleted (`20261202001010_tag_two_admins.sql`).
  `delete_tag` returns `deleted`, or `in_use` while a draft or published automatic email uses it.
- `tags.color`: one of `stone`, `rose`, `pink`, `orange`, `amber`, `emerald`, `teal`, `sky`, `indigo`, `violet`;
  `stone` by default. `set_tag_color(tag, color)` returns `updated`, `not_found` or `invalid_color`. Set from the
  Tags page and People's tag manager.
- `tag_members(tag, person_ids[])` / `untag_members(...)`: one person or many. Each change is one `tag_events` row (a
  bulk tag shares one timestamp). They call `recheck_member`, which is an empty stub: automatic emails check
  conditions live, so nothing needs it.

## Member events and the timeline
`member_events` is written by triggers, so no path can skip or double one. Kinds: `joined`, `referred_someone`,
`referral_joined`, `tag_added`, `tier_chosen`, `cancelled`.
- `member_timeline`: one member's joins, referrals, tags, notes, emails, subscription changes and cancels.
- `member_email_history`: one member's `email_sends` rows ([automatic-emails.md](./automatic-emails.md)).
- `member_notes`: `add_note`, `edit_note` (keeps the earlier text in `member_note_revisions`), `delete_note` (hides it;
  the row stays). The panel shows one running note, the latest row.

## Referrals
`referrals`: one row per referral, with `referred_id` and `joined_at` set when that person joins. How rows are written
and credited: [referrals.md](./referrals.md).

## App code
- Reads (`src/features/members/queries.ts`): `listDirectory()` (members and cancelled people, tags, tier, payments,
  who referred them; paged by 1,000), `listDirectoryTags()`, `getMember(id)` (panel), `listPayments(personId?)`.
- Writes (`src/features/members/actions.ts`, each returns `ActionState`): `addPerson`, `importPeople`,
  `createTag`, `renameTag`, `deleteTag`, `setTagColor`, `tagMembers`, `untagMembers`, `addNote`, `editNote`,
  `deleteNote`, `unsubscribeMembers`, `cancelMemberships`, `deletePeople`, `loadPerson`.
- Older actions still in that file that the screen doesn't call: `addMember`, `addMembers`, `removeMember`,
  `setMembershipEnd`, `tagByEmails`, `addReferral`, `unsubscribeMember`, `importUnsubscribes`, and `listMembers`,
  `listTags`, `getNoteRevisions` in `queries.ts`.

## Edit person

`updatePerson` → `update_person` (`20261203000400_update_person.sql`) changes the first name, last name and email,
checks only what changed, and saves nothing when the stored values are no longer what the form opened with. Each
change is a row in `person_edits`, which Activity shows as "Name edited" / "Email edited". An admin's email can't be
changed here (it is their sign-in address).

What is kept by address (`intake_submissions`, `join_requests`, `page_visits`: what `delete_people` clears by email)
moves to the new address in the same transaction, and the edit records which rows it moved. So a person's records are
always under their current address, `delete_people` is unchanged, and anything filed under the old address later is
someone else's.

Undo is `undoPersonUpdate` → `undo_person_update`: the admin's own latest save, while nothing has changed since. It
puts back the name and email, the rows the edit moved, and the unsubscribe list. An edit answers `updated_final` and
has no Undo when it cleared a bounce, unlinked a sign-in, brought an unsubscribe, moved a join still waiting on
PayPal, or took an address that already had records filed under it.

Known behaviour when an email changes:

- A stored intake submission (and the survey response made from it) shows the new address, not the one the form was
  submitted with. The earlier address is only in `person_edits`, until the person is deleted.
- Records already filed under the new address become this person's: an address's records belong to whoever holds
  it. Unlinked intake answers there are linked to them (the `link_survey_responses` trigger on `people`).
- A late bounce or spam complaint for the old address is dropped: `record_email_event` finds people by their
  current address.
- A referral invite to the old address is no longer withheld: `refer_friend` looks for a member by current address.
- An unsubscribed person stays unsubscribed, and their old address goes on the unsubscribe list (`suppressed_emails`).

## Not built: specs

### Delete
`deletePeople` cancels any live PayPal subscription, then calls `remove_member`, which only deletes the membership and
cancellation rows. The person, notes, tags, activity and email state stay. The rule (PM): deleting removes notes, tags,
activity and email subscription; payments stay, shown as from a deleted person. The full `delete_people` spec is in
[People launch gaps](../launch/gaps/people.md).

### Admin unsubscribe: who and Undo
- **Who did it.** The timeline shows "Unsubscribed from emails · By Suhanya". Needs an `actor_id` on
  `subscription_events` (null for self, complaint and imported), filled by `unsubscribe_member`.
- **Many at once.** `unsubscribe_members(p_person_ids uuid[])` returning how many changed, in one transaction, so the
  selection bar makes one call and one Undo.
- **Undo, right after only.** Admins can't resubscribe anyone, so Undo needs a narrow exception:
  `undo_admin_unsubscribe(p_person_ids uuid[])`, admins only. It clears `unsubscribed_at` and `unsubscribe_reason` only
  where the reason is still `'admin'`, this admin did it, and it was within the last 10 minutes, and writes a
  `resubscribed` event with the actor.
- Already unsubscribed is a no-op. Bounced addresses stay bounced. Nobody is notified.

### Bulk import
The file is parsed in the browser (`ImportMembersDialog.tsx`), so the backend never sees it. Today `importPeople` calls
`add_members`, then tags. A sturdier version:
- One call for up to 1,000 rows of `{ email, first_name?, last_name?, tags[] }`, plus `add_tags_to_existing`. Creates
  people joined today, "Added by an admin", `join_emails` off, in one transaction per batch.
- Dedupe by email on the server, case-insensitively, against the directory and within the file.
- Per-row results: `created`, `skipped_existing` (with `tags_added`), `duplicate_in_file` or `invalid` with a reason.
- Unknown tag names are created in the same call. Reject over 1,000 rows server-side too.
- Undo from the toast needs the created ids back.

### Tag order
`member_tags` has no order column; tags show in the order they were added. Needed for dragging in the panel:
- `member_tags.position integer not null`, per person, numbered by `added_at` for existing rows. New tags go last.
- `set_member_tag_order(p_person_id uuid, p_tag_ids uuid[])`: admins only. `p_tag_ids` must be exactly the person's
  current tags (else raise). Not logged to `tag_events`.
- Queries return tags by `position`.

### Last emailed
The optional "Last emailed" column. Per person, the newest `email_sends.sent_at` with status `sent`, or `null`.
Scheduled, to-review and couldn't-send emails don't count. Expose it as a view or a maintained `last_emailed_at`, and
sort and filter it on the server if the list is ever paginated.

### Also missing
Edit person, recording manual payments (cash, cheque and e-transfer are separate methods in the UI; there is no
`payments.method` column), tier and first payment when adding, "Added without payment", survey answers per person,
email bodies in Activity, and Undo for delete and tag delete. Specs: [People launch gaps](../launch/gaps/people.md).

## The list's URL
The People view lives in the URL: `person`, `q`, `tags`, `notTags`, `tier`, `membership`
(`subscribed,unsubscribed,cancelled,unpaid`), `joined` (`2025-01-01..2025-06-30`, `>2025-03-01`, `<2025-03-01`), `sort`
(`-name` for descending) and `page`. Defaults are left out. `src/lib/links.ts` has the full scheme, including the old
link forms it still reads. The search box also takes operators (`tag:speaker membership:cancelled`); the screen turns
them into these params. The whole list is loaded and filtered in the browser today.

## Not here
No phone numbers or call logging (client, 23 Oct). No tax receipts (client, 23 Oct). No member self-serve page:
members use links that identify them (unsubscribe, cancel, join, refer).
