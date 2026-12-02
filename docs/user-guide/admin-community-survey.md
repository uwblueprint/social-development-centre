# Community survey

The community survey asks members about their interests and how they'd like to get involved. **Community survey** shows what they answered and lets you change the questions. Select **Community survey** in the sidebar to open it.

![The Community survey page: filters at the top, then a chart for each question](img/admin-community-survey/overview.png)

There are three tabs:

- **Answers**: a chart for each question, adding up everyone's answers.
- **Responses**: each person's answers, one line per person.
- **Sends**: how many people got the survey, opened it, started and finished it.

:::dev
- **Screen:** `src/features/community-survey/components/CommunitySurveyPage.tsx` (tabs `AnswersTab.tsx`, `ResponsesTab.tsx`, `SendsTab.tsx`); page `src/app/admin/community-survey/page.tsx`
- **Data:** `getAnswersInsights`, `listResponses`, `getSendsInsights` in `src/features/community-survey/queries.ts` → RPCs `survey_answers_insights`, `survey_responses_list`, `survey_sends_insights` (`supabase/migrations/20261126000000_community_survey.sql`)
- **URL state:** `?tab=responses|sends`, version and filters (`src/features/community-survey/useSurveyView.ts`)
- **Privacy:** rates and averages hide below 5 people (`MIN_GROUP`)
- **More:** `docs/backend/community-survey.md`
:::

## See what people said

1. On the **Answers** tab, scroll through the charts.
2. To focus on a group, use the filters at the top, like **Period** or **Tags**.
3. If the questions have changed over time, pick a **Version** to see the answers to that set of questions.

To read one person's answers, open the **Responses** tab and select their line.

![A person's answers, opened from the Responses tab](img/admin-community-survey/see-what-people-said.png)

:::dev
- **Response panel:** `src/features/community-survey/components/ResponseView.tsx` → RPC `survey_response`
- **Version 1** holds the old intake form's answers (`supabase/migrations/20261129000100_link_survey_responses.sql`)
- **Known:** on real data only period, version and the first tag filter apply
:::

## Download the answers

Select **Download spreadsheet** at the top right. You get the tab you're on, with your filters, ready for Excel or Google Sheets.

:::dev
- **In the browser:** `src/features/community-survey/download.ts`
:::

## Change the questions

1. Select **Edit questions** at the top right.
2. Change a question's wording or its choices. Use **Type** to pick how people answer (for example, checkboxes or ranking).
3. To add a question, select **Add question**. To remove one, select the bin beside it.
4. When you're ready, select **Publish version** (for example, **Publish version 4**), then confirm.

From then on, new survey emails use the new questions. People who already got a link keep the version they were sent, so their answers still make sense.

![The question editor, with Publish version at the top](img/admin-community-survey/change-the-questions.png)

To throw away your changes, select **Back to Community survey**, then **Discard changes**.

:::dev
- **Screen:** `src/features/community-survey/components/QuestionsTab.tsx`, `QuestionEditor.tsx`, `PublishBar.tsx`
- **Actions:** `saveDraft` → RPC `save_survey_draft`; `publish` → `publish_survey_draft` (version + 1); `discardDraft` → `discard_survey_draft` (`src/features/community-survey/actions.ts`)
- **Rules:** a published question's type can't change (it becomes a new question so answers don't mix)
:::

## Send the survey to members

The survey goes out in an automatic email, with a personal link for each person.

1. Open or create an [automatic email](./admin-automatic-emails.md), for example one that sends 3 months after someone joins.
2. In the message, select **Personalize** in the toolbar and choose **Community survey link**.
3. Publish the email.

Each person gets a **Take the community survey** link that's only theirs. Their answers save as they go, so they can stop and come back.

:::dev
- **Link:** `/survey/<token>` (`src/app/survey/[token]/page.tsx`); invites made during the daily run by RPC `create_survey_invites` (`supabase/migrations/20261128000500_email_deliveries_survey_link.sql`)
- **Member side:** `openInvite`, `saveAnswer`, `viewQuestion`, `finishSurvey` in `src/features/community-survey/public.ts` → `survey_open`, `survey_save_answer`, `survey_view_question`, `survey_finish`
- **Links close** after 60 days or when the person stops being a member
:::

## Common questions

**Why do some charts show counts but no percentages?**
To protect people's privacy, percentages and averages only show when at least 5 people answered.

**Can members fill in the survey without the email?**
No. Each person needs their own link, so their answers are tied to them.

## Related guides

- [Automatic emails](./admin-automatic-emails.md)
- [People](./admin-people.md)
