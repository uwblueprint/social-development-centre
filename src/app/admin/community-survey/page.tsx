import type { Metadata } from "next";
import { DEMO_DATA } from "@/lib/demoData";
import { DemoSurvey } from "./DemoSurvey";
import { tagColorOf } from "../people/real";
import { requireAdmin } from "@/features/auth/session";
import { listTagOptions } from "@/features/automatic-emails/queries";
import { discardDraft, publish, saveDraft } from "@/features/community-survey/actions";
import { CommunitySurveyPage, LOAD_FAILED, type LoadFailed } from "@/features/community-survey/components/CommunitySurveyPage";
import { QuestionsTab } from "@/features/community-survey/components/QuestionsTab";
import { ResponsesTab } from "@/features/community-survey/components/ResponsesTab";
import { getAnswersInsights, getEditor, getSendsInsights, listAllQuestions, listResponses, newestVersionWithResponses } from "@/features/community-survey/queries";
import { insightFilters, isFiltered, normaliseView, parseSurveyView, responseFilters, supportedView, type FilterSupport } from "@/features/community-survey/url";

export const metadata: Metadata = { title: "Community survey" };

const FILTER_SUPPORT: FilterSupport = "oneTag";

/** A read that failed becomes that tab's own failure, so one bad query never blanks the page. */
const settle = <T,>(read: Promise<T>): Promise<T | LoadFailed> => read.catch(() => LOAD_FAILED);
const failed = (value: unknown): value is LoadFailed => typeof value === "object" && value !== null && "failed" in value;

/**
 * The Community survey (docs/backend/community-survey.md). The address says which tab and which filters;
 * only the open tab's data is loaded. The editor is read every time for the newest version number.
 */
export default async function CommunitySurveyRoute({ searchParams }: PageProps<"/admin/community-survey">) {
  // Demo data (review and the keyless demo): the design screen with its State lab states.
  if (DEMO_DATA) return <DemoSurvey />;
  await requireAdmin();
  const view = supportedView(parseSurveyView(await searchParams), FILTER_SUPPORT);
  // The editor says the newest version, which the insights show when the address names none (one version at a time).
  const editor = await settle(getEditor());
  // If the editor can't be read, keep the version filter as the link had it rather than say nothing is published.
  const latestVersion = failed(editor) ? (view.version ?? 1) : (editor.published?.number ?? 0);
  const filters = insightFilters(view, latestVersion);

  const [tagOptions, answers, sends, responses, allQuestions, answered] = await Promise.all([
    listTagOptions().catch(() => []),
    view.tab === "answers" ? settle(getAnswersInsights(filters)) : undefined,
    view.tab === "sends" ? settle(getSendsInsights(filters)) : undefined,
    view.tab === "responses" ? settle(listResponses(responseFilters(view, latestVersion), view.response)) : undefined,
    // Only names the drill-down chips; without it they still work, just say "A question".
    view.tab === "responses" ? listAllQuestions().catch(() => undefined) : undefined,
    // Where the responses are, when the newest version (the one shown) has none yet.
    view.tab === "answers" || view.tab === "responses" ? newestVersionWithResponses().catch(() => null) : null,
  ]);
  const answeredVersion = answered !== null && answered < latestVersion ? answered : undefined;
  const tags = tagOptions.map((t) => ({ id: t.id, name: t.name, color: tagColorOf(t.color) }));

  return (
    <CommunitySurveyPage
      view={view}
      tags={tags}
      filterSupport={FILTER_SUPPORT}
      latestVersion={latestVersion}
      answeredVersion={answeredVersion}
      responsesTotal={responses && !failed(responses) ? responses.total : undefined}
      answers={answers}
      sends={sends}
      questions={
        view.tab === "questions" ? (
          failed(editor) ? (
            LOAD_FAILED
          ) : (
            <QuestionsTab editor={editor} actions={{ saveDraft, discardDraft, publish }} />
          )
        ) : undefined
      }
      responses={
        view.tab === "responses" ? (
          failed(responses) || !responses ? (
            LOAD_FAILED
          ) : (
            <ResponsesTab
              data={responses}
              filters={view}
              tags={tags}
              questions={allQuestions}
              filtered={isFiltered(normaliseView(view, latestVersion))}
              nothingPublished={latestVersion === 0}
              answeredVersion={answeredVersion}
            />
          )
        ) : undefined
      }
    />
  );
}
