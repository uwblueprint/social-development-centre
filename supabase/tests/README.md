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
| `join_page.test.sql` | `get_join_page`, `publish_join_page` |
| `link_survey_responses.test.sql` | Survey answers linked to the person who gave them |
| `cancel_membership.test.sql` | `end_membership`, `cancel_memberships`, `cancel_by_token`, the `cancels` notification |
| `join.test.sql` | `begin_join`, `complete_join`, `tier_plans` |
| `add_members.test.sql` | Which addresses `add_member` and `add_members` store |
| `tag_readd.test.sql` | A tag removed and added again queues its tag-added email once |
| `tag_two_admins.test.sql` | `create_new_tag`, and `rename_tag` on a deleted tag |
| `alert_digest_todo.test.sql` | The digest's To do: still-open To do returned however old, `contact` for payments stopped, `since`/`through`, permissions |
| `retried_sends.test.sql` | A send left `sending` by a failed try is checked again before the next run hands it out |
| `claim_sends.test.sql` | Two runs at once never get the same send; a claim lasts 15 minutes; `claim_sends` hands out what `email_deliveries` does (needs `dblink`, part of Postgres) |
| `email_run_errors.test.sql` | `fail_email_run` records a run that stopped, without marking it finished |
| `renew_membership.test.sql` | `renew_membership` and `complete_join` move `memberships.ends_at` to the next billing date, never back |
| `queue_for_current_members.test.sql` | Publishing a join email queues it for current members whose date is after today: who, due dates, republishing, joins during publishing, conditions, referrals, review (needs `dblink`) |
| `queue_for_current_members_volume.test.sql` | Publishing with 2,000 members and the daily run after it, with timings |
| `trash_twice.test.sql` | Trashing an automatic email that is already in trash is done; an unknown id is still an error |

Not in CI yet.
