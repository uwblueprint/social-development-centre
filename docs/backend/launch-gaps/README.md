**Start with [../BACKEND-NEEDED.md](../BACKEND-NEEDED.md): the complete, checked list of everything the backend still needs, page by page. It wins wherever this folder disagrees.**

# Admin portal: what the backend still needs

This is the backend handoff for the admin portal at `/admin`. Every screen is the PM's latest design. Each one reads and writes Supabase wherever a backend exists. Anything without a backend is hidden in production and never faked. Each section's file says exactly what's connected, what's hidden and what to build:

| Section | File | Route |
|---|---|---|
| People | [people.md](./people.md) | `/admin/people` |
| Tags | [tags.md](./tags.md) | `/admin/tags` |
| Outbox | [outbox.md](./outbox.md) | `/admin/outbox` |
| Payments | [payments.md](./payments.md) | `/admin/payments` |
| How payments and tiers connect to everything else | [payments-connections.md](./payments-connections.md) | Payments, People, Automatic emails, Join, Cancel |
| PayPal: gifted memberships, tier plans, payments not linked to a person (checklist) | [gifted-memberships.md](./gifted-memberships.md) | public `/join`, `/admin/join-page`, `/admin/payments`, `/admin/people`, `/admin/automatic-emails`, `/admin/outbox`, the PayPal webhook |
| Automatic emails | [automatic-emails.md](./automatic-emails.md) | `/admin/automatic-emails` |
| Signup links | [signup-links.md](./signup-links.md) | `/admin/signup-links` |
| Join page and tiers (built; apply migration 11) | [join-page.md](./join-page.md) | `/admin/join-page`, public `/join` |
| Admins and Settings | [settings-admins.md](./settings-admins.md) | `/admin/admins`, `/admin/settings` |
| Notifications (the bell) | [notifications.md](./notifications.md) | every admin page |
| Community survey | [../community-survey.md](../community-survey.md) | `/admin/community-survey`, public `/survey/<token>` |
| Unsubscribe page (live; reason question and Cancel membership hidden) | [../unsubscribe.md](../unsubscribe.md) | public `/unsubscribe/<token>` |

Product decisions from the 27 Nov client meeting (annual membership, no pause, cancels take effect immediately, and more) are in [../../product/client-meeting-2026-11-27-implications.md](../../product/client-meeting-2026-11-27-implications.md). Some of them change the backend too.

## Fix before launch, most urgent first

1. **Apply the migrations** below to the production database, in order. Without them, these pages show their error state with Try again:
   - Automatic emails
   - the bell
   - tag colours
2. **Two migrations shared one version number (fixed in #100).** Payments was renamed to `20261124000100_payments.sql`. On production, where it already ran as `20261124000000`, record the new version as applied instead of running it again (see #100).
3. **Delete doesn't delete.** People's Delete calls `remove_member`, which only removes the membership. The dialog promises that notes, tags and activity are deleted, and payments are kept as "from a deleted person". Build `delete_people`: the spec is in [people.md](./people.md), and Payments already shows "Deleted person".
4. **PayPal keeps billing a deleted person** whose subscription is `pending`. Cancel at PayPal for `pending` too, and treat "already cancelled" as success. See [payments.md](./payments.md), "Backend fixes".
5. **The PayPal fee is never back-filled**, so Raised shows a dash for that range permanently. See [payments.md](./payments.md).
6. **Email alerts: two stay on demo data.** Built in #102 (storage, Settings on real data, the daily digest). Membership cancelled and Tier changed show on demo data only, because nothing writes those notifications yet. See [notifications.md](./notifications.md).
7. **Two notification types have nothing that creates them:** cancels, and pauses or tier changes. The five payment types are written by database triggers since #102. The bell shows the two as soon as `notifyAdmins` is called. See [notifications.md](./notifications.md).
8. **Scale.** People loads every payment row to compute lifetime contribution. That's fine for hundreds of people and slow for tens of thousands. A per-person sum view or RPC fixes it. See [people.md](./people.md).

Every other item in the section files is a missing feature. Those parts are hidden in production until their backend lands.

## Migrations to apply (production)

These are in `supabase/migrations`, in this order. They add tables, columns and functions only.

1. `20261121000000_tag_colors.sql`: `tags.color`, `set_tag_color`
2. `20261121000100_automatic_email_description.sql`
3. `20261121000200_send_to_unsubscribed.sql`
4. `20261121000300_split_automatic_email.sql`: not needed any more. Split by a tag was removed from the product (PM decision, 28 Nov); skip it and drop the file (cleaner), or apply it (harmless, nothing reads it).
5. (Was `20261123000000_admin_notifications.sql`. Dropped: the same file is main's `20261128000000_admin_notifications.sql`, number 11.)
6. `20261123000100_referral_names.sql`
7. `20261124000000_email_footer.sql`
8. `20261124000100_payments.sql` (renamed in #100, see item 2 above)
9. `20261126000000_community_survey.sql`: the Community survey and the personal survey links
10. `20261127000100_footer_refer_link.sql` (Carolyn's #99): the refer link in every email footer. A new `set_email_footer` (exactly one refer link, and rules for its words in `attrs.label`) and `email_deliveries` again with `can_refer`. Main's file, unchanged. Written before the survey, it drops the `community_survey_link` field and `survey_invites` join that number 9 added; `20261128000500_email_deliveries_survey_link.sql` puts them back, so apply that one after it.
11. `20261128000000_admin_notifications.sql` (main's, #102): the bell
12. `20261128000100_payment_notifications.sql` (main's, #102): the payment notifications
13. `20261128000200_admin_alerts.sql` (main's, #102): email alerts and the daily digest
14. `20261128000300_automatic_email_date_trigger.sql` (main's, #103): automatic emails that send once on a set date
15. `20261128000400_join_page.sql`: the Join page and its tiers (`join_page`, `get_join_page`, `publish_join_page`). Until it's applied, `/admin/join-page` shows its load error and the join pages show today's copy.
16. `20261128000500_email_deliveries_survey_link.sql`: `email_deliveries` with both `can_refer` and the survey link. Apply it after 9 and 10.

[../database-changes-to-apply.md](../database-changes-to-apply.md) has the older list and how to apply them. Afterwards run `notify pgrst, 'reload schema';`.

The dev database (sdc-dev) is missing numbers 1, 4 and 5, so Automatic emails and the bell show their error states there.

## How the frontend decides between real and demo data

`src/lib/demoData.ts`:

- **Production with Supabase keys:** always real data, always sign-in. No State lab, no demo data, even if `NEXT_PUBLIC_DEMO_DATA` is set by mistake.
- **`NEXT_PUBLIC_DEMO_DATA=1` in `pnpm dev`:** demo data plus the State lab, for reviewing screens.
- **No Supabase keys** (`pnpm dev` without `.env.local`, tests, or the keyless demo deployment): demo data and no sign-in. There's nothing to protect.

Connecting a hidden feature means two things:
1. Load its data in the page's server loader.
2. Remove the `DEMO_DATA &&` guard around it.

Each section file names the guard and the file.
