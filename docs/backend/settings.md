# Settings: backend

`/admin/settings` (the product; Community Photos is on demo data there) and `/design/settings` (the full design on demo data). Decisions: [../decisions/account.md](../decisions/account.md).

## Connected today
Three things on the page work against the database. Everything else in the design has no backend yet.

### Your name
- Table `people`: `first_name`, `last_name` (`full_name` is generated from them).
- Read: `getAccount()` (`src/features/account/queries.ts`) reads the signed-in admin's names.
- Write: server action `updateName` (`src/features/account/actions.ts`) → database function `update_own_name(p_first_name, p_last_name)` (`supabase/migrations/20261110000000_update_own_name.sql`).
  - First name is required; last name is optional (one-word names are stored with `last_name` null, and an empty one is saved as null). Both are trimmed and at most 100 characters. The action checks first and returns `fieldErrors.firstName` / `fieldErrors.lastName`; the function raises `22023` for the same cases and `42501` when there is no signed-in person, so a bad call can't blank a name.
  - It only ever changes the caller's own row.
  - The design asks for the name in one field and splits it before saving (`splitName` in `src/app/design/(admin)/settings/data.ts`): the first word is the first name, the rest is the last name. One word only shows "Enter your first and last name." so the action never gets an empty last name.
  - Revalidates `/admin` so the sidebar and Admins list show the new name.

### Delete account
- Deleting your account is leaving the admin portal: `deleteAccount` → `removeAdmin(you)` → `remove_admin`. Your `admins` row goes; your `people` row and any membership stay. Another admin can invite you back from `/admin/admins` (`add_admin`).
- `remove_admin` returns `last_admin` when you are the only admin, and the action turns that into "You’re the only admin. Add another admin before you leave." The page also disables the button while you are the only admin (`getAccount().onlyAdmin`), so the refusal is a backstop for two admins leaving at once.
- On success the action signs you out of this browser and redirects to `/goodbye` (public: `signInPathFor` lets it through). It never returns on success.
- Any other failure returns "We couldn’t remove this admin. Try again.", shown inside the dialog.

### Email footer
- **One footer for all of SDC, not one per admin** (owner, 21 Nov 2026). Stored once in `email_footer` (a single row; `supabase/migrations/20261124000000_email_footer.sql`), never looked up by the signed-in or sending admin. Any admin can change it.
- It's a small rich-text document (TipTap JSON, `src/features/email-footer/doc.ts`): plain lines with bold, italic and underline, plus three fixed links, Unsubscribe, Refer a friend and Cancel membership, which can be moved but not removed or doubled. No row yet means the default footer (`defaultFooterDoc`). A footer saved before the refer link existed gets it right after Unsubscribe when it's read (`withReferLink`), so no stored data was rewritten.
- Read: `getEmailFooter()` (`src/features/email-footer/queries.ts`). Write: server action `saveEmailFooter` → `set_email_footer(p_doc)`, which checks the caller is an admin and that the document has exactly one of each fixed link (`22023` otherwise), so a bad call can't drop the unsubscribe or refer link.
- **The refer link's words** are the admins' to choose (#95, as Carolyn's #99): in Settings, click its tag in the footer editor to change them (**Save for all emails** saves just the words, straight away; other unsaved footer edits stay a draft for the page's Save). They're stored on the link (`attrs.label`; none means "Refer a friend"). Rules, checked by `referTextError` and again by `set_email_footer` (`supabase/migrations/20261127000100_footer_refer_link.sql`): 1–40 characters, line breaks and runs of spaces become one space, no control or invisible characters, no `<` or `>`, and nothing that looks like an address (`@`, `://`, `www.`), because spam filters flag link text that doesn't match where it goes. Demo data shows "Invite a friend".
- **Sends read the current footer when they go out.** Every email sent after a change ends with the new footer, including emails already scheduled or waiting in the Outbox: the daily run reads `email_footer` and `render.ts` renders it, with the unsubscribe link and the member's refer link (`/refer/<people.unsubscribe_token>`) filled in. The refer link goes only to current members (`email_deliveries.can_refer`), so nobody lands on "This link doesn't work". Cancel membership has no page yet, so it's left out of sent emails (`SENT_LINKS`).
- `20261127000100_footer_refer_link.sql` recreates `email_deliveries()` to add `can_refer`. Its copy here also keeps the `community_survey_link` field and the `survey_invites` join from `20261126000000_community_survey.sql` (#99 was written against main, which doesn't have them yet), so survey emails still get their link. Apply it after the community survey migration.
- The previews show the same saved footer: the automatic email editor, its preview dialog and the Outbox's email view (`FooterContent`).

## Design only, no backend yet
These are on `/design/settings` and need storage and server actions before they can ship:
- **Reply-to address** and the 13 **email alerts** (each is a list of admin emails; an empty list means off). Alerts need a sender per event:
  - Outbox: email waiting for review (48 hours prior), email past due, emails couldn't send (after 3 tries). Sent by the emails engine. The full list and when each is created: [Notifications](./notifications.md).
  - Payments: card declined (PayPal tries again), payments stopped (after 2 declines), payment not matched to a person, refund or chargeback, payment received. Sent from the payment events.
  - Members: someone joins, membership cancelled, membership paused or changed (pause or new tier), unsubscribes from emails, referral joins. Sent from `member_events`.
- Alert emails always go out once a day, with the daily run at 10:30 a.m. (one email listing the alerts since the last one; see notifications.md). It is not a setting.
- **Your email** (the address you sign in with) is shown read-only: the signed-in admin's `people.email` (or the auth email). Admins can't change it; another admin removes and re-adds them.
- The email footer is plain text (a sign-off, a name and SDC's mailing address). The emails engine appends the unsubscribe, cancel and refer links itself.
- **One footer for all of SDC, not one per admin** (owner, 21 Nov 2026). Store it once, like the reply-to: not on `people` or `admins`, and never looked up by the signed-in or sending admin. Any admin can change it; the write function checks the caller is an admin, not whose footer it is.
- **Sends read the current footer when they go out.** Every email sent after a change ends with the new footer, including emails already scheduled or waiting in the Outbox. Don't copy the footer into a delivery when it's scheduled; `render.ts` reads it at send time, as it does today with the placeholder in `src/features/automatic-emails/footer.ts`.
- Save button label: **Save** when only your name or the email footer changed, **Save for all admins** when a reply-to or an alert changed.

## Community Photos (demo data on `/admin/settings`)
The photo at the top of the referral page (the banner in `/design/referrals`, today a static `referral-photo.jpg`), and its alt text. One photo for the whole organization: any admin can replace it, and it changes for everyone. The frontend is `src/features/account/CommunityPhotos.tsx`; `src/features/account/communityPhoto.ts` is the demo seam to replace.

### Storing it
- A Supabase Storage bucket, e.g. `community-photos`. Admins write; anyone reads, since the referral page is public.
- A one-row settings record for the current photo: `path` (the object in the bucket), `file_name`, `alt` (text, at most 250 characters, may be empty), `updated_by` (people id), `updated_at`.
- Accept JPEG, PNG and WebP up to 5 MB. Check both on the server too: the browser check is only for quick feedback.

### Uploading and replacing
- Two steps, matching the page: picking a file uploads it straight away so it can be previewed, and only **Save for all admins** makes it the live photo.
  - Upload: `uploadCommunityPhoto(file)` puts the file in the bucket under a new name (never overwriting the live one) and returns a URL to preview. Errors: wrong type, too large, or anything else. The page shows "Choose a JPG, PNG or WebP image.", "Choose an image under 5 MB." or "The photo didn’t upload. Try again."
  - Save: server action `saveCommunityPhoto({ path, alt })` returning `ActionState`. It points the settings record at the new file and the alt text in one write, then deletes the old file. Alt text alone can change without a new file.
  - Remove: **Remove photo** on the photo, then Save, calls `saveCommunityPhoto(null)`: it clears the record and deletes the file. The banner then shows whatever the no-photo fallback is (open question below).
- Admins only, enforced on the server (the same check as the rest of `/admin`).
- Uploads that were never saved (the admin left the page) get cleaned up, e.g. a daily job removing files no record points to that are over a day old.
- Revalidates the referral page so the new photo shows straight away.

### Serving it
- `getCommunityPhoto()` returns `{ url, alt }` or `null`. The referral page banner and Settings both read it.
- The referral page uses the stored alt text on the banner image.
- Open: what the banner shows before anyone uploads a photo. Keeping today's static photo as the fallback is the simplest answer.
- Serve it through `next/image` (add the Supabase Storage host to `images.remotePatterns`) so the banner gets resized copies, not the 5 MB original.
