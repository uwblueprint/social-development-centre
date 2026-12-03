"use client";

/*
 * Every state the Community survey can be in, declared for the State lab (docs/design/state-lab.md).
 * The lab only sets flags; this file turns them into demo data for each tab and the question editor.
 * DemoSurvey wires the action states (saving, failing writes, the download) into the page.
 *
 * Where each comes from:
 * - Each tab is its own request (answers, sends, responses, the editor's draft): each can fail on its own.
 * - Percentages and averages are null under MIN_GROUP people (model.ts `rate`, enforced in the database).
 * - A send's funnel starts at sent with nothing opened; a question added in the newest version has no one reached yet.
 * - A tag in a link can have been deleted since; nobody has it any more, so the filters match no one.
 * - Responses keep their row when the person is deleted (person_id null, name and email gone).
 * - Before the first publish there's no published version (EditorData.published null), so the editor starts with no questions.
 * - The editor saves nothing until Publish (closing it drops unpublished edits), so publishing is its one write; it can be slow or fail.
 */
import * as React from "react";
import {
  MIN_GROUP,
  rate,
  type AnswersInsights,
  type EditorData,
  type Funnel,
  type QuestionInsight,
  type ResponsesData,
  type SendsInsights,
  type SurveyInsightFilters,
} from "@/features/community-survey/model";
import { filterDemoAnswers, filterDemoSends } from "@/features/community-survey/demo/insights";
import { demoEditor, withLongEditorText, withManyQuestions } from "@/features/community-survey/demo/questions";
import { allDemoResponses, demoResponses } from "@/features/community-survey/demo/responses";
import { responseFilters, type SurveyView } from "@/features/community-survey/url";
import { useLabLoad, useStateLab } from "@/app/design/_state-lab/useStateLab";

export const SURVEY_LAB = {
  data: [
    { id: "answers-failed", label: "Couldn't load answers", description: "The answers query fails. The tab says so and offers Try again; the other tabs work." },
    { id: "responses-failed", label: "Couldn't load responses", description: "The responses query fails. The tab says so and offers Try again; the other tabs work." },
    { id: "sends-failed", label: "Couldn't load sends", description: "The sends query fails. The tab says so and offers Try again; the other tabs work." },
    { id: "questions-failed", label: "Couldn't load questions", description: "Edit questions opens, but the draft fails to load. The dialog says so and offers Try again." },
    { id: "filtered-empty", label: "Nothing in this filter", description: "Other views have answers; this version, period and set of filters has none. Every tab offers Clear filters." },
    { id: "deleted-tag", label: "Deleted tag in the link", description: "A link filters by a tag deleted since. The Tags button names it “A deleted tag” and nobody matches." },
    { id: "tiny-group", label: "Fewer than 5 people", description: `Every group is under ${MIN_GROUP} people: counts show, percentages and averages don't. A ranking with no averages says how many answers it has of the ${MIN_GROUP} needed.` },
    { id: "just-sent", label: "Nobody opened yet", description: "A send went out minutes ago: sent, but nothing opened, started or finished yet." },
    { id: "one-answer-leads", label: "One answer leads", description: "A one-choice question where almost everyone picked the same answer, and one answer nobody picked." },
    { id: "many-leave", label: "Many people stop here", description: "Most people who stopped stopped at one question. It carries the warning flag." },
    { id: "two-option-ranking", label: "Ranking with 2 options", description: "The ranking question has only two topics to put in order." },
    { id: "question-unanswered", label: "A question nobody reached", description: "A question new in this version that no one has reached yet: 0 of 0, no answers." },
    { id: "nothing-published", label: "Nothing published yet", description: "No version exists: nothing to send or answer. The editor shows “Not published yet”, the usual welcome letter and no questions, and offers adding one; publishing says to add one first." },
  ],
  actions: [
    { id: "publish-failed", label: "Couldn't publish", description: "Publish fails. The editor keeps the edits and says so above the questions, with Try again." },
    { id: "download-failed", label: "Couldn't download", description: "Download spreadsheet fails. A toast says so with Try again." },
  ],
  notApplicable: [
    // App-wide, handled by the admin shell and kit, not designed per page.
    "notFound",
    "noPermission",
    "sessionExpired",
    "offline",
    "reconnecting",
    "readOnly",
    "rateLimited",
    "actionDenied",
    // Each tab's own failure and emptiness are the lab's tab states above.
    "sectionFailed",
    "sectionEmpty",
    // The numbers are counted live from the responses: nothing syncs, so nothing goes stale.
    "staleData",
    // Undo in the editor is local; publishing has no undo, it asks first.
    "undoExpired",
    // The editor saves nothing until Publish, so its one failing write is "Couldn't publish".
    "saveFailed",
    // The draft is checked in the browser before publish (editorState.ts; an empty welcome letter or question says so
    // under its field); the server only repeats those checks.
    "validationError",
    // Two admins editing at once isn't designed yet: the last publish wins.
    "conflict",
  ],
} as const;

/** How long a Try again shows its loading state in the demo (ms). */
const RETRY_FOR = 800;

export function useSurveyLab() {
  const lab = useStateLab(SURVEY_LAB);
  const load = useLabLoad(lab);
  const [retrying, setRetrying] = React.useState(false);
  const timer = React.useRef<number | null>(null);
  React.useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );
  const retry = () => {
    setRetrying(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setRetrying(false), RETRY_FOR);
  };
  return {
    lab,
    loading: load.loading || retrying,
    takingLonger: load.takingLonger,
    retry,
    /** Nothing exists yet. */
    nothingPublished: lab.is("nothing-published"),
    /** The filters match no one: filtered to nothing, or a tag that no longer exists. */
    noMatch: lab.is("filtered-empty") || lab.is("deleted-tag"),
  };
}
export type SurveyLab = ReturnType<typeof useSurveyLab>;

/** A tag id no tag has any more. */
export const DELETED_TAG_ID = "tag-deleted-in-october";

/**
 * The view the demo draws: the address, plus what a lab state needs that the address doesn't have yet
 * ("Nothing in this filter" needs a filter on; "Deleted tag in the link" needs that tag in the link).
 */
export function labView(view: SurveyView, sl: SurveyLab, fallbackTag: string, filtered: boolean): SurveyView {
  let shown = view;
  if (sl.lab.is("deleted-tag") && !shown.tags.includes(DELETED_TAG_ID)) shown = { ...shown, tags: [...shown.tags, DELETED_TAG_ID] };
  if (sl.lab.is("filtered-empty") && !filtered) shown = { ...shown, tags: [fallbackTag] };
  return shown;
}

/* ---------- Answers ---------- */

const LONG_PROMPT =
  "Thinking about everything SDC has done with neighbours, tenants, community groups and local councils across Kitchener, Waterloo, Cambridge and the townships over the last year, what would make being part of SDC useful or meaningful to you?";
const LONG_CHOICE =
  "Receive invitations to occasional workshops, discussions, panels, listening sessions or other community events held in the evenings or on weekends across the region";
const LONG_WORD = "Maximilian-Alexander Featherstonehaugh-Worthington";
/** "Fewer than 5 people": keeps about a quarter of the responses and sends in view (at least one), always under 5. */
const TINY = 0.25;
/** Wide counts: the demo world's numbers times 350. */
const MANY = 350;

function longAnswers(data: AnswersInsights): AnswersInsights {
  return {
    ...data,
    questions: data.questions.map((item, i) => ({
      ...item,
      question: i === 1 ? { ...item.question, prompt: LONG_PROMPT } : item.question,
      choices: item.choices?.map((c, j) => (j === 0 ? { ...c, label: LONG_CHOICE } : c)),
      ranks: item.ranks?.map((r, j) => (j === 0 ? { ...r, label: LONG_CHOICE } : r)),
      texts: item.texts?.map((t, j) => (j === 0 ? { ...t, personName: LONG_WORD, text: `${t.text} ${t.text} ${LONG_WORD.repeat(3)}` } : t)),
    })),
  };
}

const times = (n: number, by: number) => n * by;

function manyAnswers(data: AnswersInsights): AnswersInsights {
  const { headline } = data;
  return {
    headline: { ...headline, started: times(headline.started, MANY), finished: times(headline.finished, MANY) },
    questions: data.questions.map((item) => ({
      ...item,
      health: {
        ...item.health,
        reached: times(item.health.reached, MANY),
        answered: times(item.health.answered, MANY),
        skipped: times(item.health.skipped, MANY),
        leftHere: times(item.health.leftHere, MANY),
      },
      choices: item.choices?.map((c) => ({ ...c, count: times(c.count, MANY) })),
      ranks: item.ranks?.map((r) => ({ ...r, rankedBy: times(r.rankedBy, MANY), positions: r.positions?.map((p) => times(p, MANY)) })),
    })),
  };
}

/** Exactly one person answered everything, picking the first answer each time. */
function onePerson(data: AnswersInsights): AnswersInsights {
  return {
    headline: { completionRate: null, previousRate: null, started: 1, finished: 1 },
    questions: data.questions.map((item) => ({
      ...item,
      health: { reached: 1, answered: 1, skipped: 0, leftHere: 0, medianSeconds: null },
      choices: item.choices?.map((c, i) => ({ ...c, count: i === 0 ? 1 : 0 })),
      ranks: item.ranks?.map((r, i) => ({ ...r, rankedBy: 1, averageRank: null, positions: r.positions?.map((_, p) => (p === i ? 1 : 0)) })),
      texts: item.texts?.slice(0, 1),
    })),
  };
}

/** A deleted person's answers keep their text but lose the name; a removed choice keeps its count. */
function partialAnswers(data: AnswersInsights): AnswersInsights {
  return {
    ...data,
    questions: data.questions.map((item) => ({
      ...item,
      texts: item.texts?.map((t, j) => (j === 0 ? { ...t, personName: "" } : t)),
    })),
  };
}

function editQuestion(data: AnswersInsights, id: string, edit: (item: QuestionInsight) => QuestionInsight): AnswersInsights {
  return { ...data, questions: data.questions.map((item) => (item.question.id === id ? edit(item) : item)) };
}

/** "How often": nearly everyone says once a month, nobody says only for big news. */
function oneAnswerLeads(data: AnswersInsights) {
  return editQuestion(data, "frequency", (item) => {
    const answered = item.health.answered;
    const few = Math.min(answered, Math.max(1, Math.round(answered * 0.03)));
    return {
      ...item,
      choices: item.choices?.map((c) => ({ ...c, count: c.choiceId === "monthly" ? answered - few : c.choiceId === "quarterly" ? few : 0 })),
    };
  });
}

/** The ranking question with only its first two topics. */
function twoOptionRanking(data: AnswersInsights) {
  return editQuestion(data, "topics", (item) => {
    const n = item.health.answered;
    const top = Math.round(n * 0.6);
    const ranks = (item.ranks ?? []).slice(0, 2);
    return {
      ...item,
      question: { ...item.question, choices: item.question.choices.slice(0, 2), allowOther: false },
      ranks: ranks.map((r, i) => {
        const first = i === 0 ? top : n - top;
        return { ...r, retired: false, rankedBy: n, averageRank: n >= MIN_GROUP ? (i === 0 ? 1.4 : 1.6) : null, positions: [first, n - first] };
      }),
    };
  });
}

/** Of the people who stopped, most stopped at "What would make being part of SDC useful…". */
function manyLeave(data: AnswersInsights): AnswersInsights {
  const { headline } = data;
  const unfinished = Math.max(12, headline.started - headline.finished);
  const leftHere = Math.round(unfinished * 0.7);
  const next = editQuestion(data, "hopes", (item) => ({
    ...item,
    health: { ...item.health, reached: item.health.reached + leftHere, leftHere },
  }));
  const started = headline.finished + unfinished;
  return { ...next, headline: { ...headline, started, completionRate: rate(headline.finished, started) } };
}

/** "What is one thing SDC should do next?" is new in this version and nobody has got to it. */
function questionUnanswered(data: AnswersInsights) {
  return editQuestion(data, "next", (item) => ({
    ...item,
    health: { reached: 0, answered: 0, skipped: 0, leftHere: 0, medianSeconds: null },
    texts: [],
  }));
}

/** The answers each data state stands for. The real page gets these shapes from the backend. */
export function labAnswers(filters: SurveyInsightFilters, sl: SurveyLab): AnswersInsights {
  const { lab } = sl;
  if (lab.empty || sl.noMatch || sl.nothingPublished || lab.is("just-sent")) return filterDemoAnswers(filters, 0);
  let data = filterDemoAnswers(filters, lab.is("tiny-group") ? TINY : 1);
  if (lab.is("one-answer-leads")) data = oneAnswerLeads(data);
  if (lab.is("many-leave")) data = manyLeave(data);
  if (lab.is("two-option-ranking")) data = twoOptionRanking(data);
  if (lab.is("question-unanswered")) data = questionUnanswered(data);
  if (lab.singleItem) data = onePerson(data);
  else if (lab.manyItems) data = manyAnswers(data);
  if (lab.partialData) data = partialAnswers(data);
  return lab.longText ? longAnswers(data) : data;
}

/* ---------- Sends ---------- */

const scaleFunnel = <T extends Funnel>(f: T, by: number): T => ({ ...f, sent: f.sent * by, opened: f.opened * by, started: f.started * by, finished: f.finished * by });
const sentOnly = <T extends Funnel>(f: T): T => ({ ...f, opened: 0, started: 0, finished: 0 });

export function labSends(filters: SurveyInsightFilters, sl: SurveyLab): SendsInsights {
  const { lab } = sl;
  if (lab.empty || sl.noMatch || sl.nothingPublished) return filterDemoSends(filters, 0);
  const data = filterDemoSends(filters, lab.is("tiny-group") ? TINY : 1);
  if (lab.is("just-sent")) {
    // One send, minutes old: everyone in it is in their first month or so, and nobody has opened it.
    const total = sentOnly(data.total);
    return { ...data, total, byTenure: data.byTenure.map(sentOnly) };
  }
  if (lab.singleItem) {
    const one: Funnel = { sent: 1, opened: 1, started: 1, finished: 1 };
    const none: Funnel = { sent: 0, opened: 0, started: 0, finished: 0 };
    return { ...data, total: one, byTenure: data.byTenure.map((b, i) => ({ ...b, ...(i === 0 ? one : none) })) };
  }
  if (lab.manyItems) return { ...data, total: scaleFunnel(data.total, MANY), byTenure: data.byTenure.map((b) => scaleFunnel(b, MANY)) };
  return data;
}

/* ---------- Responses ---------- */

const NO_RESPONSES: ResponsesData = { rows: [], total: 0, selected: null };
/** About how many responses "Many items" shows: more than ten pages. */
const MANY_RESPONSES = 1240;
const COPY = "~";

export function labResponses(view: SurveyView, sl: SurveyLab, latestVersion: number): ResponsesData {
  const { lab } = sl;
  if (lab.empty || sl.noMatch || sl.nothingPublished || lab.is("just-sent")) return NO_RESPONSES;
  // A copied row's id is "<id>~<n>", so opening it shows the response it copies.
  const realId = view.response?.split(COPY)[0] ?? null;
  // No version in the address means the newest, as on the real page.
  const filters = { ...view, ...responseFilters(view, latestVersion) };
  const base = demoResponses(filters, realId);
  const selected = base.selected && view.response ? { ...base.selected, id: view.response } : null;
  let data: ResponsesData = { ...base, selected };

  const keep = lab.singleItem ? 1 : lab.is("tiny-group") ? 3 : null;
  if (keep !== null) {
    const rows = allDemoResponses(filters).slice(0, keep);
    data = { rows, total: rows.length, selected: selected && rows.some((r) => r.id === selected.id) ? selected : null };
  } else if (lab.manyItems) {
    const all = allDemoResponses(filters);
    const start = (Math.max(1, view.page) - 1) * 50;
    const rows = Array.from({ length: Math.max(0, Math.min(50, MANY_RESPONSES - start)) }, (_, i) => {
      const n = start + i;
      const row = all[n % all.length];
      return n < all.length ? row : { ...row, id: `${row.id}${COPY}${n}` };
    });
    data = { ...data, rows, total: all.length ? MANY_RESPONSES : 0 };
  }

  if (!data.rows.length) return data;
  // The second row's person was deleted (the first is the long one): the response stays, without a name or email.
  const gone = lab.partialData ? data.rows[Math.min(1, data.rows.length - 1)] : null;
  if (gone) {
    const blank = { personId: null, name: "", email: "" };
    data = { ...data, rows: data.rows.map((r) => (r.id === gone.id ? { ...r, ...blank } : r)), selected: data.selected?.id === gone.id ? { ...data.selected, ...blank } : data.selected };
  }
  if (lab.longText) {
    const long = { name: LONG_WORD, email: "maximilian.alexander.featherstonehaugh-worthington@example.com" };
    const row = data.rows[0];
    data = { ...data, rows: [{ ...row, ...long }, ...data.rows.slice(1)], selected: data.selected?.id === row.id ? { ...data.selected, ...long } : data.selected };
  }
  return data;
}

/* ---------- The editor ---------- */


export function labEditor(sl: SurveyLab): EditorData {
  let editor = demoEditor;
  if (sl.nothingPublished) {
    editor = { ...editor, draft: { ...editor.draft, basedOn: null }, published: null, health: {}, inProgress: 0 };
  }
  if (sl.lab.manyItems) editor = withManyQuestions(editor);
  if (sl.lab.longText) editor = withLongEditorText(editor);
  return editor;
}
