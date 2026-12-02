# Database changes to apply

Every file in `supabase/migrations/` must be applied, in filename order. Until a page's migration is applied, that page shows its error state with Try again, even though the code is fine.

## Where each database stands

- **sdc-dev** (ref `uvbsokroiymzfptmltui`, the team's dev database), checked through its API on 1 Dec: every migration except the community survey's three: `20261126000000_community_survey`, `20261128000500_email_deliveries_survey_link` and `20261129000100_link_survey_responses`.
- **Production:** unknown. Check with `supabase migration list` before pushing anything.

## The launch migrations, in order

Everything before `20261120000000_referrals.sql` is older and was already on main before the launch work.

| Migration | From | What it adds | What fails without it | sdc-dev |
|---|---|---|---|---|
| `20261120000000_referrals.sql` | #65 | Referrals on the person token, `refer_friend`, a new `submit_intake` | The refer page | Yes |
| `20261121000000_tag_colors.sql` | #71 | `tags.color`, `set_tag_color` | Tag colours on People, Tags and Automatic emails | Yes |
| `20261121000100_automatic_email_description.sql` | #72 | `automatic_emails.description` | Automatic emails | Yes |
| `20261121000200_send_to_unsubscribed.sql` | #73 | The per-email "also send to unsubscribed" flag | Automatic emails | Yes |
| `20261121000300_split_automatic_email.sql` | #74 | `split_automatic_email` | Nothing: split by a tag was removed from the product (PM, 28 Nov). Applying it is harmless | Yes |
| `20261123000100_referral_names.sql` | #90 | `split_referred_name`; the friend is thanked by first name | The referral page | Yes |
| `20261124000000_email_footer.sql` | #76 | `email_footer`, `set_email_footer` | Settings and every send that adds the footer | Yes |
| `20261124000100_payments.sql` | #91 | `subscriptions`, `payments`, `paypal_events`, `end_paid_membership`, `assign_payment` | Payments, People's payments | Yes |
| `20261126000000_community_survey.sql` | Community survey | The survey tables and functions, version 1 from the intake form, every intake submission copied in as a response, a trigger on `intake_submissions`, `email_deliveries` with the survey link | Community survey, `/survey/<token>`, and the daily run's `create_survey_invites` call (logged; the run goes on) | **No** |
| `20261127000000_payments_cancel_at_period_end.sql` | #91 | The `cancelling` status and `cancel_at`. Nothing creates a `cancelling` subscription since #104; the code that reads it stays for old rows | – | Yes |
| `20261127000100_footer_refer_link.sql` | #99 | A `set_email_footer` that needs exactly one refer link, and `email_deliveries` with `can_refer`. It drops the survey link that `20261126000000` added; `20261128000500` puts it back | Saving the footer, and the refer link in sent emails | Yes |
| `20261128000000_admin_notifications.sql` | #102 | `admin_notifications`, the triggers that write them, the bell's functions | The bell | Yes |
| `20261128000100_payment_notifications.sql` | #102 | The five payment notifications, from triggers on `payments` and `subscriptions` | Payment notifications | Yes |
| `20261128000200_admin_alerts.sql` | #102 | Email alerts (`admin_alert_settings`, `set_admin_alerts`) and the daily digest | Email alerts in Settings, the digest | Yes |
| `20261128000300_automatic_email_date_trigger.sql` | #103 | `automatic_emails.send_on`, the `on_date` trigger | Automatic emails that send once on a set date | Yes |
| `20261128000400_join_page.sql` | Join page | `join_page`, `get_join_page`, `publish_join_page` | `/admin/join-page` (the join pages fall back to today's copy) | Yes |
| `20261128000500_email_deliveries_survey_link.sql` | Community survey | `email_deliveries` with both `can_refer` and the survey link. Needs `20261126000000` and `20261127000100` | Every email with the survey link is held | **No** |
| `20261129000000_cancel_membership.sql` | #104 | `membership_cancellations`, `end_membership`, `cancel_memberships`, `cancel_by_token`; `end_paid_membership` ignores a subscription that's already cancelled; the `cancels` notification | People (its list reads `membership_cancellations`), `/cancel/<token>`, cancelling from People | Yes |
| `20261129000100_link_survey_responses.sql` | #104 | A trigger that links survey responses to a person added later with the same email. Needs `20261126000000` | Survey answers from people added after they filled in the intake form stay unlinked | **No** |
| `20261130000000_join.sql` | #106 | `tier_plans`, `subscriptions.tier_id`, `join_requests`, `begin_join`, `complete_join`; signup link joins counted on the server (`record_signup_link_join` revoked) | Paying on `/join` | Yes |

## Version numbers

- Every version number is unique now. #100 renamed payments from `20261124000000` to `20261124000100`. #104 removed `20261008000000_page_visits.sql` and `20261027000000_rename_page_visit_link_token.sql` (`20261027000000_intake_page_visits.sql` replaces that table), so a fresh database replays from scratch.
- Production may have payments recorded under its old version, `20261124000000` (#100 says it had on 28 Nov). If `migration list` shows that, record the new version as applied instead of running it again: `supabase migration repair --status applied 20261124000100`.
- `payment_update_links` was renamed from `20261202000400` to `20261202000450`, because `refer_invite_after_link` has `20261202000400` too. A database that already has `subscriptions.update_token` but no `20261202000450` in its history needs it recorded, not run again: `supabase migration repair --status applied 20261202000450`. Check with `supabase migration list` that `20261202000400_refer_invite_after_link` really ran too (`referrals.invite_asked_at` exists); a database that recorded `20261202000400` for the payments file alone will skip it.

## Applying them

- **With the CLI:** `supabase db push --dry-run` lists what the database hasn't recorded; `supabase db push --include-all` applies it in filename order. On sdc-dev that's the three survey files, which is safe in that order: the survey migration replaces `email_deliveries`, and `20261128000500` straight after it puts `can_refer` back.
- **Without the CLI:** paste each file into the SQL editor in order, inside `begin;` and `commit;`.
- **Either way,** run `notify pgrst, 'reload schema';` afterwards so the API sees the new tables, and regenerate `src/lib/supabase/database.types.ts`.
- **Tests:** `supabase/tests/run.sh` replays every migration on a fresh database and runs the SQL tests in `supabase/tests/`.

## Be careful with

- `20261120000000_referrals.sql` drops and recreates `submit_intake`, the function the live intake form calls. Check the intake form straight after it.
- `20261126000000_community_survey.sql` copies every intake submission in and adds a trigger to `intake_submissions`, written so a failure never blocks a submission.
- The notification triggers are written so a failure never blocks a join or a cancel.
