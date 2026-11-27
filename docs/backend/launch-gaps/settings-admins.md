# Launch gaps: Settings and Admins

Screens: `src/app/admin/settings/`, `src/app/admin/admins/`. With `NEXT_PUBLIC_DEMO_DATA=1` both behave as the design (demo data). With it off they use the real backend below.

## Wired

**Settings** (`settings/page.tsx` loads, `SettingsPage.tsx` saves)
- Your name: one field. Loaded by `getAccount()` (`people.first_name`, `last_name`). Saved by `updateName` (RPC `update_own_name`), split on the first space (`splitName`).
- Your email: read-only, from `requireAdmin()`.
- Email footer: `getEmailFooter()` (`email_footer.doc`), saved by `saveEmailFooter` (RPC `set_email_footer`). Same editor as before.
- Refer link (PR #95, ported onto this footer): a third fixed link next to Unsubscribe and Cancel membership. It can be moved, not removed; clicking it opens a popover to change its words ("Refer link text", up to 40 characters, no addresses or `<` `>`), and Save saves them with the footer. Its words live in `email_settings.refer_link_text`, not in the footer document: `getEmailFooter()` reads them (a failed read shows "Refer a friend" instead of failing the page) and puts them on the footer's refer node; `saveEmailFooter` reads the saved words again, then calls `set_refer_link_text` only when the words changed, then `set_email_footer` without them. A footer saved before this has no refer node: `withReferLink` (`features/email-footer/doc.ts`) adds it after the last fixed link. Demo: the link reads "Invite a friend". Needs `20261127000000_refer_link_text.sql` (see the migrations list in [README.md](./README.md)). What fails when:
  - The words can be read and are unchanged: `set_refer_link_text` isn't called; only the footer is saved.
  - The words can be read and changed: `set_refer_link_text` runs first. If it fails, nothing is saved and the toast says "We couldn’t save the footer. Try again." (or, if the database refuses the words, "The refer link’s text can’t be used in emails. Try other words.").
  - The words can't be read (migration not applied, a blip) and are still "Refer a friend", the default the editor showed: `set_refer_link_text` isn't called; the footer saves as usual.
  - The words can't be read and the admin changed them: `set_refer_link_text` is still called. Without the migration it fails, so nothing is saved and the toast says "We couldn’t save the footer. Try again."
  - `set_email_footer` fails: "We couldn’t save the footer. Try again." If the words were saved just before, they stay saved.
- Theme: local, unchanged.
- Delete account: `deleteAccount` (RPC `remove_admin` on yourself). It signs you out and goes to /goodbye. A failure shows a toast. `onlyAdmin` comes from `getAccount()` and keeps the disabled button with its reason.
- Save saves each changed part on its own. A part that fails stays in the draft with an error toast; nothing shows as saved that wasn't.
- If the page can't load (account or footer), the admin error screen shows with Try again. The footer is not loaded with a fallback: saving from a default would overwrite the real footer.

**Admins** (`admins/page.tsx`, `AdminsPage.tsx`)
- List: `listAdmins()` (`admins` joined to `people`). Active = `people.first_signed_in_at` set.
- Invite: `addAdmin` (RPC `add_admin`, then sends the sign-in link). "Already an admin" shows on the email field.
- Remove / Leave: `removeAdmin` (RPC `remove_admin`), optimistic with rollback and toast. Leaving signs you out.
- When you are the only admin, Leave stays visible and disabled with "You're the only admin. Add another admin before you leave."

## Needs backend (hidden when demo data is off)

All in `settings/SettingsPage.tsx` behind `DEMO_DATA`.
- **Email alerts** (13 rows in 3 sections, `settings/data.ts` `ALERTS`). Needs `alert_recipients(type notification_type, person_id uuid)` plus read/write RPCs, e.g. `get_alert_recipients() -> {type, person_id}[]` and `set_alert_recipients(p_type, p_person_ids uuid[])` (admin only; people must be admins), and the daily digest send (`docs/backend/notifications.md`, "Email alerts").
- **Reply-to address.** Needs a settings row (e.g. `email_settings.reply_to text`), `get`/`set` RPC with email validation, and the email sender reading it as Reply-To.
- **Community Photos** (`src/features/account/CommunityPhotos.tsx`, demo `communityPhoto.ts`). Needs a storage bucket, an upload, and `community_photo(url, alt)` get/set; see `docs/backend/settings.md`.
- **Support email row.** The address is a placeholder (`bsf-support@example.com`). Needs the real address (config or setting).

## Wiring to check

- **Notifications bell** links to `/admin/settings#alerts` (`_components/AdminShell.tsx:35`). With alerts hidden that anchor doesn't exist, so the page opens at the top. Until alerts ship, make the bell's settings link `/admin/settings` (or hide it). Not edited (outside my lane).
- The command palette (`@/features/search/targets`) may still list Reply-to, alerts and Support as settings; they won't be on the page in production.
- Name splitting: "Mary Ann Cruz" saves as first "Mary", last "Ann Cruz". A one-word name is allowed (first name = the whole name, last name empty; `update_own_name` accepts it). The name is only checked when it changed, so an admin whose saved name is empty can still save the footer. A server field error (e.g. over 100 characters) shows on the name field.
- The design has no "Resend invite". If an invite email fails the admin is added but must be removed and re-added (the decided rule). `addAdmin` still reports the failure in its toast text.
- `removeAdmin` / `deleteAccount` redirect via `redirect()` inside the server action; verify in a browser that Leave and Delete land on /goodbye.
- Removed the old built UI: `features/account/AccountSettings.tsx`, `features/admins/AdminsPage.tsx`, `features/email-footer/FooterSettings.tsx`. Backend files untouched.

## Migrations this section needs

`20261127000000_refer_link_text.sql` for the refer link's words. Otherwise existing: `update_own_name`, `set_email_footer`, `add_admin`, `remove_admin`.

## Copy to confirm

- Failure toasts (reused from the old backend actions): "We couldn’t save your name. Try again.", "We couldn’t save the footer. Try again.", "We couldn’t remove this admin. Try again.", "We couldn’t delete your account. Try again.", "We couldn’t add this admin. Try again."
- Leave disabled reason reuses Settings' wording.
- Refer link popover: label "Refer link text", hint "You can change the words, not remove the link.", buttons Cancel and "Change words". Errors from PR #95: "Enter the link text. The link stays in every email, so it needs words.", "Use 40 characters or fewer.", "Use words, not a web or email address.", "Remove the < or > or any hidden characters." The footer's own error prefixes it with "Refer link: ". A database refusal: "The refer link’s text can’t be used in emails. Try other words."
