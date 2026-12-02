"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { keyframes, styled } from "next-yak";
import { ArrowLeft, CircleAlert, Download, ClipboardList, FunnelX, Pencil, RotateCw, Send } from "lucide-react";
import { ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { Tooltip } from "@/components/ui/Tooltip";
import { BSF_SUPPORT_EMAIL } from "@/lib/contact";
import { type AnswersInsights, type SendsInsights, type SurveyTab } from "../model";
import { CLEARED_FILTERS, isFiltered, normaliseView, supportedView, useSurveyView, type FilterSupport, type SurveyView } from "../url";
import { AnswersTab } from "./AnswersTab";
import { DiscardDialog } from "./ConfirmDialogs";
import { SendsTab } from "./SendsTab";
import { VisuallyHidden } from "./charts";
import { SurveyFilters, type SurveyTagOption } from "./filters";

/*
 * The Community survey page: one header, three tabs and the filters they share. Edit questions opens
 * the editor in the tabs' place, with a way back. Only the open tab's data is loaded (the route passes just that one), so a tab that fails
 * shows its own failure and the rest of the page stays.
 */

/** What a tab's data is when its load failed. (An Error doesn't cross from the server to the browser.) */
export interface LoadFailed {
  failed: true;
}
export const LOAD_FAILED: LoadFailed = { failed: true };
const hasFailed = (data: unknown): data is LoadFailed => typeof data === "object" && data !== null && "failed" in data;

export interface CommunitySurveyPageProps {
  /** What the address says. The open tab's data below matches it. */
  view: SurveyView;
  tags: SurveyTagOption[];
  /** Which filters the data honours; the filter bar offers only those. Defaults to every filter. */
  filterSupport?: FilterSupport;
  /** The newest published version, 0 before anything is published. Its numbers fill the version filter. */
  latestVersion: number;
  /** An older version that has responses, when the newest has none: the empty Answers tab points to it. */
  answeredVersion?: number;
  answers?: AnswersInsights | LoadFailed;
  sends?: SendsInsights | LoadFailed;
  /** The Questions tab (the editor), when it's the open one. */
  questions?: React.ReactNode | LoadFailed;
  /** The Responses tab, when it's the open one. */
  responses?: React.ReactNode | LoadFailed;
  /** How many responses match, when Responses is the open tab. Download spreadsheet shows only when there's at least one. */
  responsesTotal?: number;
  /** The open tab's data is on its way: placeholders instead of content. */
  loading?: boolean;
  /** Still loading after about 4 seconds: the placeholders add the "still loading" line. */
  takingLonger?: boolean;
  /** Saves the open tab's data, with the filters on, as a spreadsheet. Without it there's no download button. */
  onDownload?: (view: SurveyView) => void;
  /** Try again on a failed tab. Without it, the page asks the server for the view again. */
  onRetry?: () => void;
}

const TAB_LABEL: Record<SurveyTab, string> = { answers: "Answers", sends: "Sends", questions: "Questions", responses: "Responses" };
/** The tabs that show numbers over a period, so they share the filters. */
const FILTERED_TABS: SurveyTab[] = ["answers", "sends", "responses"];
/** The insight tabs, in order. Questions isn't one: it's the editor, opened full screen from the header. */
const INSIGHT_TABS: SurveyTab[] = ["answers", "responses", "sends"];

/* ---------- Loading and failing ---------- */

const breathe = keyframes`
  50% {
    opacity: 0.55;
  }
`;

const Bar = styled.span<{ $width: string; $height?: string }>`
  display: block;
  width: ${({ $width }) => $width};
  height: ${({ $height }) => $height ?? "var(--space-3)"};
  border-radius: var(--radius-sm);
  background: var(--color-border);
  animation: ${breathe} 1.4s var(--ease) infinite;
`;

const Skeleton = styled.div<{ $gap?: string }>`
  display: flex;
  flex-direction: column;
  gap: ${({ $gap }) => $gap ?? "var(--space-4)"};
`;

/* A card's frame, as the tabs' panels draw it (charts.tsx Panel). */
const SkeletonCard = styled.div<{ $gap?: string }>`
  display: flex;
  flex-direction: column;
  gap: ${({ $gap }) => $gap ?? "var(--space-3)"};
  padding: var(--space-5);
  border-radius: var(--radius-lg);
  box-shadow: inset 0 0 0 1px var(--color-border);

  @media (max-width: 767px) {
    padding: var(--space-4);
  }
`;

/* A bar row: its label above a full-width track, like the answer and duration bars. Tall: a duration row's height. */
const SkeletonBarRow = styled.div<{ $tall?: boolean }>`
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--space-2);
  min-height: ${({ $tall }) => ($tall ? "calc(var(--space-5) * 2)" : "0")};
`;

/* The table's header and rows, at the table's row height, with its 1px row lines. */
const SkeletonRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 2.4fr) minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: var(--space-4);
  height: var(--row-height);
  border-bottom: 1px solid var(--color-border);

  /* Narrow: the list's one column. */
  @media (max-width: 767px) {
    grid-template-columns: minmax(0, 1fr);

    & > :not(:first-child) {
      display: none;
    }
  }
`;

/* The editor's version line above the questions, with its rule. */
const SkeletonVersionLine = styled.div`
  display: flex;
  align-items: center;
  height: var(--row-height);
  border-bottom: 1px solid var(--color-border);
`;

/* A question card's top row: the question box and the type menu beside it. */
const SkeletonInputRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) calc(var(--space-8) * 3.75);
  gap: var(--space-3);

  @media (max-width: 767px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

/* One option row under the question (the rows sit --space-3 apart, 40px from one to the next). */
const SkeletonOption = styled.div`
  display: flex;
  align-items: center;
  height: calc(var(--control-height) - var(--space-3));
`;

/* An input's frame in the editor's question cards. */
const SkeletonInput = styled.div`
  height: var(--control-height);
  border-radius: var(--radius-md);
  box-shadow: inset 0 0 0 1px var(--color-border);
`;

const StillLoading = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

const STILL_LOADING = "Still loading. This is taking longer than usual.";

type SkeletonKind = "answers" | "sends" | "responses" | "questions";

/** One question card on Answers: the question, then its answer bars. */
function AnswerCardBars() {
  return (
    <SkeletonCard>
      <Bar $width="55%" $height="var(--text-md)" />
      {["40%", "28%", "34%", "22%"].map((w) => (
        <SkeletonBarRow key={w}>
          <Bar $width={w} />
          <Bar $width="100%" />
        </SkeletonBarRow>
      ))}
    </SkeletonCard>
  );
}

/** Placeholders in the shape of the tab that's coming, at its sizes, so nothing jumps when it arrives. */
function SkeletonShape({ kind }: { kind: SkeletonKind }) {
  switch (kind) {
    case "answers":
      return (
        <>
          <AnswerCardBars />
          <AnswerCardBars />
          <AnswerCardBars />
        </>
      );
    case "sends":
      return (
        <>
          <SkeletonCard $gap="var(--space-4)">
            <Bar $width="calc(var(--space-8) * 2)" $height="var(--text-md)" />
            <Bar $width="100%" $height="calc(var(--space-8) * 4 + var(--space-4))" />
          </SkeletonCard>
          <SkeletonCard>
            <div style={{ paddingBottom: "var(--space-2)" }}>
              <Bar $width="calc(var(--space-8) * 3)" $height="var(--text-md)" />
            </div>
            {["30%", "36%", "26%", "40%", "32%"].map((w) => (
              <SkeletonBarRow key={w} $tall>
                <Bar $width={w} />
                <Bar $width="100%" />
              </SkeletonBarRow>
            ))}
          </SkeletonCard>
        </>
      );
    case "responses":
      return (
        <div>
          <SkeletonRow>
            {["40%", "45%", "50%", "50%", "55%"].map((w, i) => (
              <Bar key={i} $width={w} />
            ))}
          </SkeletonRow>
          {Array.from({ length: 8 }, (_, row) => (
            <SkeletonRow key={row}>
              <Bar $width={["70%", "55%", "62%", "48%"][row % 4]} />
              <Bar $width="70%" />
              <Bar $width="55%" />
              <Bar $width="35%" />
              <Bar $width="20%" />
            </SkeletonRow>
          ))}
        </div>
      );
    case "questions":
      return (
        <>
          <SkeletonVersionLine>
            <Bar $width="calc(var(--space-8) * 2.5)" />
          </SkeletonVersionLine>
          {[4, 3, 0].map((options, i) => (
            <SkeletonCard key={i}>
              <SkeletonInputRow>
                <SkeletonInput />
                <SkeletonInput />
              </SkeletonInputRow>
              {Array.from({ length: options }, (_, j) => (
                <SkeletonOption key={j}>
                  <Bar $width={["60%", "48%", "66%", "40%"][j]} />
                </SkeletonOption>
              ))}
            </SkeletonCard>
          ))}
        </>
      );
  }
}

/** The first load of a tab: placeholders in its shape, one hidden status, and a calm line when it's slow. */
function TabLoading({ label, kind, takingLonger }: { label: string; kind: SkeletonKind; takingLonger: boolean }) {
  return (
    <Skeleton aria-busy="true">
      <VisuallyHidden role="status">{takingLonger ? STILL_LOADING : label}</VisuallyHidden>
      {takingLonger && <StillLoading aria-hidden="true">{STILL_LOADING}</StillLoading>}
      {/* Answers' question cards sit further apart, as the tab draws them. */}
      <Skeleton aria-hidden="true" $gap={kind === "answers" ? "var(--space-6)" : undefined}>
        <SkeletonShape kind={kind} />
      </Skeleton>
    </Skeleton>
  );
}

function TabFailed({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <div role="alert">
      <EmptyState
        icon={CircleAlert}
        title={title}
        description={`If it keeps happening, email ${BSF_SUPPORT_EMAIL}`}
        action={
          <Button
            type="button"
            $variant="outline"
            $size="sm"
            onClick={(event) => {
              // The button goes while the tab loads again: focus waits on the tab (or the editor) instead of falling to the page.
              (event.currentTarget.closest('[tabindex="-1"]') as HTMLElement | null)?.focus({ preventScroll: true });
              onRetry();
            }}
          >
            <Icon icon={RotateCw} size={16} />
            Try again
          </Button>
        }
      />
    </div>
  );
}

/* ---------- The page ---------- */

const Panel = styled(TabsContent)`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  /* The kit pads a tab panel by --space-5; under tabs that sit right on the content, one step is enough. */
  padding-top: var(--space-4);

  &[aria-busy="true"] > *:not(:first-child) {
    opacity: 0.6;
  }
`;

/* The full-screen editor never scrolls sideways: anything painted past its edges (the Publish bar's backdrop) is cut off
   there. Clip, so the user can't scroll it sideways; the sticky bar keeps working. */
const EditorDialog = styled(DialogContent)`
  &&& {
    overflow-x: clip;
  }
`;

/* The editor keeps a readable width in the middle of the full-screen dialog. */
const Editor = styled.div`
  width: 100%;
  /* The editor's own width (its form column), centred on the screen. */
  max-width: var(--flow-width);
  margin: 0 auto;
  padding-top: var(--space-5);

  /* Narrow: the title row centres on the corner back arrow (12px from the top, 32px tall). */
  @media (max-width: 767px) {
    padding-top: var(--space-1);
  }
`;

/* The back arrow sits in the screen's top-left corner, where the close button would be, and stays put while the
   editor scrolls (above its sticky Publish bar). */
const TitleRow = styled.div`
  display: flex;
  align-items: center;
  min-height: var(--space-7);
  margin-bottom: var(--space-4);

  /* The title's own bottom margin moves to the row, so the title and the arrow share one centre line. */
  & > h2 {
    margin: 0;
  }

`;

const BackButton = styled.div`
  position: fixed;
  top: var(--space-3);
  left: var(--space-3);
  z-index: calc(var(--z-modal) + 1);
  border-radius: var(--radius-md);
  background: var(--color-bg);

  /* Narrow: it sits at the start of the title row and scrolls away with it, so it never covers the sticky bar. */
  @media (max-width: 767px) {
    position: static;
    margin: 0 var(--space-2) 0 calc(var(--space-2) * -1);
  }
`;

const QuestionsPanel = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);

  &[aria-busy="true"] > * {
    opacity: 0.6;
  }
`;

const isEmptyAnswers = (data: AnswersInsights) => data.headline.started === 0 && data.questions.every((q) => q.health.reached === 0);
const isEmptySends = (data: SendsInsights) => data.total.sent === 0;

/* Download spreadsheet: the full button on wide screens; on a phone an icon button beside Edit questions, so both fit one row. */
const WideOnly = styled.span`
  display: contents;

  @media (max-width: 767px) {
    display: none;
  }
`;

const NarrowOnly = styled.span`
  display: none;

  @media (max-width: 767px) {
    display: contents;
  }
`;

/* Square, like the member directory's header icon buttons. */
const IconButton = styled(Button)`
  aspect-ratio: 1;
  padding: 0;
`;

const DOWNLOAD_LABEL = "Download spreadsheet";
/** The header's Edit questions button, where focus goes back when the editor closes. */
const EDIT_QUESTIONS_ID = "community-survey-edit-questions";

/** Scrolls `el`'s top into view when it's above the screen (a new page of responses starts at its top). */
function scrollTopIntoView(el: HTMLElement | null) {
  if (!el || el.getBoundingClientRect().top >= 0) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
}

export function CommunitySurveyPage({
  view: given,
  tags,
  filterSupport = "all",
  latestVersion,
  answeredVersion,
  answers,
  sends,
  questions,
  responses,
  responsesTotal,
  loading = false,
  takingLonger = false,
  onDownload,
  onRetry,
}: CommunitySurveyPageProps) {
  const router = useRouter();
  const { view: address, set, pending } = useSurveyView();
  // A version newer than the newest published (an old or hand-edited link) means the newest: no filter on.
  const view = normaliseView(supportedView(given, filterSupport), latestVersion);
  const retry = onRetry ?? (() => router.refresh());
  const filtered = isFiltered(view);
  const clear = () => set(CLEARED_FILTERS);
  const nothingPublished = latestVersion === 0;
  const editQuestions = () => set({ tab: "questions" }, "push");

  /* Leaving the editor with unpublished changes asks first: the back arrow and Escape (the dialog closing), and
     browser Back. Closing the browser tab doesn't ask. */
  const [changed, setChanged] = React.useState(false);
  const [askDiscard, setAskDiscard] = React.useState(false);
  // Browser Back has already changed the address: the editor stays open, edits and all, until they choose.
  const [held, setHeld] = React.useState(false);
  // Set while the editor closes on purpose (no changes, or Discard), so that isn't taken for Back.
  const [closing, setClosing] = React.useState(false);
  const inEditor = address.tab === "questions";
  const editing = inEditor || held;
  // The editor as it was last given, kept so it can stay on screen while Back is held.
  const [lastQuestions, setLastQuestions] = React.useState(questions);
  if (view.tab === "questions" && questions !== undefined && questions !== lastQuestions) setLastQuestions(questions);
  const [wasInEditor, setWasInEditor] = React.useState(inEditor);
  if (wasInEditor !== inEditor) {
    setWasInEditor(inEditor);
    if (!inEditor && changed && !closing) {
      setHeld(true);
      setAskDiscard(true);
    }
    if (!inEditor) setClosing(false);
    if (inEditor) setHeld(false);
  }
  const editorHref = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (inEditor) editorHref.current = window.location.href;
  }, [inEditor, address]);
  // Back while held: put the editor's address back, so Back again (or Discard) leaves for real.
  React.useEffect(() => {
    if (held && !inEditor && editorHref.current) router.push(editorHref.current, { scroll: false });
  }, [held, inEditor, router]);
  const closeEditor = () => {
    setAskDiscard(false);
    setChanged(false);
    setHeld(false);
    setClosing(true);
    set({ tab: "answers" });
  };
  const requestClose = () => (changed ? setAskDiscard(true) : closeEditor());

  // A new page of responses starts at the top of the list; focus stays on the pager.
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const lastPage = React.useRef(address.page);
  React.useEffect(() => {
    if (lastPage.current === address.page) return;
    lastPage.current = address.page;
    if (address.tab === "responses") scrollTopIntoView(panelRef.current);
  }, [address.page, address.tab]);

  function tab() {
    const published = (
      <EmptyState
        icon={ClipboardList}
        title="Nothing published yet"
        description="Publish your questions to start collecting answers"
        action={
          <Button type="button" $variant="outline" onClick={editQuestions}>
            <Icon icon={Pencil} size={16} />
            Edit questions
          </Button>
        }
      />
    );
    const noMatch = (title: string) => (
      <EmptyState
        icon={FunnelX}
        title={title}
        description="Clear a filter to see more"
        action={
          <Button type="button" $variant="outline" onClick={clear}>
            Clear filters
          </Button>
        }
      />
    );
    const loadingTab = (label: string, kind: SkeletonKind) => <TabLoading label={label} kind={kind} takingLonger={takingLonger} />;
    switch (view.tab) {
      case "answers":
        if (loading) return loadingTab("Loading answers", "answers");
        if (answers === undefined) return null;
        if (hasFailed(answers)) return <TabFailed title="Couldn’t load answers" onRetry={retry} />;
        if (isEmptyAnswers(answers)) {
          if (nothingPublished) return published;
          if (filtered) return noMatch("No answers match these filters");
          if (answeredVersion !== undefined && view.version === null)
            return (
              <EmptyState
                icon={ClipboardList}
                title={`No answers to version ${latestVersion} yet`}
                description={`Version ${answeredVersion} has answers`}
                action={
                  <Button type="button" $variant="secondary" onClick={() => set({ version: answeredVersion })}>
                    View version {answeredVersion}
                  </Button>
                }
              />
            );
          return <EmptyState icon={ClipboardList} title="No answers yet" description="Answers show here once people start the survey" />;
        }
        return <AnswersTab data={answers} view={view} />;
      case "sends":
        if (loading) return loadingTab("Loading sends", "sends");
        if (sends === undefined) return null;
        if (hasFailed(sends)) return <TabFailed title="Couldn’t load sends" onRetry={retry} />;
        if (isEmptySends(sends)) {
          if (nothingPublished) return published;
          return filtered ? (
            noMatch("No sends match these filters")
          ) : (
            <EmptyState icon={Send} title="Nothing sent yet" description="Sends show here once an automatic email with the Community survey link goes out" />
          );
        }
        return <SendsTab data={sends} />;
      case "questions":
        if (loading) return loadingTab("Loading questions", "questions");
        return hasFailed(questions) ? <TabFailed title="Couldn’t load questions" onRetry={retry} /> : questions;
      case "responses":
        if (loading) return loadingTab("Loading responses", "responses");
        return hasFailed(responses) ? <TabFailed title="Couldn’t load responses" onRetry={retry} /> : responses;
    }
  }

  // Nothing to download while the tab is loading, failed or empty.
  const canDownload =
    !loading &&
    (view.tab === "answers"
      ? answers !== undefined && !hasFailed(answers) && !isEmptyAnswers(answers)
      : view.tab === "sends"
        ? sends !== undefined && !hasFailed(sends) && !isEmptySends(sends)
        : view.tab === "responses" && responses !== undefined && !hasFailed(responses) && (responsesTotal ?? 0) > 0);
  // The editor's content, told when its questions differ from what's published. Kept while Back is held, so edits stay.
  let editorContent: React.ReactNode = null;
  if (inEditor && view.tab === "questions") {
    const content = tab();
    editorContent = React.isValidElement<{ onChangedChange?: (changed: boolean) => void }>(content)
      ? React.cloneElement(content, { onChangedChange: setChanged })
      : content;
  } else if (held && React.isValidElement<{ onChangedChange?: (changed: boolean) => void }>(lastQuestions)) {
    editorContent = React.cloneElement(lastQuestions, { onChangedChange: setChanged });
  }

  // Behind the editor the page shows Answers, so closing it lands somewhere real.
  const shownTab: SurveyTab = editing ? "answers" : address.tab;

  return (
    <ListPage>
      <ListPageHeader
        title="Community survey"
        actions={
          <>
            {onDownload && canDownload && (
              <>
                <WideOnly>
                  <Button type="button" $variant="outline" onClick={() => onDownload(address)}>
                    <Icon icon={Download} size={16} />
                    {DOWNLOAD_LABEL}
                  </Button>
                </WideOnly>
                <NarrowOnly>
                  <Tooltip content={DOWNLOAD_LABEL} pinOnClick={false}>
                    <IconButton type="button" $variant="outline" aria-label={DOWNLOAD_LABEL} onClick={() => onDownload(address)}>
                      <Icon icon={Download} size={16} />
                    </IconButton>
                  </Tooltip>
                </NarrowOnly>
              </>
            )}
            <Button id={EDIT_QUESTIONS_ID} type="button" $variant="secondary" onClick={editQuestions}>
              <Icon icon={Pencil} size={16} />
              Edit questions
            </Button>
          </>
        }
      />
      <Tabs value={shownTab} onValueChange={(next) => set({ tab: next as SurveyTab })} activationMode="manual">
        <TabsList aria-label="Community survey" loading={pending} loadingLabel={pending && !editing ? `Loading ${TAB_LABEL[address.tab]}` : undefined}>
          {INSIGHT_TABS.map((t) => (
            <TabsTrigger key={t} value={t}>
              {TAB_LABEL[t]}
            </TabsTrigger>
          ))}
        </TabsList>
        {/* The tab you asked for is selected at once; the old content stays until the new one arrives. */}
        {/* Not a tab stop itself: its filters and charts are, so Tab goes straight to them. */}
        <Panel ref={panelRef} value={shownTab} tabIndex={-1} aria-busy={(pending && !editing) || undefined}>
          {/* Before the first publish there's nothing to filter. */}
          {FILTERED_TABS.includes(view.tab) && !nothingPublished && (
            <SurveyFilters view={view} tags={tags} support={filterSupport} latestVersion={latestVersion} onChange={(patch) => set(patch)} />
          )}
          {!editing && tab()}
        </Panel>
      </Tabs>
      <Dialog open={editing} onOpenChange={(open) => !open && requestClose()}>
        <EditorDialog
          size="full"
          showClose={false}
          aria-describedby={undefined}
          tabIndex={-1}
          onOpenAutoFocus={(event) => {
            // The editor opens focused on itself, not on its first button.
            event.preventDefault();
            (event.currentTarget as HTMLElement | null)?.focus();
          }}
          onCloseAutoFocus={(event) => {
            // Opened by a button that only changes the address, so Radix has no trigger to return to: back to Edit questions.
            event.preventDefault();
            document.getElementById(EDIT_QUESTIONS_ID)?.focus();
          }}
        >
          <Editor>
            <TitleRow>
              <BackButton>
                <DialogClose asChild>
                  <Button type="button" $variant="ghost" $size="sm" aria-label="Back to Community survey">
                    <Icon icon={ArrowLeft} size={16} />
                  </Button>
                </DialogClose>
              </BackButton>
              <DialogTitle>Questions</DialogTitle>
            </TitleRow>
            <QuestionsPanel aria-busy={(pending && editing) || undefined}>{editorContent}</QuestionsPanel>
          </Editor>
        </EditorDialog>
      </Dialog>
      <DiscardDialog open={askDiscard} onOpenChange={setAskDiscard} onDiscard={closeEditor} />
    </ListPage>
  );
}
