# Database tests

`supabase/tests/run.sh` starts a throwaway local Postgres, replays every migration in `supabase/migrations/` on top of `supabase-stub.sql` (the roles, `auth.users`, `auth.uid()` and `auth.jwt()` that Supabase provides), and runs each `*.test.sql`. Nothing touches sdc-dev.

```sh
brew install postgresql@17   # once; puts initdb, pg_ctl and psql on PATH
supabase/tests/run.sh        # all tests
supabase/tests/run.sh supabase/tests/referrals.test.sql
```

A test file raises on the first failed check and prints each check that passes. Most use `t.eq(label, got, want)` or `t.ok(label, ok)` and end by printing `ALL ... TESTS PASSED`; `admin_notifications.test.sql` and `admin_alerts.test.sql` print a `pass:` row per check instead. Use `set role anon` / `reset role` to call functions as the public, the way the app's pages do.

| File | Covers |
|---|---|
| `referrals.test.sql` | `refer_friend`, `referral_page`, crediting a referral, name splitting |
| `admin_notifications.test.sql` | The bell: every writer, seen and done, paging, the Outbox refresh, permissions |
| `admin_alerts.test.sql` | Payment notifications and email alerts: recipients, digests, `record_admin_alert_sent` |
| `date_trigger.test.sql` | Automatic emails sent once on a set date |
| `automatic_email_tiers.test.sql` | Automatic emails by tier: `tiers`, `not_tiers`, no tier, archived tiers, "gifted", cancellation emails, what `validate_conditions` refuses |
| `join_page.test.sql` | `get_join_page`, `publish_join_page` |
| `link_survey_responses.test.sql` | Survey answers linked to the person who gave them |
| `survey_intro.test.sql` | The survey's welcome letter: `save_survey_draft`, `publish_survey_draft`, `discard_survey_draft`, `survey_open` |
| `cancel_membership.test.sql` | `end_membership`, `cancel_memberships`, `cancel_by_token`, the `cancels` notification |
| `join.test.sql` | `begin_join`, `complete_join`, `tier_plans` |
| `add_members.test.sql` | Which addresses `add_member` and `add_members` store |
| `tag_readd.test.sql` | A tag removed and added again queues its tag-added email once |
| `launch_defaults.test.sql` | `supabase/seed/launch_defaults.sql`: adds only what's missing, keeps a saved footer, and every row passes the product's save and publish checks |
| `tag_two_admins.test.sql` | `create_new_tag`, and `rename_tag` on a deleted tag |
| `alert_digest_todo.test.sql` | The digest's To do: still-open To do returned however old, `contact` for payments stopped, `since`/`through`, permissions |
| `retried_sends.test.sql` | A send left `sending` by a failed try is checked again before the next run hands it out |
| `claim_sends.test.sql` | Two runs at once never get the same send; a claim lasts 15 minutes; `claim_sends` hands out what `email_deliveries` does (needs `dblink`, part of Postgres) |
| `email_run_errors.test.sql` | `fail_email_run` records a run that stopped, without marking it finished |
| `renew_membership.test.sql` | `renew_membership` and `complete_join` move `memberships.ends_at` to the next billing date, never back |
| `trash_twice.test.sql` | Trashing an automatic email that is already in trash is done; an unknown id is still an error |
| `manual_payments.test.sql` | `record_manual_payment`, `update_payment`, `delete_payment`: who may call them, every refusal, the end date and tier worked out again after each change, notifications, deleted people |
| `pay_less.test.sql` | `pay_less_offer`, `request_tier_change`, `tier_change_return`, `apply_tier_change`: who is offered which tier, every refusal, repeated starts and the hourly limit, expiry, the return token, a cancel in between, tiers renamed or removed, a tier set by a manual payment, privileges |
| `payment_tier.test.sql` | `payments.tier_id`, its back-fill, and `assign_payment` filling it from the member's tier |
| `gifted_memberships.test.sql` | Gift plans, `begin_join` with a gift, `record_gift_sale` and `record_gift_money_back` (split to the cent, replays, mismatches), matching, notifications, privileges; the deployed webhook's and planFor's upserts against the new schema before `supabase/after-deploy/20261202002290_gift_keys.sql` |
| `payment_fee_fill.test.sql` | `payments_missing_fee`, `fill_payment_fee`, `mark_payment_fees_checked`: which sales are asked about, fees never overwritten, amounts and dates never touched, the gift split, privileges |

Not in CI yet.
