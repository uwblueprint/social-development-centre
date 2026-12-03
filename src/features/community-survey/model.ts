/**
 * The community survey: the questions SDC asks its people, again and again, by email.
 *
 * - Admins edit a draft and publish it as a new version. A version never changes after it's published.
 * - An automatic email with the "Community survey link" chip creates an invite per person when it sends.
 *   The invite is pinned to the version published at that moment, so a change on 11 Dec reaches only
 *   emails sent from 11 Dec on. `nth` is how many times that person has been sent the survey.
 * - Answers save one question at a time, so a response can be partial. Reopening the link resumes it.
 * - Old intake form submissions are version 1 responses with source "intake_form" and no invite.
 *
 * Every type here is shared by the database seams (queries.ts, actions.ts), the admin screens, the
 * public survey page and the demo data. Backend requirements: docs/backend/community-survey.md.
 */

export const QUESTION_TYPES = ["short_text", "long_text", "single_choice", "multi_choice", "ranking"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const CHOICE_TYPES: readonly QuestionType[] = ["single_choice", "multi_choice", "ranking"];
export const isChoiceType = (type: QuestionType) => CHOICE_TYPES.includes(type);

/** The "Other" choice on a question with `allowOther`. Reserved: no listed choice may use it. */
export const OTHER_CHOICE_ID = "other";

export interface Choice {
  /** Stable across versions. Relabelling keeps the id; removing a choice retires it. */
  id: string;
  label: string;
}

export interface Question {
  /** Stable across versions while the meaning holds. Changing the type makes a new question with a new id. */
  id: string;
  type: QuestionType;
  prompt: string;
  required: boolean;
  /** Choice types only. Empty for text questions. */
  choices: Choice[];
  /** Choice types only: an "Other" choice with a text box. */
  allowOther: boolean;
}

/** A published version: an immutable snapshot of the welcome letter and the questions, in order. */
export interface SurveyVersion {
  id: string;
  /** 1, 2, 3… Version 1 is the intake form as it was. */
  number: number;
  publishedAt: string;
  /** The welcome letter people read after opening the envelope, before the first question. Line breaks are kept. */
  intro: string;
  questions: Question[];
}

/** The welcome letter every version had before admins could write it. */
export const DEFAULT_INTRO = "A few questions about what matters to you. Your answers help SDC decide what to do next.";

/** The longest welcome letter the database takes. */
export const MAX_INTRO = 2000;

/** What the admin is editing. Null `basedOn` means nothing has been published yet. */
export interface SurveyDraft {
  intro: string;
  questions: Question[];
  basedOn: number | null;
  updatedAt: string;
}

/** An answer as stored. Choice answers hold ids; `labels` keeps the wording the person saw. */
export type AnswerValue =
  | { kind: "text"; text: string }
  | { kind: "choice"; choice: string | null; other?: string }
  | { kind: "choices"; choices: string[]; other?: string }
  | { kind: "rank"; ranked: string[]; other?: string };

export interface Answer {
  questionId: string;
  /** Null when the person skipped an optional question. */
  value: AnswerValue | null;
  /** Choice id to the label as it was when they answered. */
  labels: Record<string, string>;
  answeredAt: string;
}

export type ResponseSource = "email" | "intake_form";

export interface ResponseSummary {
  id: string;
  personId: string | null;
  name: string;
  email: string;
  source: ResponseSource;
  versionNumber: number;
  /** Which time this person was sent the survey. Null for intake form responses. */
  nth: number | null;
  /** The automatic email that carried the link. */
  emailName: string | null;
  sentAt: string | null;
  startedAt: string;
  lastActivityAt: string;
  completedAt: string | null;
  answeredCount: number;
  questionCount: number;
  /** The last question they saw, for an unfinished response. 1-based. */
  stoppedAt: number | null;
}

export interface ResponseDetail extends ResponseSummary {
  /** The questions of the version they were sent, in order. */
  questions: Question[];
  answers: Answer[];
}

/* ---------- Insights ---------- */

/** Below this many people, percentages are hidden: one person would swing them. Enforced in the database too. */
export const MIN_GROUP = 5;

export const PERIODS = ["30d", "90d", "12m", "all"] as const;
export type Period = (typeof PERIODS)[number];
export const DEFAULT_PERIOD: Period = "all";

export interface InsightFilters {
  period: Period;
  /** Version number, or null for every version. */
  version: number | null;
  /** Tag id, or null for everyone. */
  tag: string | null;
}

/* ---------- Who answered: the member directory's filters ---------- */

/** "any": has at least one of the chosen tags. "all": has every one of them. */
export const TAG_MODES = ["any", "all"] as const;
export type TagMode = (typeof TAG_MODES)[number];

/** Where someone stands. Someone who cancelled counts as cancelled, whether or not they were subscribed. */
export const MEMBERSHIPS = ["subscribed", "unsubscribed", "cancelled"] as const;
export type Membership = (typeof MEMBERSHIPS)[number];
/** Subscribed people only, as in People. Ticking nothing also means this. */
export const DEFAULT_MEMBERSHIP: readonly Membership[] = ["subscribed"];

/** Before / After / Between one or two ISO dates (YYYY-MM-DD); "" means not set. Same shape as the kit's DateRule. */
export interface JoinedRule {
  op: "before" | "after" | "between";
  from: string;
  to: string;
}
export const NO_JOINED: JoinedRule = { op: "between", from: "", to: "" };

/**
 * The people the numbers are about, filtered the way People filters them. The intake filters hold the intake
 * form's choice ids (src/features/intake/copy.ts) and match anyone with any of them.
 */
export interface PersonFilters {
  tags: string[];
  tagMode: TagMode;
  /** People who have none of these tags. */
  notTags: string[];
  joined: JoinedRule;
  membership: Membership[];
  interests: string[];
  ways: string[];
  location: string[];
  availability: string[];
}

export const NO_PERSON_FILTERS: PersonFilters = {
  tags: [],
  tagMode: "any",
  notTags: [],
  joined: NO_JOINED,
  membership: [...DEFAULT_MEMBERSHIP],
  interests: [],
  ways: [],
  location: [],
  availability: [],
};

/** True when the membership filter is still the default view. */
export const isDefaultMembership = (v: readonly Membership[]) =>
  !v.length || (v.length === DEFAULT_MEMBERSHIP.length && DEFAULT_MEMBERSHIP.every((x) => v.includes(x)));

/** What the insight seams get: the RPCs' own filters (tag is the first chosen tag), plus everything People filters by. */
export type SurveyInsightFilters = InsightFilters & PersonFilters;

/** Ticker style: one big number, how it moved, one line. */
export interface Headline {
  /** Finished ÷ started links in the period. Null when there are fewer than MIN_GROUP. */
  completionRate: number | null;
  /** The same rate for the period before, for the change. Null when there's nothing to compare. */
  previousRate: number | null;
  started: number;
  finished: number;
}

export interface QuestionHealth {
  /** People who saw the question. */
  reached: number;
  answered: number;
  /** Optional questions only. */
  skipped: number;
  /** Unfinished responses whose last seen question was this one. */
  leftHere: number;
  /** Median seconds on the question. Null under MIN_GROUP. */
  medianSeconds: number | null;
}

export interface ChoiceCount {
  choiceId: string;
  label: string;
  count: number;
  /** Not in the latest version. */
  retired: boolean;
}

export interface RankAverage {
  choiceId: string;
  label: string;
  /** 1 is top. Null when fewer than MIN_GROUP ranked it. */
  averageRank: number | null;
  rankedBy: number;
  /** How many people put it 1st, 2nd, 3rd…: index 0 is 1st. Missing until the query returns it. */
  positions?: number[];
  retired: boolean;
}

export interface TextAnswer {
  responseId: string;
  personName: string;
  text: string;
  answeredAt: string;
}

export interface QuestionInsight {
  question: Question;
  /** Versions this question appears in. */
  versions: number[];
  health: QuestionHealth;
  choices?: ChoiceCount[];
  ranks?: RankAverage[];
  /** Free text, and the text typed into "Other". Newest first. */
  texts?: TextAnswer[];
}

export interface AnswersInsights {
  headline: Headline;
  questions: QuestionInsight[];
}

/** sent → opened the link → answered one question → finished. */
export interface Funnel {
  sent: number;
  opened: number;
  started: number;
  finished: number;
}

export interface SendInsight extends Funnel {
  /** The automatic email and the day it went out. */
  id: string;
  emailName: string;
  sentOn: string;
  versionNumber: number;
}

export interface NthInsight extends Funnel {
  nth: number;
}

export interface TimingBucket extends Funnel {
  /** "Monday", "9 am", "First month"… */
  label: string;
}

export interface SendsInsights {
  total: Funnel;
  sends: SendInsight[];
  byNth: NthInsight[];
  byWeekday: TimingBucket[];
  byHour: TimingBucket[];
  byTenure: TimingBucket[];
}

/** For a drill-down from a number to the people behind it. */
export interface PersonRef {
  personId: string | null;
  responseId: string;
  name: string;
  email: string;
}

/* ---------- What each tab is given ---------- */

export const TABS = ["answers", "sends", "questions", "responses"] as const;
export type SurveyTab = (typeof TABS)[number];
export const DEFAULT_TAB: SurveyTab = "answers";

export interface EditorData {
  draft: SurveyDraft;
  /** The latest published version. Null before the first publish. */
  published: SurveyVersion | null;
  /** By question id, across every version the question was in. */
  health: Record<string, QuestionHealth>;
  /** Links sent but not finished, still open: they keep the version they were sent. */
  inProgress: number;
}

/**
 * The editor's writes. The real page passes the server actions in actions.ts; the design screen passes
 * versions that change demo data, so the same component runs on both.
 */
export interface EditorActions {
  saveDraft: (questions: Question[], intro: string) => Promise<ActionResult<{ updatedAt: string }>>;
  discardDraft: () => Promise<ActionResult>;
  publish: () => Promise<ActionResult<{ versionNumber: number }>>;
}

/** Same shape as ActionState in src/lib/forms.ts, without the idle state. */
export type ActionResult<Data = undefined> = { status: "success"; data?: Data; message?: string } | { status: "error"; message: string };

export const RESPONSE_STATUSES = ["finished", "unfinished"] as const;
export type ResponseStatus = (typeof RESPONSE_STATUSES)[number];

export interface ResponseFilters extends InsightFilters {
  status: ResponseStatus | null;
  /** Drill-down from the Answers tab: people who gave `choice` to `question`, or answered `question` at all. */
  question: string | null;
  choice: string | null;
  /** Unfinished responses that stopped at this question. */
  leftAt: string | null;
  nth: number | null;
  page: number;
}

export const RESPONSES_PAGE_SIZE = 50;

export interface ResponsesData {
  rows: ResponseSummary[];
  total: number;
  /** The open response (?response=id), or null. */
  selected: ResponseDetail | null;
}

/* ---------- The public page ---------- */

export type InviteState =
  | { status: "open"; firstName: string | null; version: SurveyVersion; answers: Answer[] }
  | { status: "finished"; firstName: string | null }
  /** Older than the link lifetime, or the person left SDC. */
  | { status: "closed"; firstName: string | null }
  | { status: "not_found" };

/** How long a link works after it was sent. */
export const LINK_LIFETIME_DAYS = 60;

/* ---------- Helpers ---------- */

export function rate(part: number, whole: number): number | null {
  return whole >= MIN_GROUP ? part / whole : null;
}

/** The questions in `next` whose meaning changed from `prev`, so the editor can warn before publishing. */
export function breakingChanges(prev: Question[], next: Question[]) {
  const before = new Map(prev.map((q) => [q.id, q]));
  return next.flatMap((q) => {
    const old = before.get(q.id);
    if (!old) return [];
    const removed = old.choices.filter((c) => !q.choices.some((n) => n.id === c.id));
    return removed.length ? [{ questionId: q.id, removedChoices: removed }] : [];
  });
}
