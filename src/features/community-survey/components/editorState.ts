import { AlignLeft, CircleDot, ListChecks, ListOrdered, Type, type LucideIcon } from "lucide-react";
import {
  MIN_GROUP,
  breakingChanges,
  isChoiceType,
  type Choice,
  type Question,
  type QuestionHealth,
  type QuestionType,
  type SurveyVersion,
} from "@/features/community-survey/model";

/* ---------- Types ---------- */

export const TYPE_OPTIONS: { value: QuestionType; label: string; /** "Change ‘X’ to ____" */ phrase: string; icon: LucideIcon }[] = [
  { value: "short_text", label: "Short answer", phrase: "short answer", icon: Type },
  { value: "long_text", label: "Paragraph", phrase: "paragraph", icon: AlignLeft },
  { value: "single_choice", label: "Multiple choice", phrase: "multiple choice", icon: CircleDot },
  { value: "multi_choice", label: "Checkboxes", phrase: "checkboxes", icon: ListChecks },
  { value: "ranking", label: "Ranking", phrase: "ranking", icon: ListOrdered },
];

const typeOption = (type: QuestionType) => TYPE_OPTIONS.find((o) => o.value === type) ?? TYPE_OPTIONS[0];
export const typeLabel = (type: QuestionType) => typeOption(type).label;
export const typePhrase = (type: QuestionType) => typeOption(type).phrase;

/* ---------- DOM ids, so errors and focus can find a field ---------- */

export const promptId = (questionId: string) => `q-${questionId}-prompt`;
export const choicesId = (questionId: string) => `q-${questionId}-choices`;
export const typeId = (questionId: string) => `q-${questionId}-type`;
export const choiceInputId = (questionId: string, choiceId: string) => `q-${questionId}-choice-${choiceId}`;
/** The dom id of an option's input: the first one carries the list's id (choicesId), so errors can focus it. */
export const choiceDomId = (questionId: string, choices: Choice[], index: number) =>
  index === 0 ? choicesId(questionId) : choiceInputId(questionId, choices[index].id);

/* ---------- Making and changing questions ---------- */

export const newId = () => crypto.randomUUID();

/** The most options a question can have; at this many, Add option goes away. */
export const MAX_CHOICES = 8;

export const newChoice = (label = ""): Choice => ({ id: newId(), label });

/** Every question is optional: `required` stays false. */
export function newQuestion(type: QuestionType): Question {
  return { id: newId(), type, prompt: "", required: false, choices: [], allowOther: false };
}

/** A copy that shares nothing with the original: new ids all round, so answers never mix. */
export function duplicateQuestion(question: Question): Question {
  return { ...question, id: newId(), choices: question.choices.map((c) => newChoice(c.label)) };
}

const normal = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Changes a question's type. A question already in the published version becomes a new question (new id) because
 * the old answers don't mean the same thing any more; the old one is retired when this is published.
 * Changing it back to the published type brings the old id back, so nothing is lost by trying.
 */
export function changeType(question: Question, type: QuestionType, published: SurveyVersion | null, draft: Question[]): Question {
  if (type === question.type) return question;
  // A text type keeps its options out of sight, so trying Short answer and coming back loses nothing.
  // They're dropped when it's published (toPublish).
  const choices = question.choices;
  const base = { ...question, type };

  const inPublished = published?.questions.find((p) => p.id === question.id);
  if (inPublished) return { ...base, id: newId(), choices: choices.map((c) => newChoice(c.label)) };

  // Already a new id from an earlier type change: find the question it replaced.
  const draftIds = new Set(draft.map((q) => q.id));
  const retired = published?.questions.find((p) => !draftIds.has(p.id) && p.type === type && normal(p.prompt) === normal(question.prompt));
  return retired ? { ...base, id: retired.id, choices: isChoiceType(type) ? retired.choices : choices, allowOther: isChoiceType(type) ? retired.allowOther : question.allowOther } : base;
}

/** What gets published: a text question carries no options, even ones kept while trying its type. */
export function toPublish(questions: Question[]): Question[] {
  return questions.map((q) => (isChoiceType(q.type) ? q : { ...q, choices: [], allowOther: false }));
}

export function sameQuestions(a: Question[], b: Question[]) {
  return JSON.stringify(toPublish(a)) === JSON.stringify(toPublish(b));
}

/* ---------- Checking ---------- */

export interface Issue {
  questionId: string;
  field: "prompt" | "choices";
  message: string;
}

export const issueKey = (issue: Pick<Issue, "questionId" | "field">) => `${issue.questionId}:${issue.field}`;

export function validate(questions: Question[]): Issue[] {
  return questions.flatMap((q) => {
    const issues: Issue[] = [];
    if (!q.prompt.trim()) issues.push({ questionId: q.id, field: "prompt", message: "Write the question" });
    if (isChoiceType(q.type)) {
      const labels = q.choices.map((c) => normal(c.label));
      const repeated = q.choices.find((c, i) => normal(c.label) && labels.indexOf(normal(c.label)) !== i);
      let message: string | null = null;
      if (q.choices.length < 2) message = "Add at least 2 options";
      else if (labels.some((l) => !l)) message = "Name every option or remove the empty ones";
      else if (repeated) message = `Two options are called “${repeated.label.trim()}”. Rename one`;
      if (message) issues.push({ questionId: q.id, field: "choices", message });
    }
    return issues;
  });
}

/* ---------- What publishing does ---------- */

export interface PublishImpact {
  /** Type changed: the question starts fresh in Answers. */
  restarted: { prompt: string; type: QuestionType }[];
  /** Choices taken away: past answers stay, new ones can't pick them. */
  removed: { prompt: string; labels: string[] }[];
  inProgress: number;
  /** A dialog is worth showing. */
  matters: boolean;
}

export function publishImpact(published: SurveyVersion | null, draft: Question[], inProgress: number): PublishImpact {
  if (!published) return { restarted: [], removed: [], inProgress, matters: false };
  const publishedIds = new Set(published.questions.map((q) => q.id));
  const draftIds = new Set(draft.map((q) => q.id));
  const gone = published.questions.filter((q) => !draftIds.has(q.id));

  const restarted = draft.flatMap((q) => {
    if (publishedIds.has(q.id)) return [];
    const was = gone.find((p) => p.type !== q.type && normal(p.prompt) === normal(q.prompt));
    return was ? [{ prompt: q.prompt.trim(), type: q.type }] : [];
  });
  const removed = breakingChanges(published.questions, draft).flatMap((b) => {
    const q = draft.find((d) => d.id === b.questionId);
    return q ? [{ prompt: q.prompt.trim(), labels: b.removedChoices.map((c) => c.label) }] : [];
  });
  return { restarted, removed, inProgress, matters: inProgress > 0 || restarted.length > 0 || removed.length > 0 };
}

/* ---------- Health on a row ---------- */

/** The one question where the most people leave, when it's enough people to say so. Null on a tie. */
export function flaggedQuestion(questions: Question[], health: Record<string, QuestionHealth>): string | null {
  const counts = questions.flatMap((q) => (health[q.id] ? [{ id: q.id, left: health[q.id].leftHere }] : []));
  const most = Math.max(0, ...counts.map((c) => c.left));
  const top = counts.filter((c) => c.left === most);
  return most >= MIN_GROUP && top.length === 1 ? top[0].id : null;
}

export function healthText(h: QuestionHealth): string {
  const parts = [`${h.reached} reached`, `${h.answered} answered`];
  if (h.leftHere > 0) parts.push(`${h.leftHere} stopped here`);
  return parts.join(" · ");
}

/* ---------- Words ---------- */

/** "11 Dec", in SDC's time zone so the server and the browser agree. */
export function shortDate(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "America/Toronto" }).format(new Date(iso));
}

/** “Where are you based?” cut to a length that fits a toast. */
export function quoted(text: string, max = 40) {
  const t = text.trim() || "Untitled question";
  return `“${t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t}”`;
}

export function listNames(labels: string[], show = 2) {
  const shown = labels.slice(0, show).map((l) => `“${l}”`);
  const rest = labels.length - shown.length;
  return rest > 0 ? `${shown.join(", ")} and ${rest} more` : shown.join(" and ");
}
