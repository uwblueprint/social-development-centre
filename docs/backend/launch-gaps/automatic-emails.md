# Automatic emails: launch gaps

`/admin/automatic-emails` (one page; an email opens with `?email=<id>`, and `/admin/automatic-emails/<id>` redirects there). The screen is the design in `src/app/admin/automatic-emails/_components/`. With `NEXT_PUBLIC_DEMO_DATA=1` it runs on demo data and the State lab as before. Otherwise `page.tsx` loads real data and the screen calls server actions in `src/features/automatic-emails/actions.ts`. The design works in tag names and its own trigger names; `_real.ts` maps to and from the database's tag ids and trigger names.

## Wired

- **List**: `listAutomaticEmails()` reads `automatic_emails` (all columns in `AUTOMATIC_EMAIL_COLUMNS`, including `description`, `send_to_unsubscribed`, `split_from_id`, `split_tag_id`).
- **Tags** (pickers, chips, pills): `listTagOptions()` reads `tags` (`id, name, color`).
- **Backup text**: `getFallbacks()` reads `email_fallbacks`. Changes call `setEmailFallback` (RPC `set_email_fallback`). If a change fails, the old value comes back and a toast shows.
- **Footer** (editor and preview): `getEmailFooter()` reads `email_footer`, drawn with `FooterContent`.
- **New email**: nothing is written until the first change. Then `createAutomaticEmail` (RPC `create_automatic_email`) runs, and the address changes to the new id without a reload.
- **Autosave**: `saveAutomaticEmail` (RPC `save_automatic_email`) sends the whole draft. Saves run one at a time. A failed save shows the design's "Not saved / Retry" state. If you leave after a failed save, the list goes back to the last saved version.
- **Publish**: saves the latest edits, then calls `publishAutomaticEmail` (RPC `publish_automatic_email`, then `finish_split`). Server blockers show in the dialog as "To publish: …".
- **Split handover (bug fixed)**: if `finish_split` fails after publishing, the action now returns `handover: "failed"` instead of a plain ok. The copy shows the design's "could get both emails" notice. Its Try again calls `finishSplit` (RPC `finish_split`). After a reload, the notice still shows for any published split copy whose original doesn't exclude its tag.
- **Unpublish**: `unpublishAutomaticEmail` (RPC `unpublish_automatic_email`). If it fails, the dialog stays open with the error.
- **Move to trash / Discard**: `trashAutomaticEmail` (RPC `trash_automatic_email`). Following the design's Undo, the call waits 5 seconds. It goes straight away if the tab is hidden, closed or left. If it fails, the email goes back and the design's banner offers Try again.
- **Duplicate**: `duplicateAutomaticEmail` (RPC `duplicate_automatic_email`). **Split by a tag**: `splitAutomaticEmail` (RPC `split_automatic_email`).
- **"N members will get this", the member list and the preview's "Preview as"** (published emails only): `loadEmailOutbox` → `getEmailOutbox()`. This reads RPC `outbox_upcoming(p_days := 1861)`, filtered to the email. The count covers every queued send, not just the first 30 days (bug fixed). It counts each person once. Join dates come from `memberships`, read in chunks of 200 ids. The same call fills the edited, approved and waiting counts for the Unpublish dialog.
- **States**: `loading.tsx` shows the list skeleton. Each query is loaded separately: a failed emails or tags query shows the design's "Couldn't load automatic emails" with Try again (`router.refresh()`). A failed fallbacks or footer query no longer blanks the page (bug fixed). The old `[id]` page that fetched twice is gone; the redirect remains.
- The old built UI (`src/features/automatic-emails/components/`, `joinedQuery.ts`) is deleted, along with `restoreAutomaticEmail` and `getAutomaticEmail`, which the design doesn't use.

## Needs backend (hidden when not on demo data)

- **"N members will get this" for drafts.** The design previews a draft's audience live. Nothing projects who an unpublished email would reach, so drafts show no count. Needed: `automatic_email_preview(p_patch jsonb) returns table (person_id uuid, full_name text, email text, due_on date)`. It should give the people whose trigger already happened and whose send date (event + delay) is still ahead, using the draft's unsaved rule. UI ready in `EmailEditor.tsx` (`real.eligible`) and in the publish dialog's `EligibleAccordion` (`AutomaticEmails.tsx`).
- **"N members missed this email while it was unpublished"** (publish dialog, republishing). Needed: `automatic_email_missed(p_id uuid) returns integer`, counting the paused occurrences that will need approval. The line is in `confirmCopy` in `AutomaticEmails.tsx`.
- **Send test to my inbox** (preview dialog). Needed: a server action `sendAutomaticEmailTest(id, personId | null)` that renders the email for that person (or the sample person) and sends it to the signed-in admin. Button in `EmailDialogs.tsx`.
- **Images and attachments** in the message. No storage or column exists. In production the editor runs with `files={false}`: no Image or Attach buttons, and dropped files are ignored. Needed: a storage bucket, `uploadImage(file) → url`, and `automatic_emails.attachments jsonb` (`[{ name, size, path }]`) handled by `save_automatic_email`. The "Publish without an attachment?" check is off for the same reason.
- **Tags failed, emails loaded** (the design's "Couldn't load your tags" chips state). Tag names exist only in `tags`, so the pills can't be named without that list. In production a tags failure shows the whole-list error with Try again.

## Wiring to check

- `outbox_upcoming` returns every email's sends. The page asks PostgREST to filter to one email (`.eq("automatic_email_id", …)`), but the function still computes them all. With thousands of people, a `p_email_id` argument would be cheaper.
- If the Outbox read fails, the Unpublish dialog loses its "edited / approved / waiting" lines, which looks the same as having none. There's no design state for "couldn't count".
- If the footer fails to load, the editor and preview show an empty footer instead of an error. If the fallbacks fail, the editor shows the default backup text.
- Trash waits 5 seconds before calling the server. If the browser is killed outright (not closed normally), the call can be lost and the email comes back on the next load.
- A brand-new email discarded while its first create is still in flight can leave an empty "Untitled" draft.
- `trash_automatic_email` cancels queued sends for good, which is why Undo works by holding the call back, not by `restore_automatic_email`.
- "View members with this tag" opens `/admin/people?tags=<name>`, the People page's tag filter.

## Migrations this section needs

- `20261121000300_split_automatic_email` (`split_from_id`, `split_tag_id`, `split_automatic_email`, `finish_split`). Without it the emails query fails: sdc-dev shows "Couldn't load automatic emails".
- `20261121000000_tag_colors` (`tags.color`). Without it the tags query fails, with the same result.
- Already relied on: `20261111000000_automatic_emails`, `20261112000000_automatic_emails_editor`, `20261119000000_outbox` (`outbox_upcoming` with `first_name` and `last_name`), `20261121000100_automatic_email_description`, `20261121000200_send_to_unsubscribed`.

## Copy to confirm

- "Something went wrong. Try again." (toast) appears when a backup text or the split Try again fails. It's reused from the old built page; the design has no wording for these.
- "Your latest changes didn't save." (toast) appears when you leave an email whose last save then fails and the list goes back to the saved version. It's the first sentence of the design's editor notice.
- "pick a tag" is a publish blocker for a tag email with no tag. It's reused from the old built page's checks.
