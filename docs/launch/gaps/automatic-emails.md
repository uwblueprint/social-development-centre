# Automatic emails: launch gaps

`/admin/automatic-emails` (one page; an email opens with `?email=<id>`, and `/admin/automatic-emails/<id>` redirects there). The screen is the design in `src/app/admin/automatic-emails/_components/`. With `NEXT_PUBLIC_DEMO_DATA=1` it runs on demo data and the State lab as before. Otherwise `page.tsx` loads real data and the screen calls server actions in `src/features/automatic-emails/actions.ts`. The design works in tag names and its own trigger names; `_real.ts` maps to and from the database's tag ids and trigger names.

## Wired

- **List**: `listAutomaticEmails()` reads `automatic_emails` (all columns in `AUTOMATIC_EMAIL_COLUMNS`, including `description` and `send_to_unsubscribed`).
- **Tags** (pickers, chips, pills): `listTagOptions()` reads `tags` (`id, name, color`).
- **Backup text**: `getFallbacks()` reads `email_fallbacks`. Changes call `setEmailFallback` (RPC `set_email_fallback`). If a change fails or the call throws, the old value comes back and a toast shows.
- **Footer** (editor and preview): `getEmailFooter()` reads `email_footer`, drawn with `FooterContent`. It includes the refer link in its saved words (the link's `attrs.label` in the footer document; see [settings-admins.md](./settings-admins.md)). Demo: "Invite a friend".
- **Refer link when sending**: the run route reads the footer from `email_footer` (a footer saved before the refer link existed gets it from `withReferLink`). `renderDelivery` links it to `/refer/<unsubscribe_token>` when `email_deliveries()` says `can_refer` (a current member); otherwise the link is left out of that email. HTML: `… Unsubscribe from emails · <words> · …`; plain text: `<words>: <url>`. Needs `20261127000100_footer_refer_link.sql`; until it's applied, `can_refer` is missing and no email carries the link.
- **New email**: nothing is written until the first change. Then `createAutomaticEmail` (RPC `create_automatic_email`) runs, and the address changes to the new id without a reload.
- **Autosave**: `saveAutomaticEmail` (RPC `save_automatic_email`) sends the whole draft. Saves run one at a time; a save that throws (network blip, 5xx, deploy) counts as failed and never blocks later saves, Publish or Duplicate. A failed save shows the design's "Not saved / Retry" state. Each email keeps its own save timer and status. However the editor closes (its Back button, the browser's Back, opening another email), a waiting save is sent at once; if it fails, the list goes back to the last saved version with a toast. "Leave without saving?" only asks when the last save failed, not while one is on its way. Duplicate waits for the email's pending save first. Leaving the page altogether sends waiting saves at once (not keepalive: a tab close can still lose the last 0.7 seconds of typing).
- **Delay limits**: a delay over the database's maximum (365 days, 52 weeks, 24 months, 5 years) is no longer clamped. It's left out of the save (the database would refuse the whole save) and blocks Publish with "shorten the delay to … or less" until it's shortened. Until then the saved email keeps its previous delay. While a delay is left out, the editor shows "Not saved" (never "Saved as a draft"). The number box keeps what was typed ("1.5", "-3"); on leaving it, anything that isn't a whole number goes back to the number it had.
- **Publish**: saves the latest edits, then calls `publishAutomaticEmail` (RPC `publish_automatic_email`). Server blockers show in the dialog as "To publish: …".
- **Split by a tag: removed from the product (PM decision, 28 Nov).** The frontend no longer reads `split_from_id` / `split_tag_id` or calls `split_automatic_email` / `finish_split`; an email split earlier shows as a normal email.
- **Unpublish**: `unpublishAutomaticEmail` (RPC `unpublish_automatic_email`). If it fails, the dialog stays open with the error.
- **Move to trash / Discard**: `POST /api/automatic-emails/trash` (`src/app/api/automatic-emails/trash/route.ts`, RPC `trash_automatic_email`; the route checks the signed-in person is an admin, and the RPC checks again). Following the design's Undo, the call waits 5 seconds. It goes straight away if the tab is hidden, closed or left, as a `fetch` with `keepalive`, so a normal tab close no longer cancels it (a server action's request could be, leaving a trashed live email sending). If it fails or can't be reached, the email goes back and the design's banner offers Try again. Undo isn't done with `restore_automatic_email`: it returns the email as a draft, not published, and the sends `trash_automatic_email` cancelled don't come back. The old `trashAutomaticEmail` server action is no longer used by the screen.
- **Duplicate**: `duplicateAutomaticEmail` (RPC `duplicate_automatic_email`).
- **Send once on a set date** (#103): the `on_date` trigger with `send_on`, mapped in `_real.ts`.
- **Images and attachments** (#111): Image and Attach are on. Images go to the public `email-images` bucket; attachments to the private `email-attachments` bucket, recorded in `automatic_email_attachments` (a table rather than a jsonb column, so the database can check each file in Storage and duplicates can share files). The daily run attaches them. The "Publish without an attachment?" check is on. See [the backend doc](../../backend/automatic-emails.md#images-and-attachments).
- **"N members will get this", the member list and the preview's "Preview as"** (published emails only): `loadEmailOutbox` → `getEmailOutbox()`. This reads RPC `outbox_upcoming(p_days := 1861)`, filtered to the email, 1,000 rows a page until a short page (PostgREST caps a response at 1,000 rows, so one read undercounted past that). The count covers every queued send, not just the first 30 days (bug fixed). It counts each person once. Join dates come from `memberships`, read in chunks of 200 ids. The same call fills the edited, approved and waiting counts for the Unpublish dialog.
- **States**: `loading.tsx` shows the list skeleton. Each query is loaded separately: a failed emails or tags query shows the design's "Couldn't load automatic emails" with Try again (`router.refresh()`). A failed fallbacks or footer query no longer blanks the page (bug fixed). The old `[id]` page that fetched twice is gone; the redirect remains.
- **Send by tier** (Who gets it: **Tier**, on any of these tiers; **Exclude tier**, on none of them; the list's tier pills and tier filter chips): built in `20261208000100_automatic_email_tiers.sql`, see [the backend doc](../../backend/automatic-emails.md#conditions). The page loads every tier (`listTierOptions`); the pickers offer the ones still offered, then archived ones an email already uses, then "Gifted membership". If an archived tier has the same name as an offered one, the email shows that name once and its next save stores the offered tier's id.
- **"Why this email?"** (the Outbox person panel) names what the person matched, never a tag they lack (`whyLines` in `src/features/automatic-emails/why.ts`). `loadOutbox` passes each rule's tiers and each person's tier and whether they pay for a gifted membership.
- The old built UI (`src/features/automatic-emails/components/`, `joinedQuery.ts`) is deleted, along with `restoreAutomaticEmail` and `getAutomaticEmail`, which the design doesn't use.

## Needs backend (hidden when not on demo data)

- **"N members will get this" for drafts.** The design previews a draft's audience live. Nothing projects who an unpublished email would reach, so drafts show no count. Needed: `automatic_email_preview(p_patch jsonb) returns table (person_id uuid, full_name text, email text, due_on date)`. It should give the people whose trigger already happened and whose send date (event + delay) is still ahead, using the draft's unsaved rule. UI ready in `EmailEditor.tsx` (`real.eligible`) and in the publish dialog's `EligibleAccordion` (`AutomaticEmails.tsx`).
- **"N members missed this email while it was unpublished"** (publish dialog, republishing). Needed: `automatic_email_missed(p_id uuid) returns integer`, counting the paused occurrences that will need approval. The line is in `confirmCopy` in `AutomaticEmails.tsx`.
- **Send test to my inbox** (preview dialog). Needed: a server action `sendAutomaticEmailTest(id, personId | null)` that renders the email for that person (or the sample person) and sends it to the signed-in admin. Button in `EmailDialogs.tsx`.
- **Tags failed, emails loaded** (the design's "Couldn't load your tags" chips state). Tag names exist only in `tags`, so the pills can't be named without that list. In production a tags failure shows the whole-list error with Try again.

## Wiring to check

- `outbox_upcoming` returns every email's sends. The page asks PostgREST to filter to one email (`.eq("automatic_email_id", …)`), but the function still computes them all. With thousands of people, a `p_email_id` argument would be cheaper.
- If the Outbox read fails, the Unpublish dialog loses its "edited / approved / waiting" lines, which looks the same as having none. There's no design state for "couldn't count".
- If the footer fails to load, the editor and preview show an empty footer instead of an error. If the fallbacks fail, the editor shows the default backup text.
- Trash waits 5 seconds before calling the server. The keepalive request survives a normal close, but if the browser is killed outright (crash, power off) within those 5 seconds, the call is lost and the email comes back on the next load.
- A brand-new email discarded while its first create is still in flight can leave an empty "Untitled" draft.
- `trash_automatic_email` cancels queued sends for good, which is why Undo works by holding the call back, not by `restore_automatic_email`.
- "View members with this tag" opens `/admin/people?tags=<name>`, the People page's tag filter.
- The database checks the subject's length (300) but not the body's size or shape: `save_automatic_email` and `edit_send` store any jsonb. Fix in [backend-needed.md](../backend-needed.md), section 5, bugs.

## Migrations this section needs

- Already relied on: `20261111000000_automatic_emails`, `20261112000000_automatic_emails_editor`, `20261119000000_outbox` (`outbox_upcoming` with `first_name` and `last_name`), `20261121000000_tag_colors` (`tags.color`; without it the tags query fails and the page shows its error), `20261121000100_automatic_email_description`, `20261121000200_send_to_unsubscribed`, `20261127000100_footer_refer_link` (the refer link and `email_deliveries.can_refer`), `20261128000300_automatic_email_date_trigger`.
- `20261121000300_split_automatic_email` is no longer needed: split by tag was removed (PM, 28 Nov) and nothing reads its columns or calls its functions. Applying it is harmless.
- The survey link chip needs the community survey migrations: [migrations.md](../migrations.md).

## Copy to confirm

- Tier rows: labels "Tier" and "Exclude tier" (also the add buttons), hints "Only members on any of these tiers receive this email." and "Members on any of these tiers won't receive this email.", pill menu "Move to Exclude tier" / "Move to Tier" / "Remove", picker "All tiers are added" / "No tiers match …". Sentence parts: "are on the Champion tier", "except anyone on the Friend tier".
- Demo seed: "Champion welcome" ("Thanks them for joining at the Champion tier.").
- "Every member gets this email" is the "Why this email?" reason when an email has no conditions.

- "Something went wrong. Try again." (toast) appears when a backup text fails to save. It's reused from the old built page; the design has no wording for these.
- "Your latest changes didn't save." (toast) appears when you leave an email whose last save then fails and the list goes back to the saved version. It's the first sentence of the design's editor notice.
- "shorten the delay to 365 days or less" (also 52 weeks, 24 months, 5 years) is a new publish blocker, shown in the Publish button's "To publish: …" tooltip like the others. It applies on demo data too.
- "pick a tag" is a publish blocker for a tag email with no tag. It's reused from the old built page's checks.
