# Community survey

The community survey asks members about their interests and how they'd like to get involved. **Community survey** shows what they answered and lets you change the questions. Select **Community survey** in the sidebar to open it.

![The Community survey page: filters at the top, then a chart for each question](img/admin-community-survey/overview.png "The Answers tab: one chart per question.")

| Tab | What it shows |
|---|---|
| **Answers** | A chart for each question, adding up everyone's answers. |
| **Responses** | Each person's answers, one line per person. Select a line to read them. |
| **Sends** | How many people got the survey, opened it, started it and finished it. |

Members get the survey through an [automatic email](#send-the-survey-to-members), each with a personal link. It isn't sent on its own.

:::dev
- **Screen:** `src/features/community-survey/components/CommunitySurveyPage.tsx` (tabs `AnswersTab.tsx`, `ResponsesTab.tsx`, `SendsTab.tsx`)
- **Data:** RPCs `survey_answers_insights`, `survey_responses_list`, `survey_sends_insights` (`supabase/migrations/20261126000000_community_survey.sql`)
- **URL state:** `?tab=responses|sends`, version and filters
- **More:** `docs/backend/community-survey.md`
:::

## Send the survey to members
<!-- search: send survey, survey link, survey email, 3 months, 6 months, ask members -->

1. Open or create an [automatic email](./admin-automatic-emails.md#write-a-new-automatic-email), for example one that sends 3 months after someone joins.
2. In the message, select **Personalize** and choose **Community survey link**.
3. Publish the email.

Each person gets a **Take the community survey** link that's only theirs. Answers save as they go, so they can stop and come back. A link stops working after 60 days, or if they stop being a member.

:::dev
- **Link:** `/survey/<token>` (`src/app/survey/[token]/page.tsx`); invites made during the daily run by RPC `create_survey_invites`
- **Member side:** `src/features/community-survey/public.ts` → `survey_open`, `survey_save_answer`, `survey_view_question`, `survey_finish`
:::

## See what people said
<!-- search: answers, results, responses, charts, what did members say, version, filter answers -->

1. On **Answers**, scroll through the charts.
2. To focus on a group, use the filters at the top, like **Period** or **Tags**.
3. If the questions have changed over time, pick a **Version** to see the answers to that set.

To read one person's answers, open **Responses** and select their line. It shows how far they got (like **Stopped at 2 of 6**) and which questions they skipped.

![A person's answers, opened from the Responses tab](img/admin-community-survey/see-what-people-said.png "One person's answers. Stopped here marks where they left off.")

**Download spreadsheet** at the top right gives you the tab you're on, with your filters.

## Change the questions
<!-- search: edit questions, add question, change survey, new version, publish survey -->

1. Select **Edit questions** at the top right.
2. Change a question's wording or choices. Use **Type** to pick how people answer (like checkboxes or ranking).
3. To add a question, select **Add question**. To remove one, select **Delete question** beside it.
4. Select **Publish version** (like **Publish version 4**), then confirm.

New survey emails use the new questions. People who already have a link keep the version they were sent, so their answers still make sense.

![The question editor, with Publish version at the top](img/admin-community-survey/change-the-questions.png "Editing questions. Nothing changes for members until you publish a new version.")

To throw away your changes, select **Back to Community survey**, then **Discard changes**.

:::dev
- **Actions:** `saveDraft` → `save_survey_draft`; `publish` → `publish_survey_draft`; `discardDraft` → `discard_survey_draft`
- **Rule:** a published question's type can't change (it becomes a new question so answers don't mix)
:::

## Troubleshooting

### Some charts show counts but no percentages
<!-- search: no percentage, missing percent, privacy, fewer than 5 -->

To protect people's privacy, percentages and averages only show when at least 5 people answered.

### A member says their survey link doesn't work
<!-- search: survey link broken, link expired, closed, doesn't work -->

Links close after 60 days, or when someone stops being a member. Their answers so far are kept. To ask them again, they'll get a new link from the next survey email they match.

### I can't change a question's type
<!-- search: change type, question type, locked -->

Once a question has been published, changing its type would mix up answers. Delete it and add a new question instead.

## Related guides

:::related
- [Send the community survey to new members](./admin-common-jobs.md#send-the-community-survey-to-new-members) — The whole job, start to finish.
- [Write a new automatic email](./admin-automatic-emails.md#write-a-new-automatic-email) — The email that carries the survey link.
:::
