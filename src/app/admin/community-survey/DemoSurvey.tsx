"use client";

import * as React from "react";
import { CircleAlert, RotateCw } from "lucide-react";
import { ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import { PageLoading } from "@/components/patterns/PageLoading";
import Loading from "./loading";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { CommunitySurveyPage, LOAD_FAILED } from "@/features/community-survey/components/CommunitySurveyPage";
import { QuestionsTab } from "@/features/community-survey/components/QuestionsTab";
import { ResponsesTab } from "@/features/community-survey/components/ResponsesTab";
import { DEMO_LATEST_VERSION, DEMO_TAGS, demoQuestions } from "@/features/community-survey/demo/insights";
import { demoEditorActions } from "@/features/community-survey/demo/questions";
import { allDemoResponseDetails } from "@/features/community-survey/demo/responses";
import { answersCsv, responseSheets, saveCsv, sendsCsv, sheetCsv } from "@/features/community-survey/download";
import { insightFilters, isFiltered, normaliseView, responseFilters, useSurveyView } from "@/features/community-survey/url";
import { BSF_SUPPORT_EMAIL } from "@/lib/contact";
import { labAnswers, labEditor, labResponses, labSends, labView, useSurveyLab } from "./states";

/** The page on demo data. Every other state is in the State lab (bottom left), stored as ?lab=... */
export function DemoSurvey() {
  return (
    // useSearchParams (the view state in the address) needs a Suspense boundary.
    <React.Suspense fallback={<Loading />}>
      <Screen />
    </React.Suspense>
  );
}

function Screen() {
  const { view } = useSurveyView();
  const sl = useSurveyLab();
  const { lab } = sl;

  const { toast } = useToast();

  // Each editor write fails or slows down while its lab switch is on. Read at call time, so no remount is needed.
  const writes = React.useRef({ save: false, publish: false, discard: false, slow: false, fresh: false });
  React.useEffect(() => {
    writes.current = { save: false, publish: lab.is("publish-failed"), discard: false, slow: lab.saving, fresh: sl.nothingPublished };
  });
  const actions = React.useMemo(() => demoEditorActions(() => writes.current), []);
  const editor = labEditor(sl);
  // The editor starts from its data: a new draft or published version starts it again.
  const editorKey = `${sl.nothingPublished}-${sl.lab.longText}-${sl.lab.manyItems}`;

  // Some states need something on the view the address doesn't have (a filter, a deleted tag); the demo adds it without touching the address.
  const shown = labView(view, sl, DEMO_TAGS[2].id, isFiltered(view));
  const latestVersion = sl.nothingPublished ? 0 : DEMO_LATEST_VERSION;
  const filters = insightFilters(shown, latestVersion);
  const responses = shown.tab === "responses" ? labResponses(shown, sl, latestVersion) : undefined;

  if (lab.loadFailed) {
    // Try again shows the page loading again; a second failure shows the same message.
    if (sl.loading) return <PageLoading title="Community survey" />;
    return (
      <ListPage>
        <ListPageHeader title="Community survey" />
        <div role="alert">
          <EmptyState
            icon={CircleAlert}
            title="Couldn’t load the community survey"
            description={`If it keeps happening, email ${BSF_SUPPORT_EMAIL}`}
            action={
              <Button type="button" $variant="outline" $size="sm" onClick={sl.retry}>
                <Icon icon={RotateCw} size={16} />
                Try again
              </Button>
            }
          />
        </div>
      </ListPage>
    );
  }

  const failed = (flag: "answers-failed" | "sends-failed" | "responses-failed" | "questions-failed") => lab.is(flag) && !sl.loading;

  function download(view: typeof shown) {
    if (lab.is("download-failed")) {
      toast({ title: "Couldn’t download the spreadsheet", tone: "danger", actionLabel: "Try again", onAction: () => download(view) });
      return;
    }
    const f = insightFilters(view, latestVersion);
    const date = new Date().toISOString().slice(0, 10);
    if (view.tab === "sends") saveCsv(`community-survey-sends-${date}.csv`, sendsCsv(labSends(f, sl)));
    else if (view.tab === "responses") {
      const filters = { ...view, ...responseFilters(view, latestVersion) };
      // The full responses, answers and all (the real page reads them from the server for the same filters).
      // Every version, whatever the Version filter shows: the workbook has one sheet per version.
      const details = labResponses(view, sl, latestVersion).total === 0 ? [] : allDemoResponseDetails({ ...filters, version: null });
      // Until the workbook writer lands: the newest version's sheet as CSV (the filters show one version at a time).
      const [sheet] = responseSheets(details);
      if (sheet) saveCsv(`community-survey-responses-version-${sheet.versionNumber}-${date}.csv`, sheetCsv(sheet));
    } else saveCsv(`community-survey-answers-${date}.csv`, answersCsv(labAnswers(f, sl)));
  }

  return (
    <CommunitySurveyPage
      view={shown}
      tags={DEMO_TAGS}
      latestVersion={latestVersion}
      loading={sl.loading}
      takingLonger={sl.takingLonger}
      responsesTotal={responses?.total}
      onRetry={sl.retry}
      onDownload={download}
      answers={shown.tab === "answers" ? (failed("answers-failed") ? LOAD_FAILED : labAnswers(filters, sl)) : undefined}
      sends={shown.tab === "sends" ? (failed("sends-failed") ? LOAD_FAILED : labSends(filters, sl)) : undefined}
      questions={
        shown.tab === "questions" ? (failed("questions-failed") ? LOAD_FAILED : <QuestionsTab key={editorKey} editor={editor} actions={actions} />) : undefined
      }
      responses={
        responses ? (
          failed("responses-failed") ? (
            LOAD_FAILED
          ) : (
            <ResponsesTab
              data={responses}
              filters={shown}
              tags={DEMO_TAGS}
              questions={demoQuestions}
              filtered={isFiltered(normaliseView(shown, latestVersion))}
              nothingPublished={latestVersion === 0}
            />
          )
        ) : undefined
      }
    />
  );
}
