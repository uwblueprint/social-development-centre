# Community survey: backend

The questions SDC asks its people, again and again, by email. Admins edit a draft and publish it as a new version; an automatic email with the **Community survey link** chip gives each person a personal link; answers save one question at a time. The intake form's five questions are version 1 and every intake submission is a version 1 response.

- Database: `supabase/migrations/20261126000000_community_survey.sql`, then `20261128000500_email_deliveries_survey_link.sql` (puts the survey link back into `email_deliveries()` after the refer link migration dropped it) and `20261129000100_link_survey_responses.sql` (links an intake response to a person added later with the same email). None of the three is on sdc-dev yet: [migrations](../launch/backend-needed.md#14-migrations-to-apply-in-order).
- Shared types: `src/features/community-survey/model.ts`
- Admin reads: `src/features/community-survey/queries.ts`. Admin writes: `actions.ts`. The public page: `public.ts`
- Admin page `/admin/community-survey` (Answers, Sends, Questions, Responses). With `NEXT_PUBLIC_DEMO_DATA=1` it shows `DemoSurvey.tsx` on demo data. Public page `/survey/<token>`, open without sign-in (`src/features/auth/portals.ts`)

## Tables
| Table | What | Notes |
|---|---|---|
| `surveys` | One row, slug `community` | Room for a second survey later; nothing else uses it yet. |
| `survey_questions` | Every question id ever used, with its type | Ids come from the editor (uuids) and stay with a question while its meaning holds, so answers line up across versions. A published question can't change type: that's a new question with a new id. A question that was only ever in the draft can. |
| `survey_drafts` | What admins are editing | `questions` is `Question[]`; `based_on` is the version it started from. |
| `survey_versions` | Published snapshots, numbered 1, 2, 3… | Never change: a trigger refuses updates and deletes. One exception: deleting the admin who published clears `published_by`. |
| `survey_invites` | One personal link per email sent with the chip | `token` (the secret in the link, plain like `people.unsubscribe_token`), `version_id` pinned when the email was prepared, `send_id` (the `email_sends` row), and the rate limit's window (`rate_window_at`, `rate_count`). Never deleted: an email recorded as failed may still have arrived, and its link keeps working. |
| `survey_responses` | One per started invite, plus one per intake submission | `source` is `email` or `intake_form`. Intake rows keep the name and email typed on the form and match a person by email if one exists. `completed_at` = finished. |
| `survey_answers` | One per question answered or skipped | `value` is `AnswerValue` (model.ts), null = skipped. `labels` keeps choice id → the label the person saw. |
| `survey_events` | Append-only log | `link_opened`, `question_viewed`, `answered`, `skipped`, `finished`, with `ms` (time on the question, from the page) where known. Email links write `invite_id`; backfilled intake rows write `response_id`. Updates are refused. |

**nth** (which time this person was sent the survey) isn't stored. `survey_invite_nth` numbers each person's invites whose email was actually sent, 1, 2, 3… by when it went out; an invite whose email hasn't gone out, or never did, has none. The Responses list and its `nth` filter, and the Sends tab's by-nth counts, all read it, so they always agree and a failed send leaves no gap.

Question ids are stored in one form (lowercase, hyphenated), however the editor sends them.

Deleting a person deletes their email invites, responses and events. An intake response stays (it mirrors `intake_submissions`, which isn't deleted) with `person_id` cleared. An intake response with no person is linked when someone with that email is added to People or changes to it (`link_survey_responses`).

### Answer values
`AnswerValue` in model.ts. The **Other** choice is the reserved id `"other"`, with its text in `other`: `{kind: "choice", choice: "other", other: "Parks"}`, `{kind: "choices", choices: ["events", "other"], other: "…"}`, `{kind: "rank", ranked: ["housing", "other"], other: "…"}`. No choice may use the id `other`. Checked on every save against the version the person was sent:
- The question is in that version and the value's kind matches its type; no extra keys.
- Choice ids exist in that version (or `other` when it allows Other); each picked once; at least one picked.
- Other text is required when Other is picked and refused when it isn't; at most 300 characters.
- Text: not blank (send null to skip), at most 2000 characters for long text and 300 for short text.
- Null only for optional questions.

## Who can call what
Every write goes through a security definer function; tables have RLS with only "Admins see …" read policies.

| Function | Who | What |
|---|---|---|
| `save_survey_draft(p_questions, p_intro)` → `timestamptz` | Admins | Saves the draft. Checks the shape (known types, a prompt up to 500 characters, 2 to 50 choices with unique ids and labels on choice types, none on text types, unique uuid ids, at most 100 questions) and stores only the model's fields, trimmed. `p_intro` is the welcome letter: required, at most 2000 characters, trimmed, line breaks kept (`20261202002400_survey_intro.sql`). |
| `discard_survey_draft()` | Admins | Back to the latest version, its welcome letter included. |
| `publish_survey_draft()` → number | Admins | Next version, with the draft's questions and welcome letter (a new letter alone is a new version). Refuses (55000) when nothing changed, an empty survey, and a question whose type doesn't match its saved type. Saves and publishes lock the draft, so two editors can't register one question id with two types. |
| `survey_editor()` | Admins | `EditorData`: draft, latest version, health per question, links still in progress. |
| `survey_answers_insights(period, version, tag)` | Admins | `AnswersInsights` |
| `survey_sends_insights(period, version, tag)` | Admins | `SendsInsights` |
| `survey_question_health()` | Admins | Health per question id, all time |
| `survey_responses_list(period, version, tag, status, question, choice, left_at, nth, limit, offset)` | Admins | `{rows: ResponseSummary[], total}`, newest activity first |
| `survey_response(id)`, `survey_person_responses(person_id)` | Admins | `ResponseDetail`, or every response one person gave |
| `survey_open(token)` | Anyone with the link | `InviteState`. Records `link_opened` (once per 10 minutes). Returns only the first name, their version and their own answers, never the email. |
| `survey_save_answer(token, question_id, value, ms)` | Anyone with the link | Upserts one answer; the first starts the response. Saving the same value again changes nothing and logs nothing. |
| `survey_view_question(token, question_id)` | Anyone with the link | Logs `question_viewed`. |
| `survey_finish(token)` | Anyone with the link | Raises 22023 `unanswered:<id>,<id>` while a required question has no answer. Finishing twice is fine, even two at once: the second waits for the first and succeeds. |
| `create_survey_invites()` | Daily run (service role) | See Sending. |

Public errors: `P0002` unknown link, `55000` with message `finished` or `closed`, `22023` bad answer, `54000` rate limit. `public.ts` turns them into the page's messages.

**Rate limit:** 120 writes (views, answers, skips and finishes, unchanged re-saves included) per link per minute, counted on the invite. A person answering by hand never gets near it; a script hammering one link stops until the minute is up. Each link's writes are serialized by a row lock on the invite. Seeing the same question again within 5 seconds (a re-render) is recorded once.

## A link's state
- `not_found`: no such token.
- `finished`: the response is finished. Wins over closed, so a finished person sees thanks, not "closed".
- `closed`: more than `LINK_LIFETIME_DAYS` (60) after its email went out (`email_sends.sent_at`, else when the invite was made), **or the person isn't a member any more** (no `memberships` row). Their answers stay.
- `open`: otherwise. Reopening resumes with their saved answers.

## Sending
1. An admin adds the **Community survey link** chip (`community_survey_link`, a `kind: "link"` variable in `src/features/email-editor/variables.ts`) to an automatic email. It's a member field available in every email (`email_field_available`).
2. The daily run (`src/app/api/automatic-emails/run/route.ts`) calls `create_survey_invites()` right after `prepare_due_sends()`. For each send in `sending` whose message (its Outbox edit, else the template) has the chip and no invite yet, it makes one invite pinned to the latest published version. Safe to run twice; a retried send keeps its invite and token.
3. `email_deliveries()` adds `community_survey_link` = the invite token to `fields`.
4. The sender (`render.ts`) turns the chip into a link to `/survey/<token>` with the words **Take the community survey** (HTML), or `Take the community survey: <url>` (plain text). In the editor and previews the chip shows the same words. An Outbox edit keeps the chip (`fillDoc` in `src/features/outbox/_emailDoc.ts` leaves link chips as chips), so edited sends get their link too.
5. **A survey email never goes out without its link.** If `create_survey_invites()` fails, or a send's message has the chip but no token, the run logs it and leaves the send `sending` for the next run (`missingSurveyLink` in `render.ts`); the other sends still go. Version 1 always exists, so there is always a version to pin to.

## Definitions
- **Sent:** an invite whose `email_sends` row is `sent`, numbered per person (nth) by when it went out. Period filter on the Sends tab = when it was sent.
- **Opened:** the link has a `link_opened` event.
- **Started:** a response exists: the person saved at least one answer or skip (or finished a survey with nothing required). Period filter on the Answers and Responses tabs = when it started.
- **Finished:** `completed_at` is set.
- **Reached** (a question): the person saw it (`question_viewed`) or has an answer row for it.
- **Answered / skipped:** answer rows with a value / with null.
- **Left here:** an unfinished response whose last `question_viewed` is this question, or its last answered question when no views were recorded.
- **Median seconds:** median `ms` of each response's first `answered` event on the question. That first answer is left out when the page sent no time or it's over 30 minutes; a later edit never stands in for it.
- **Completion rate:** finished ÷ started; the previous rate is the same for the period before (none for "all").
- **Tag filter:** people who have the tag now. Intake responses without a person drop out.
- **Weekday, hour:** Waterloo Region time of `sent_at`. **Tenure:** `sent_at` − `memberships.joined_at`, in four buckets (first month, 1 to 6 months, 6 to 12 months, over a year); people who aren't members now are left out of tenure only.
- **MIN_GROUP (5):** completion rates, average ranks and median seconds are null below 5 people. Counts are always returned; the UI turns them into percentages with `rate()`.
- Questions on the Answers tab use their newest wording; questions no longer asked come after the current ones. A choice not in the latest version is `retired`. Typed text lists the newest 500.

## Version 1 and the intake form
The migration makes version 1 from `src/features/intake/copy.ts` (fixed question ids `00000000-0000-4000-8000-00000000a001`…`a005`; choice ids from the copy): topics (ranking with Other), ways (multiple choice with Other), location and time (single choice), hopes (long text). All optional. The draft starts as version 1.

The backfill runs one submission at a time: a row that can't be read is logged as a warning and skipped (the migration prints how many), and the trigger is created after it, so the table isn't locked while it runs. Rows that don't fit today's form are read as far as they can be: a rank that isn't a number keeps the stored order, a bare topic string counts as a topic, `ways` that isn't a list is a skip, and the first form's `locationOther` text is the Other answer whenever it isn't blank, even next to a picked town.

`survey_mirror_intake(submission_id)` turns a submission into a version 1 response (completed at its `created_at`), mapping each stored label back to its choice id. A label that matches no choice (older wording, the first form's location "Other") is kept as Other text. Empty answers become skips. It runs for every existing submission, and a trigger on `intake_submissions` runs it for new and retried submissions, so the live form's answers show up without changing the form. A failure in the trigger is logged as a warning and never blocks a submission.

**Page visits:** for backfilled rows, the form attempt whose submit visit has the same address within 10 minutes becomes `question_viewed` and `answered`/`skipped` events (with the step's visible time). Each attempt goes to one submission and each submission takes one attempt, the closest in time, so two submissions from one address never share timing. Attempts that never submitted have no response to attach to and are left out. New submissions get no timing, because their last visit can arrive after the submission.

## Tests
`tests/community-survey.db.spec.ts` runs the migrations on an in-memory Postgres (PGlite, `tests/db/harness.ts`) and checks everything above: draft rules, publishing, invites and nth, versions pinned at send time, the public flow and its states, the rate limit, who can read what, every insight and the intake backfill. No browser or Supabase needed: `PW_PORT=3530 pnpm exec playwright test tests/community-survey.db.spec.ts` (point `PW_PORT` at a running dev server so Playwright doesn't start one).

## Filters the page has that the RPCs don't take yet
The page filters the way People does: Version, Period, then Tags, Joined, Membership, and under More filters: Not tagged, Interests, Ways to help, Location, Availability. All of them are in the address (`src/features/community-survey/view.ts`) and reach the seams through `insightFilters(view)` / `responseFilters(view)`. Today `queries.ts` passes only `p_period`, `p_version` and `p_tag`, and `p_tag` gets the **first** chosen tag; everything else is ignored by the real page (the demo page applies it to demo data).

`survey_scope` (and so `survey_answers_insights` and `survey_responses_list`) and the per-invite filter in `survey_sends_insights` each need, about the person behind the response or invite:
- `p_tags uuid[]` and `p_tag_mode text` (`any` | `all`), replacing `p_tag`.
- `p_not_tags uuid[]`: none of these tags.
- `p_joined_op text` (`before` | `after` | `between`), `p_joined_from date`, `p_joined_to date` (either may be null for `between`), against the person's join date.
- `p_membership text[]` (`subscribed` | `unsubscribed` | `cancelled`, same meaning as People). **Defaults to subscribed only**, like People, so a person who unsubscribed or cancelled drops out of the default numbers; today every person counts.
- `p_interests text[]`, `p_ways text[]`, `p_location text[]`, `p_availability text[]`: intake form choice ids (`src/features/intake/copy.ts`), matching anyone with any of them. Ways to help also takes `other` for a free-text answer.

People without a person record (if any) only count in the default view. Option counts in the filter menus are left out until there's a way to count them.

**Community survey link in emails.** The run route calls `create_survey_invites()` after `prepare_due_sends()` and before sending, and holds any send with the chip but no token. On real data it needs all three migrations above. The end-to-end check (a sent email holds a working `/survey/<token>` link) hasn't been done. It is not a launch blocker unless the survey is sent at launch.

## Not built
## Not built
- **The live `/intake-form` still uses its own form** and `submit_intake`; it isn't the survey page. New intake answers reach the survey only through the trigger.
- **Email opens aren't tracked** (client decision). "Opened" means the link was opened.
- **Email scanners inflate "opened":** some mail filters open every link in a message. Started and finished are reliable; opened isn't.
- **Opens are also recorded by page renders,** deduplicated to one per 10 minutes per link.
- No reminders, no "send the survey now" button: the survey goes out only through automatic emails.
- Admins can read invite tokens through the table's read policy.

## Download spreadsheet

The page header has **Download spreadsheet**: it saves the open tab's data, with the filters on, as a spreadsheet. Only the demo page has it (`DemoSurvey.tsx`, built in the browser by `src/features/community-survey/download.ts`). The real page passes no `onDownload`, so the button doesn't show. It needs:
- Answers and Sends: nothing new; the open tab's insights are already on the page (`answersCsv`, `sendsCsv`).
- Responses: a workbook (`.xlsx`) with one sheet per version ("Version 3"), one row per response, shaped by `responseSheets` in `download.ts` (facts, then one column per question with the answer, then seconds per question). The backend must return **every response matching the current filters, across all versions, as full `ResponseDetail`s** (the summary fields plus the version's `questions` and every `answers` row with `labels` and `answeredAt`), not one page. Either a `survey_responses_export` RPC (the list's filters, no page limit, answers included) or a route handler (e.g. `GET /admin/community-survey/download?tab=responses&...filters`) that builds the file on the server. Until a workbook writer is chosen (no xlsx dependency yet), the demo page saves the newest version's sheet as `.csv`.
- `CommunitySurveyPage` takes `onDownload(view)`; the server page can't pass a function, so the real page needs a small client wrapper (or the route handler above, linked from the button).

## One response shown against everyone (not built yet)

The response panel (`ResponseView`) shows one person's picks with the full option set. To show their answer in context (a thin bar of how many people picked each option, their ranking next to the average rank), `ResponseDetail` (or `ResponsesData`) needs, per question of that response's version and with the same filters as the list: `ChoiceCount[]` and `RankAverage[]` (including `positions`), with the `MIN_GROUP` rule (no shares or averages under 5 people). The Answers insights already compute these; the cheapest path is to return the Answers insights for the response's version alongside the response.

## Ranking spread

The Answers ranking shows the spread of places on hover: `RankAverage.positions` (how many people put the choice 1st, 2nd, …), which `survey_answers_insights` doesn't return yet.
