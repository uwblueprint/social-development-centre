# Database changes to apply

The open PRs add eleven migrations that aren't in the database yet. Until they're applied, the pages that use them fail to load, even though the code is fine. Someone with access to the Supabase project needs to apply them, in the order below, when the matching PR merges (or before, on staging, to try the stack locally).

| Order | Migration | From | What it adds | What fails without it |
|---|---|---|---|---|
| 1 | `20261112000000_referrals.sql` | #65 (Jesse) | Referrals on the person token, `refer_friend`, and a new `submit_intake` | The refer-a-friend page |
| 2 | `20261121000000_tag_colors.sql` | #71 | `tags.color` and `set_tag_color` | Tag colours on People and Automatic emails |
| 3 | `20261121000100_automatic_email_description.sql` | #72 | `automatic_emails.description` | Automatic emails (`column automatic_emails.description does not exist`) |
| 4 | `20261121000200_send_to_unsubscribed.sql` | #73 | Sending to unsubscribed members | Automatic emails |
| 5 | `20261121000300_split_automatic_email.sql` | #74 | `split_automatic_email` | Splitting an email by a tag |
| 6 | `20261128000000_admin_notifications.sql` | #77, on main as #102 | `admin_notifications`, the triggers that create them, and the bell's functions. Main's file (it replaced this branch's `20261123000000` copy, which was identical); apply it in main's order, after number 11 | The notifications bell ("Notifications couldn't load") |
| 7 | `20261123000100_referral_names.sql` | #90 | `split_referred_name`, so a friend is thanked by first name | The redesigned referral page |
| 8 | `20261124000000_email_footer.sql` | #76 | `email_footer`, one footer for all of SDC | Settings ("We couldn't load this page") and every send that adds the footer |
| 9 | `20261124000100_payments.sql` | Payments | Payments tables and functions. Renamed from `20261124000000` in #100 so it no longer shares a version with number 8; on production, record it as applied rather than running it again (see #100) | Payments |
| 10 | `20261126000000_community_survey.sql` | Community survey | The survey tables and functions, version 1 from the intake form, every intake submission copied in as a response, a trigger on `intake_submissions`, and a new `email_deliveries` with the survey link | Community survey pages, survey links (`/survey/…`) and the daily run's `create_survey_invites` call (logged, the run goes on) |
| 11 | `20261127000100_footer_refer_link.sql` | Refer link (#99, Carolyn; from #95) | A new `set_email_footer` that needs exactly one refer link and checks its words (`attrs.label`), and `email_deliveries` again with `can_refer`. Main's file, unchanged; it drops number 10's `community_survey_link`, which `20261128000500_email_deliveries_survey_link.sql` puts back (apply that last) | Saving the footer in Settings (the editor always sends a refer link, which the old `set_email_footer` refuses) and the refer link in sent emails |

## Be careful with the first one
`20261112000000_referrals.sql` drops and recreates `submit_intake`, the function the live intake form calls when someone submits. Apply it only after #65 is reviewed, and check the intake form straight after. It also shares its version number with `20261112000000_automatic_emails_editor.sql`, which is already on main, so Supabase will only record one of them. It needs a new version (for example `20261112000100`) before it's applied.

The community survey migration adds a trigger to `intake_submissions` (written so a failure never blocks a submission) and copies the existing submissions in; apply it after numbers 1 to 9. Apply number 11 straight after it: it replaces `email_deliveries` again and keeps the survey link that number 10 added.

The others only add tables, columns and functions. They don't change existing rows when they run, and the notification triggers are written so a failure can never block a join.

## Applying them
With the CLI: `supabase db push` applies everything in `supabase/migrations` that the database hasn't recorded. Without it: paste each file into the SQL editor in order, inside `begin;` and `commit;`, then run `notify pgrst, 'reload schema';` so the API sees the new tables straight away.
