import { locationChoices, OTHER, timeChoices, topicChoices, wayChoices } from "@/features/intake/copy";
import { DEFAULT_INTRO, type ActionResult, type Choice, type EditorActions, type EditorData, type Question, type QuestionHealth, type SurveyVersion } from "../model";

/*
 * The editor on demo data. Version 3 is the intake form's five questions, all optional, none with more than 8 choices.
 * The editor starts from the published version; there's no saved draft. Ids are readable here; the real ones are UUIDs.
 */

const choices = (list: Choice[]): Choice[] => list.filter((c) => c.id !== OTHER).map(({ id, label }) => ({ id, label }));

const publishedQuestions: Question[] = [
  {
    id: "q-topics",
    type: "ranking",
    prompt: "Which topics would you most like to see featured in SDC’s monthly member emails?",
    required: false,
    choices: choices(topicChoices),
    allowOther: true,
  },
  {
    id: "q-ways",
    type: "multi_choice",
    prompt: "How would you most like to connect with SDC?",
    required: false,
    choices: choices(wayChoices),
    allowOther: true,
  },
  { id: "q-location", type: "single_choice", prompt: "Where are you based?", required: false, choices: choices(locationChoices), allowOther: false },
  {
    id: "q-time",
    type: "single_choice",
    prompt:
      "If an opportunity becomes available for you to get involved (in an SDC campaign, event, focus group, etc.), how much time would usually feel manageable?",
    required: false,
    choices: choices(timeChoices),
    allowOther: false,
  },
  {
    id: "q-hopes",
    type: "long_text",
    prompt: "What would make being part of SDC useful or meaningful to you?",
    required: false,
    choices: [],
    allowOther: false,
  },
];

const publishedVersion: SurveyVersion = {
  id: "version-3",
  number: 3,
  publishedAt: "2026-11-04T15:00:00.000Z",
  intro: DEFAULT_INTRO,
  questions: publishedQuestions,
};

/** Many people stop at the ranking question; the rest hold steady. */
const health: Record<string, QuestionHealth> = {
  "q-topics": { reached: 120, answered: 82, skipped: 9, leftHere: 29, medianSeconds: 48 },
  "q-ways": { reached: 91, answered: 86, skipped: 4, leftHere: 1, medianSeconds: 21 },
  "q-location": { reached: 90, answered: 90, skipped: 0, leftHere: 0, medianSeconds: 6 },
  "q-time": { reached: 90, answered: 78, skipped: 10, leftHere: 2, medianSeconds: 14 },
  "q-hopes": { reached: 88, answered: 61, skipped: 27, leftHere: 0, medianSeconds: 52 },
};

export const demoEditor: EditorData = {
  draft: { intro: DEFAULT_INTRO, questions: structuredClone(publishedQuestions), basedOn: 3, updatedAt: "2026-11-24T18:20:00.000Z" },
  published: publishedVersion,
  health,
  inProgress: 18,
};

/* ---------- State lab variants of the editor's data ---------- */

const LONG = "Wolfeschlegelsteinhausenbergerdorff";

/** Applies a change to every question, in the published version and the draft alike. */
function mapQuestions(editor: EditorData, change: (q: Question, i: number) => Question): EditorData {
  return {
    ...editor,
    draft: { ...editor.draft, questions: editor.draft.questions.map(change) },
    published: editor.published && { ...editor.published, questions: editor.published.questions.map(change) },
  };
}

/**
 * State lab "Long text": the welcome letter runs to several lines, and every prompt and option runs long, with an
 * unbroken word, to see the one-line fields cut.
 */
export function withLongEditorText(editor: EditorData): EditorData {
  const intro = `${editor.draft.intro}
${`${LONG} `.repeat(20).trim()}`;
  const long = { ...editor, draft: { ...editor.draft, intro }, published: editor.published && { ...editor.published, intro } };
  return mapQuestions(long, (q) => ({
    ...q,
    prompt: `${q.prompt} ${LONG} ${LONG} and a little more to read`,
    choices: q.choices.map((c) => ({ ...c, label: `${c.label} ${LONG} ${LONG}` })),
  }));
}

/** How many questions the State lab "Many items" shows. */
export const MANY_QUESTIONS = 30;

/**
 * State lab "Many items": the five questions repeated to MANY_QUESTIONS, each copy with its own ids (so health,
 * focus and reordering stay per question) and numbered prompts. Health is copied to each copy.
 */
export function withManyQuestions(editor: EditorData, count = MANY_QUESTIONS): EditorData {
  const repeat = (list: Question[]) =>
    Array.from({ length: count }, (_, i) => {
      const q = list[i % list.length];
      const round = Math.floor(i / list.length);
      if (round === 0) return q;
      return {
        ...q,
        id: `${q.id}-${round + 1}`,
        prompt: `${q.prompt} (${round + 1})`,
        choices: q.choices.map((c) => ({ ...c, id: `${c.id}-${round + 1}` })),
      };
    });
  const health = Object.fromEntries(
    Array.from({ length: count }, (_, i) => {
      const base = publishedQuestions[i % publishedQuestions.length].id;
      const round = Math.floor(i / publishedQuestions.length);
      return [round === 0 ? base : `${base}-${round + 1}`, editor.health[base]] as const;
    }).filter(([, h]) => h),
  );
  return {
    ...editor,
    health,
    draft: { ...editor.draft, questions: repeat(editor.draft.questions) },
    published: editor.published && { ...editor.published, questions: repeat(editor.published.questions) },
  };
}

/** Switches for the State lab: each makes that write fail while it returns true. */
export interface DemoEditorFailures {
  save?: boolean;
  publish?: boolean;
  discard?: boolean;
  /** Every write takes about 5 seconds, to see it in flight. */
  slow?: boolean;
  /** State lab "Nothing published yet": no version exists, so the first publish makes version 1. */
  fresh?: boolean;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const SLOW_WRITE = 5000;

/** Writes that change a copy of the demo data in memory, with a short delay like a network. */
export function demoEditorActions(failing: () => DemoEditorFailures = () => ({})): EditorActions {
  let draft = structuredClone(demoEditor.draft.questions);
  let draftIntro = demoEditor.draft.intro;
  let published = structuredClone(publishedVersion);
  // Versions published from "Nothing published yet", numbered from 1 and kept apart from the demo's version 3.
  let freshCount = 0;

  const fail = (message: string): ActionResult<never> => ({ status: "error", message });

  return {
    async saveDraft(questions, intro) {
      await wait(failing().slow ? SLOW_WRITE : 400);
      if (failing().save) return fail("Check your connection and try again");
      draft = structuredClone(questions);
      draftIntro = intro;
      return { status: "success", data: { updatedAt: new Date().toISOString() } };
    },
    async discardDraft() {
      await wait(failing().slow ? SLOW_WRITE : 400);
      if (failing().discard) return fail("Check your connection and try again");
      draft = structuredClone(published.questions);
      draftIntro = published.intro;
      return { status: "success" };
    },
    async publish() {
      await wait(failing().slow ? SLOW_WRITE : 700);
      // A lost connection, as the real page sees one: the editor says it in its own words.
      if (failing().publish) throw new Error("Publish failed");
      if (failing().fresh) {
        freshCount += 1;
        return { status: "success", data: { versionNumber: freshCount } };
      }
      published = { id: `version-${published.number + 1}`, number: published.number + 1, publishedAt: new Date().toISOString(), intro: draftIntro, questions: structuredClone(draft) };
      return { status: "success", data: { versionNumber: published.number } };
    },
  };
}
