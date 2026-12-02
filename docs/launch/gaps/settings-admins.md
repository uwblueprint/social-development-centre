# Launch gaps: Settings and Admins

Screens: `src/app/admin/settings/`, `src/app/admin/admins/`. With `NEXT_PUBLIC_DEMO_DATA=1` both behave as the design (demo data). With it off they use the real backend below.

## Wired

**Settings** (`settings/page.tsx` loads, `SettingsPage.tsx` saves)
- Your name: one field. Loaded by `getAccount()` (`people.first_name`, `last_name`). Saved by `updateName` (RPC `update_own_name`), split on the first space (`splitName`).
- Your email: read-only, from `requireAdmin()`.
- Email footer: `getEmailFooter()` (`email_footer.doc`), saved by `saveEmailFooter` (RPC `set_email_footer`). Same editor as before.
- Refer link (Carolyn's #99, from #95): a third fixed link, right after Unsubscribe. It can be moved, not removed. Its words are on the link in the footer document (`attrs.label`; none means "Refer a friend"). Clicking its tag opens a popover (`ReferLinkEditor.tsx`, "Refer link text", up to 40 characters, no addresses or `<` `>`); **Save for all emails** saves just the words straight away (`saveEmailFooter` on the saved footer with the new words), and other unsaved footer edits stay a draft. The page's Save always sends the current words with the footer. A footer saved before this has no refer link: `withReferLink` (`features/email-footer/doc.ts`) adds it after Unsubscribe when it's read. Demo: the link reads "Invite a friend" and saving only updates the page. Needs `20261127000100_footer_refer_link.sql` ([migrations.md](../migrations.md)); until it's applied, the old `set_email_footer` refuses any footer with a refer link, so the footer can't be saved ("We couldn’t save the footer. Try again.").
- Email alerts (#102): who gets each alert (`getAlertSettings`, `saveAlerts` → `set_admin_alerts`); the daily run emails each admin one digest. 12 of the 13 alerts show on real data, Membership cancelled included (#104).
- Theme: local, unchanged.
- Developer mode: this browser only (`localStorage`), off by default. It shows the comment tool, the State lab, the notifications lab and DialKit, and goes with them before launch ([checklist.md](../checklist.md)).
- Delete account: `deleteAccount` (RPC `remove_admin` on yourself). It signs you out and goes to /goodbye. A failure shows a toast. `onlyAdmin` comes from `getAccount()` and keeps the disabled button with its reason.
- Save saves each changed part on its own. A part that fails stays in the draft with an error toast; nothing shows as saved that wasn't.
- If the page can't load (account or footer), the admin error screen shows with Try again. The footer is not loaded with a fallback: saving from a default would overwrite the real footer.

**Admins** (`admins/page.tsx`, `AdminsPage.tsx`)
- List: `listAdmins()` (`admins` joined to `people`). Active = `people.first_signed_in_at` set.
- Invite: `addAdmin` (RPC `add_admin`, then sends the invite). "Already an admin" shows on the email field. If the email didn't send, the admin is still added and the toast says so: "{name} was added, but the invite didn't send. Use Resend invite to try again."
- Resend invite (someone who hasn't signed in yet): `resendSignInLink`, which says "Didn't send. Try again." when it fails.
- Remove / Leave: `removeAdmin` (RPC `remove_admin`), optimistic with rollback and toast. Leaving signs you out.
- When you are the only admin, Leave stays visible and disabled with "You're the only admin. Add another admin before you leave."

## Needs backend (hidden when demo data is off)

All in `settings/SettingsPage.tsx` behind `DEMO_DATA`.
- **One email alert: Tier changed.** It shows on demo data only, because nothing writes `pausesOrTierChanges` notifications yet. The backend already stores and sends it; add it to `ALERTS` in `src/features/notifications/alerts.ts` once a writer exists ([backend-needed.md](../backend-needed.md), section 18).
- **Reply-to address.** Needs a one-row settings table with a `reply_to text` column, `get`/`set` RPC with email validation, and the email sender reading it as Reply-To.
- **Community photo**: moved to the Join page (28 Nov); see [join-page.md](./join-page.md), "Community photo".
- **Support email row.** The address is a placeholder (`bsf-support@example.com`). Needs the real address (config or setting).

## Wiring to check

- **Notifications bell** links to `/admin/settings#alerts`, on real data too now that the alerts are there.
- The command palette (`src/features/search/settings.ts`, `NO_BACKEND`) hides Reply-to, Support and the demo-only Tier changed alert in production, as Settings does.
- Name splitting: "Mary Ann Cruz" saves as first "Mary", last "Ann Cruz". A one-word name is allowed (first name = the whole name, last name empty; `update_own_name` accepts it). The name is only checked when it changed, so an admin whose saved name is empty can still save the footer. A server field error (e.g. over 100 characters) shows on the name field.
- `removeAdmin` / `deleteAccount` redirect via `redirect()` inside the server action; verify in a browser that Leave and Delete land on /goodbye.
- Removed the old built UI: `features/account/AccountSettings.tsx`, `features/admins/AdminsPage.tsx`, `features/email-footer/FooterSettings.tsx`. Backend files untouched.

## Migrations this section needs

`20261127000100_footer_refer_link.sql` for the refer link, `20261128000200_admin_alerts.sql` for the alerts. Otherwise existing: `update_own_name`, `set_email_footer`, `add_admin`, `remove_admin`.

## Copy to confirm

- Failure toasts (reused from the old backend actions): "We couldn’t save your name. Try again.", "We couldn’t save the footer. Try again.", "We couldn’t remove this admin. Try again.", "We couldn’t delete your account. Try again.", "We couldn’t add this admin. Try again."
- Leave disabled reason reuses Settings' wording.
- Refer link popover (#99): label "Refer link text" (no hint), buttons Cancel and "Save for all emails", then the toast "Every member email now says “<words>” in the footer." Errors: "Enter the link text. The link stays in every email, so it needs words.", "Use 40 characters or fewer.", "Use words, not a web or email address.", "Remove the < or > or any hidden characters." A failed save: "We couldn’t save the footer. Try again."
