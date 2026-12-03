import { locationChoices, OTHER, timeChoices, topicChoices, wayChoices } from "@/features/intake/copy";
import {
  DEFAULT_INTRO,
  MEMBERSHIPS,
  RESPONSES_PAGE_SIZE,
  isDefaultMembership,
  type Membership,
  type Answer,
  type AnswerValue,
  type Choice,
  type Period,
  type Question,
  type ResponseDetail,
  type PersonFilters,
  type ResponseFilters,
  type ResponseSummary,
  type ResponsesData,
  type SurveyVersion,
} from "../model";
import {
  CAST,
  DEMO_EMAILS,
  DEMO_TAGS as WORLD_TAGS,
  DEMO_TODAY,
  SURVEY_VERSIONS,
  isCancelled,
  nameOf,
  surveyInviteFor,
  type CastPerson,
  type SurveyAnswers,
  type WorldResponse,
} from "@/lib/demo/world";

/*
 * Demo responses: the demo world's cast (src/lib/demo/world.ts) who answered the intake form or the survey, with
 * their own answers, so People's survey tab and this screen show the same responses. Three published versions;
 * each email response answers the invite an automatic email sent them (the world's SURVEY_INVITES), plus intake
 * form rows as version 1. The Answers and Sends tabs count these same responses and invites (demo/insights.ts).
 */

export const DEMO_NOW = DEMO_TODAY;

const OTHER_CHOICE: Choice = { id: OTHER, label: "Other" };
const without = (choices: Choice[]) => choices.filter((c) => c.id !== OTHER);

const topics = without(topicChoices);
const ways = wayChoices;

const q = (id: string, type: Question["type"], prompt: string, o: Partial<Question> = {}): Question => ({
  id,
  type,
  prompt,
  required: false,
  choices: [],
  allowOther: false,
  ...o,
});

const topicsQ = (choices: Choice[]) =>
  q("topics", "ranking", "Which topics would you most like to see featured in SDC’s monthly member emails?", { choices, allowOther: true });
const waysQ = q("ways", "multi_choice", "How would you most like to connect with SDC?", { choices: ways, allowOther: true });
const locationQ = q("location", "single_choice", "Where are you based?", { choices: locationChoices });
const timeQ = q(
  "time",
  "single_choice",
  "If an opportunity becomes available for you to get involved (in an SDC campaign, event, focus group, etc.), how much time would usually feel manageable?",
  { choices: timeChoices },
);
const hopesQ = q("hopes", "long_text", "What would make being part of SDC useful or meaningful to you?");
const frequencyQ = q("frequency", "single_choice", "How often would you like to hear from us?", {
  required: true,
  choices: [
    { id: "monthly", label: "Once a month" },
    { id: "quarterly", label: "Every few months" },
    { id: "big-news", label: "Only for big news" },
  ],
});
const nextQ = q("next", "long_text", "What is one thing SDC should do next?", { required: true });

// Version 2 relabels a topic and adds a required question; version 3 retires "Arts" and "Where are you based?".
const housingRelabelled = topics.map((c) => (c.id === "housing" ? { ...c, label: "Housing, tenants’ rights and eviction prevention" } : c));
const topicsV3 = housingRelabelled.filter((c) => c.id !== "arts");

/** The world's publish days (SURVEY_VERSIONS), with a time of day. */
const published = (n: number, time: string) => `${SURVEY_VERSIONS[n - 1].on}T${time}Z`;

export const DEMO_VERSIONS: SurveyVersion[] = [
  { id: "ver-1", number: 1, publishedAt: published(1, "09:00:00"), intro: DEFAULT_INTRO, questions: [topicsQ(topics), waysQ, locationQ, timeQ, hopesQ] },
  { id: "ver-2", number: 2, publishedAt: published(2, "14:30:00"), intro: DEFAULT_INTRO, questions: [topicsQ(housingRelabelled), waysQ, frequencyQ, locationQ, timeQ, hopesQ] },
  { id: "ver-3", number: 3, publishedAt: published(3, "10:15:00"), intro: DEFAULT_INTRO, questions: [topicsQ(topicsV3), waysQ, frequencyQ, timeQ, hopesQ, nextQ] },
];

/** "Ride for Refuge" is "ride-for-refuge": the tag ids the filters use. */
export const tagId = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** The world's tags, as the filters list them. */
export const DEMO_SURVEY_TAGS = WORLD_TAGS.map((t) => ({ id: tagId(t.name), name: t.name }));

const emailName = (id: string) => DEMO_EMAILS.find((e) => e.id === id)?.name ?? id;

/** Every email goes out at 10:30 Waterloo Region time (14:30 UTC in the fall's daylight time, 15:30 after). */
export const sentAtOf = (date: string) => `${date}T${date >= "2026-11-01" ? "15" : "14"}:30:00Z`;

/** Seconds a question usually takes, by its type: the demo's answering pace. */
const PACE: Record<Question["type"], number> = { ranking: 45, multi_choice: 20, single_choice: 9, short_text: 30, long_text: 75 };

const at = (date: string, minutes = 0) => new Date(Date.parse(`${date}T16:00:00Z`) + minutes * 60_000).toISOString();
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

function labelsFor(question: Question, ids: string[]): Record<string, string> {
  const all = [...question.choices, OTHER_CHOICE];
  return Object.fromEntries(ids.flatMap((id) => all.filter((c) => c.id === id).map((c) => [id, c.label] as const)));
}

function makeAnswer(question: Question, value: AnswerValue | null, answeredAt: string): Answer {
  let ids: string[] = [];
  if (value?.kind === "choice") ids = value.choice ? [value.choice] : [];
  if (value?.kind === "choices") ids = value.choices;
  if (value?.kind === "rank") ids = value.ranked;
  return { questionId: question.id, value, labels: labelsFor(question, ids), answeredAt };
}

const castOf = (personId: string | null) => CAST.find((p) => p.id === personId);

/** Which tag ids a person carries. */
export function demoPersonTags(personId: string): string[] {
  return Object.keys(castOf(personId)?.tags ?? {}).map(tagId);
}

/** A world answer to one question, or null when they skipped it. */
function valueFor(question: Question, a: SurveyAnswers): AnswerValue | null {
  const has = (id: string) => question.choices.some((c) => c.id === id);
  switch (question.id) {
    case "topics": {
      const ranked = (a.topics ?? []).filter(has);
      return ranked.length || a.topicOther ? { kind: "rank", ranked, other: a.topicOther } : null;
    }
    case "ways": {
      const choices = (a.ways ?? []).filter(has);
      return choices.length || a.wayOther ? { kind: "choices", choices: a.wayOther ? [...choices, OTHER] : choices, other: a.wayOther } : null;
    }
    case "location":
      return a.location && has(a.location) ? { kind: "choice", choice: a.location } : null;
    case "time":
      return a.time && has(a.time) ? { kind: "choice", choice: a.time } : null;
    case "frequency":
      return a.frequency ? { kind: "choice", choice: a.frequency } : null;
    case "hopes":
      return a.hopes ? { kind: "text", text: a.hopes } : null;
    case "next":
      return a.next ? { kind: "text", text: a.next } : null;
    default:
      return null;
  }
}

function fromWorld(p: CastPerson, r: WorldResponse, index: number): ResponseDetail {
  const invite = r.via === "email" ? surveyInviteFor(p.id, r.email) : undefined;
  if (r.via === "email" && !invite) throw new Error(`Demo world: ${p.id} answered a ${r.email} email that never sent them the survey`);
  const version = DEMO_VERSIONS[(invite ? invite.version : 1) - 1];
  const qs = version.questions;
  const stop = r.via === "email" && r.stoppedAfter !== undefined ? r.stoppedAfter : qs.length;
  const startedAt = at(r.on, 30);
  let elapsed = 0;
  const answers = qs.slice(0, stop).map((question, k) => {
    // A little faster or slower per person and question, so the medians aren't all the same.
    elapsed += PACE[question.type] + ((index * 7 + k * 5 + p.id.length * 3) % 11) - 5;
    return makeAnswer(question, valueFor(question, r.answers), new Date(Date.parse(startedAt) + elapsed * 1000).toISOString());
  });
  const last = answers.at(-1)?.answeredAt ?? startedAt;
  const finished = stop >= qs.length;
  const email = r.via === "email";
  return {
    id: `${email ? "survey" : "intake"}-${p.id}-${index}`,
    personId: p.id,
    name: nameOf(p),
    email: p.email,
    source: email ? "email" : "intake_form",
    versionNumber: version.number,
    nth: invite ? invite.nth : null,
    emailName: invite ? emailName(invite.emailId) : null,
    sentAt: invite ? sentAtOf(invite.date) : null,
    startedAt,
    lastActivityAt: last,
    completedAt: finished ? last : null,
    answeredCount: answers.filter((a) => a.value !== null).length,
    questionCount: qs.length,
    stoppedAt: finished ? null : stop + 1,
    questions: qs,
    answers,
  };
}

function build(): ResponseDetail[] {
  const out = CAST.flatMap((p) => (p.survey ?? []).map((r, i) => fromWorld(p, r, i)));
  return out.sort((a, b) => (a.lastActivityAt < b.lastActivityAt ? 1 : -1));
}

let cache: ResponseDetail[] | null = null;
/** Every response, newest first. */
export const allResponses = () => (cache ??= build());
const all = allResponses;

const PERIOD_DAYS: Record<Period, number | null> = { "30d": 30, "90d": 90, "12m": 365, all: null };

/** The first day a period takes in, or null for all time. */
export const periodStart = (period: Period) => (PERIOD_DAYS[period] === null ? null : addDays(DEMO_NOW, -(PERIOD_DAYS[period] as number)));

function choiceIds(answer: Answer | undefined): string[] {
  const v = answer?.value;
  if (!v) return [];
  if (v.kind === "choice") return v.choice ? [v.choice] : [];
  if (v.kind === "choices") return v.choices;
  if (v.kind === "rank") return v.ranked;
  return [];
}

/** What People knows about one demo person: the cast's membership and join date, and their latest answers. */
export function demoPersonFacts(personId: string) {
  const p = castOf(personId);
  const membership: Membership = !p ? MEMBERSHIPS[0] : isCancelled(p) ? "cancelled" : p.unsubscribedAt ? "unsubscribed" : "subscribed";
  const a: SurveyAnswers = Object.assign({}, ...[...(p?.survey ?? [])].sort((x, y) => x.on.localeCompare(y.on)).map((r) => r.answers));
  return {
    membership,
    joinedAt: p?.joinedAt ?? DEMO_NOW,
    interests: [...(a.topics ?? []), ...(a.topicOther ? [OTHER] : [])],
    ways: [...(a.ways ?? []), ...(a.wayOther ? [OTHER] : [])],
    location: a.location ?? "",
    availability: a.time ?? "",
  };
}

/** True when the person fits every filter on people. Someone with no person record only fits the default view. */
export function personMatches(personId: string | null, f: PersonFilters): boolean {
  const any = (chosen: string[], has: string[]) => !chosen.length || chosen.some((v) => has.includes(v));
  if (!personId) {
    const defaultView = !f.tags.length && !f.notTags.length && !f.joined.from && !f.joined.to && isDefaultMembership(f.membership);
    return defaultView && !f.interests.length && !f.ways.length && !f.location.length && !f.availability.length;
  }
  const tags = demoPersonTags(personId);
  if (f.tags.length && (f.tagMode === "all" ? !f.tags.every((t) => tags.includes(t)) : !f.tags.some((t) => tags.includes(t)))) return false;
  if (f.notTags.some((t) => tags.includes(t))) return false;
  const p = demoPersonFacts(personId);
  const membership = f.membership.length ? f.membership : ["subscribed"];
  if (!membership.includes(p.membership)) return false;
  const j = f.joined;
  if (j.from || j.to) {
    if (j.op === "before" && !(p.joinedAt < j.from)) return false;
    if (j.op === "after" && !(p.joinedAt > j.from)) return false;
    if (j.op === "between") {
      const [a, b] = j.from && j.to && j.from > j.to ? [j.to, j.from] : [j.from, j.to];
      if ((a && p.joinedAt < a) || (b && p.joinedAt > b)) return false;
    }
  }
  return any(f.interests, p.interests) && any(f.ways, p.ways) && any(f.location, [p.location]) && any(f.availability, [p.availability]);
}

function matches(r: ResponseDetail, f: Omit<ResponseFilters, "tag"> & PersonFilters): boolean {
  const days = PERIOD_DAYS[f.period];
  if (days !== null && r.startedAt.slice(0, 10) < addDays(DEMO_NOW, -days)) return false;
  if (f.version !== null && r.versionNumber !== f.version) return false;
  if (!personMatches(r.personId, f)) return false;
  if (f.status === "finished" && !r.completedAt) return false;
  if (f.status === "unfinished" && r.completedAt) return false;
  if (f.nth !== null && r.nth !== f.nth) return false;
  if (f.leftAt !== null && (r.completedAt || r.questions[(r.stoppedAt ?? 0) - 1]?.id !== f.leftAt)) return false;
  if (f.question !== null) {
    const answer = r.answers.find((a) => a.questionId === f.question);
    if (!answer?.value) return false;
    if (f.choice !== null && !choiceIds(answer).includes(f.choice)) return false;
  }
  return true;
}

export function demoResponses(filters: Omit<ResponseFilters, "tag"> & PersonFilters, selectedId: string | null): ResponsesData {
  const matching = all().filter((r) => matches(r, filters));
  const pageCount = Math.max(1, Math.ceil(matching.length / RESPONSES_PAGE_SIZE));
  const page = Math.min(Math.max(1, filters.page), pageCount);
  const rows = matching.slice((page - 1) * RESPONSES_PAGE_SIZE, page * RESPONSES_PAGE_SIZE).map(toSummary);
  return { rows, total: matching.length, selected: all().find((r) => r.id === selectedId) ?? null };
}

/** Every response the filters match, not just one page: what the spreadsheet download has. */
export function allDemoResponses(filters: Omit<ResponseFilters, "tag"> & PersonFilters): ResponseSummary[] {
  return all().filter((r) => matches(r, filters)).map(toSummary);
}

/** The same responses with their questions and answers, for a download that includes what people said. */
export function allDemoResponseDetails(filters: Omit<ResponseFilters, "tag"> & PersonFilters): ResponseDetail[] {
  return all().filter((r) => matches(r, filters));
}

function toSummary(detail: ResponseDetail): ResponseSummary {
  const summary: Partial<ResponseDetail> = { ...detail };
  delete summary.questions;
  delete summary.answers;
  return summary as ResponseSummary;
}

/** Newest first. */
export function demoPersonResponses(personId: string): ResponseDetail[] {
  return all().filter((r) => r.personId === personId);
}

/** What People's survey tab shows for one person: the same responses this screen has, newest first. */
export function demoSurveyForMember(personId: string): ResponseDetail[] {
  return demoPersonResponses(personId);
}

/** The first `count` answers of someone's response to version 2, for a survey that is being resumed. */
export function demoInviteAnswers(count: number): Answer[] {
  const source = all().find((r) => r.versionNumber === 2 && r.completedAt && r.answers.length >= count && r.answers.slice(0, count).every((a) => a.value !== null));
  return source ? source.answers.slice(0, count) : [];
}
