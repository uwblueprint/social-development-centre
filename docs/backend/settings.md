# Settings: backend

`/admin/settings` (the product) and `/design/settings` (the full design on demo data). Decisions: [../decisions/account.md](../decisions/account.md).

## Connected today
Four things on the page work against the database. Everything else in the design has no backend yet.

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
- `20261127000100_footer_refer_link.sql` (main's, from #99) recreates `email_deliveries()` to add `can_refer`. Written before the survey, it drops the `community_survey_link` field and `survey_invites` join from `20261126000000_community_survey.sql`; `20261128000500_email_deliveries_survey_link.sql` recreates it with both, so survey emails still get their link. Apply it after both.
- The previews show the same saved footer: the automatic email editor, its preview dialog and the Outbox's email view (`FooterContent`).

### Email alerts
- One per kind of admin notification (the bell), each a list of admins; an empty list is off. The page shows admins by email and stores their person ids. Read: `getAlertSettings()` (`src/features/notifications/alertQueries.ts`); saved with the page's **Save for all admins**, only the alerts that changed (`saveAlerts` → `set_admin_alerts`). Each admin on any alert gets one email a day, after the 10:30 daily run, listing what's new for theirs. Everything else: [Notifications, "Email alerts"](./notifications.md#email-alerts).

## Design only, no backend yet
These are on `/design/settings` and need storage and server actions before they can ship:
- **Reply-to address.**
- **Two email alerts stay on demo data:** Membership cancelled and Tier changed. The backend stores them (`set_admin_alerts` accepts every notification type), but nothing writes `cancels` or `pausesOrTierChanges` notifications yet, so on real data the page shows only the 11 alerts that can send (`ALERTS` in `src/features/notifications/alerts.ts`). Show them once a writer exists.
- **Your email** (the address you sign in with) is shown read-only: the signed-in admin's `people.email` (or the auth email). Admins can't change it; another admin removes and re-adds them.
- The email footer is plain text (a sign-off, a name and SDC's mailing address). The emails engine appends the unsubscribe, cancel and refer links itself.
- **One footer for all of SDC, not one per admin** (owner, 21 Nov 2026). Store it once, like the reply-to: not on `people` or `admins`, and never looked up by the signed-in or sending admin. Any admin can change it; the write function checks the caller is an admin, not whose footer it is.
- **Sends read the current footer when they go out.** Every email sent after a change ends with the new footer, including emails already scheduled or waiting in the Outbox. Don't copy the footer into a delivery when it's scheduled; `render.ts` reads it at send time, as it does today with the placeholder in `src/features/automatic-emails/footer.ts`.
- Save button label: **Save** when only your name or the email footer changed, **Save for all admins** when a reply-to or an alert changed.

## Community photo
Moved to the Join page (28 Nov): [launch-gaps/join-page.md](./launch-gaps/join-page.md), "Community photo".
