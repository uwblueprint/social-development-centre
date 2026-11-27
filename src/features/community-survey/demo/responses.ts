import { locationChoices, OTHER, timeChoices, topicChoices, wayChoices } from "@/features/intake/copy";
import {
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

/*
 * Demo responses for the design screens: about 150 people, three published versions, invites 1st to 4th,
 * finished and unfinished, plus old intake form rows as version 1. Seeded, so every load is the same.
 */

export const DEMO_NOW = "2026-11-26";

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

export const DEMO_VERSIONS: SurveyVersion[] = [
  { id: "ver-1", number: 1, publishedAt: "2026-09-01T09:00:00Z", questions: [topicsQ(topics), waysQ, locationQ, timeQ, hopesQ] },
  { id: "ver-2", number: 2, publishedAt: "2026-10-20T14:30:00Z", questions: [topicsQ(housingRelabelled), waysQ, frequencyQ, locationQ, timeQ, hopesQ] },
  { id: "ver-3", number: 3, publishedAt: "2026-11-12T10:15:00Z", questions: [topicsQ(topicsV3), waysQ, frequencyQ, timeQ, hopesQ, nextQ] },
];

/** The automatic email's sends, and the version published at each. */
const SENDS = [
  { on: "2026-10-08", version: 1 },
  { on: "2026-10-22", version: 2 },
  { on: "2026-11-05", version: 2 },
  { on: "2026-11-19", version: 3 },
];
const EMAIL_NAME = "Monthly update";

/** Tags the demo people carry, so the shell's tag filter has something to match. */
export const DEMO_TAG_IDS = ["volunteer", "ride-for-refuge", "board"] as const;

const FIRST = ["Maya", "Jordan", "Priya", "Tomas", "Aisha", "Liam", "Noor", "Chen", "Sofia", "Daniel", "Amara", "Ben", "Hana", "Marcus", "Leila", "Owen", "Imani", "Felix", "Rosa", "Kofi", "Tara", "Sam", "Nadia", "Eli", "Yuki", "Grace", "Omar", "Ines", "Theo", "Mei"];
const LAST = ["Okafor", "Brooks", "Nair", "Rivera", "Haddad", "Murphy", "Rahimi", "Wong", "Costa", "Kim", "Mensah", "Fischer", "Tanaka", "Reid", "Siddiqui", "Dubois", "Novak", "Whitby", "Petrov", "Osei", "Lindqvist", "Moreau", "Singh", "Bell", "Kowalski"];

const HOPES = [
  "I'd like to meet neighbours who care about housing, and help out at events where I can.",
  "Learning what's actually happening in the region, not just the headlines.",
  "I rode for my sister, who spent two winters without a place of her own. I want to keep showing up.",
  "A way to turn caring into something practical.",
  "Short, honest updates. I don't have much time but I want to stay connected.",
  "I'm a renter and I've seen how fast rents are climbing. I'd like to learn what can be done about it.",
  "Meeting other people in Cambridge who are working on this.",
  "I work in health care and see the effects every day. Happy to share what I know.",
  "Hearing from people with lived experience, and not only from the experts.",
  "More ways for students to help out.",
];
const LONG_ANSWER =
  "I've lived in Kitchener for twenty years and watched the street I grew up on change completely. Neighbours I knew for decades were pushed out when the building sold, and nobody seemed to know where to turn. I'd like SDC to be the place people hear about before it gets to that point: renters' rights workshops in plain language, a phone number that a person answers, and a way for those of us who've been through it to help the next family. I can give an evening a month, and I can bring two or three people with me if the first one is welcoming.";
const NEXT = [
  "Run a renters' rights night in Cambridge.",
  "Publish what SDC heard from people and what changed because of it.",
  "More events outside the evening, I work shifts.",
  "Connect people who live on the same street.",
  "A simple way to volunteer for one hour.",
];
const OTHER_TOPICS = ["Food security", "Transit and getting around", "Youth programs", "Newcomer settlement", "Seniors and isolation"];
const OTHER_WAYS = ["Help with photography at events", "Introduce SDC to my congregation", "Translate materials into Portuguese"];

function seeded(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    chance: (p: number) => next() < p,
    pick: <T,>(list: readonly T[]) => list[Math.floor(next() * list.length)],
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    shuffle: <T,>(list: readonly T[]) => {
      const out = [...list];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}
type Rng = ReturnType<typeof seeded>;

const at = (date: string, minutes = 0) => new Date(Date.parse(`${date}T09:00:00Z`) + minutes * 60_000).toISOString();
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

function randomValue(question: Question, rng: Rng): AnswerValue {
  const ids = question.choices.map((c) => c.id);
  switch (question.type) {
    case "short_text":
    case "long_text": {
      if (question.id === "next") return { kind: "text", text: rng.pick(NEXT) };
      return { kind: "text", text: rng.chance(0.06) ? LONG_ANSWER : rng.pick(HOPES) };
    }
    case "single_choice": {
      if (question.allowOther && rng.chance(0.05)) return { kind: "choice", choice: OTHER, other: "Something else" };
      return { kind: "choice", choice: rng.pick(ids) };
    }
    case "multi_choice": {
      const chosen = rng.shuffle(ids).slice(0, rng.int(1, 3));
      if (question.allowOther && rng.chance(0.06)) return { kind: "choices", choices: [...chosen, OTHER], other: rng.pick(OTHER_WAYS) };
      return { kind: "choices", choices: chosen };
    }
    case "ranking": {
      const ranked = rng.shuffle(ids).slice(0, rng.int(2, 6));
      return rng.chance(0.1) ? { kind: "rank", ranked, other: rng.pick(OTHER_TOPICS) } : { kind: "rank", ranked };
    }
  }
}

interface Person {
  id: string;
  name: string;
  email: string;
}

const PEOPLE: Person[] = Array.from({ length: 150 }, (_, i) => {
  const first = FIRST[i % FIRST.length];
  const last = LAST[(i * 7 + Math.floor(i / FIRST.length)) % LAST.length];
  const name = i === 17 ? "Wolfeschlegelsteinhausenbergerdorff Brooks-Nakamura" : `${first} ${last}`;
  return { id: `person-${i + 1}`, name, email: `${first}.${last}${i}`.toLowerCase() + "@example.com" };
});

/** Which tag ids a person carries. */
export function demoPersonTags(personId: string): string[] {
  const n = Number(personId.replace(/\D/g, "")) || 0;
  return DEMO_TAG_IDS.filter((_, i) => (n + i * 3) % 5 === 0);
}

function buildResponse(
  rng: Rng,
  person: Person,
  version: SurveyVersion,
  base: { id: string; source: "email" | "intake_form"; nth: number | null; sentAt: string | null; startedAt: string },
  finishedChance: number,
): ResponseDetail {
  const qs = version.questions;
  const finished = rng.chance(finishedChance);
  // People who stop usually do so early; the last question they saw is where they left.
  const stopIndex = finished ? qs.length : Math.min(qs.length - 1, rng.int(0, 3) + (rng.chance(0.3) ? 1 : 0));
  const answers: Answer[] = [];
  let clock = 2;
  for (const question of qs.slice(0, stopIndex)) {
    clock += rng.int(1, 5);
    const skip = !question.required && rng.chance(0.14);
    // Minutes after they started, so every answer (and the finish) comes after the start.
    const answeredAt = new Date(Date.parse(base.startedAt) + clock * 60_000).toISOString();
    answers.push(makeAnswer(question, skip ? null : randomValue(question, rng), answeredAt));
  }
  const last = answers.at(-1)?.answeredAt ?? base.startedAt;
  return {
    id: base.id,
    personId: person.id,
    name: person.name,
    email: person.email,
    source: base.source,
    versionNumber: version.number,
    nth: base.nth,
    emailName: base.source === "email" ? EMAIL_NAME : null,
    sentAt: base.sentAt,
    startedAt: base.startedAt,
    lastActivityAt: last,
    completedAt: finished ? last : null,
    answeredCount: answers.filter((a) => a.value !== null).length,
    questionCount: qs.length,
    stoppedAt: finished ? null : stopIndex + 1,
    questions: qs,
    answers,
  };
}

function build(): ResponseDetail[] {
  const rng = seeded(1126);
  const out: ResponseDetail[] = [];
  PEOPLE.forEach((person, i) => {
    // Some people joined later, so they were sent fewer invites.
    const first = i % 4 === 0 ? 0 : rng.int(0, 3);
    SENDS.slice(first).forEach((send, k) => {
      const nth = k + 1;
      if (!rng.chance([0.55, 0.42, 0.33, 0.28][k])) return;
      const version = DEMO_VERSIONS[send.version - 1];
      const started = at(addDays(send.on, rng.int(0, 5)), rng.int(0, 600));
      out.push(buildResponse(rng, person, version, { id: `resp-${out.length + 1}`, source: "email", nth, sentAt: at(send.on), startedAt: started }, 0.7 - k * 0.04));
    });
    // The old intake form: before the survey existed, so version 1 with no invite.
    if (i % 4 === 1 || (i < 30 && i % 3 === 0)) {
      const day = addDays("2026-09-02", rng.int(0, 30));
      out.push(buildResponse(rng, person, DEMO_VERSIONS[0], { id: `resp-${out.length + 1}`, source: "intake_form", nth: null, sentAt: null, startedAt: at(day, rng.int(0, 600)) }, 0.88));
    }
  });
  return out.sort((a, b) => (a.lastActivityAt < b.lastActivityAt ? 1 : -1));
}

let cache: ResponseDetail[] | null = null;
const all = () => (cache ??= build());

const PERIOD_DAYS: Record<Period, number | null> = { "30d": 30, "90d": 90, "12m": 365, all: null };

function choiceIds(answer: Answer | undefined): string[] {
  const v = answer?.value;
  if (!v) return [];
  if (v.kind === "choice") return v.choice ? [v.choice] : [];
  if (v.kind === "choices") return v.choices;
  if (v.kind === "rank") return v.ranked;
  return [];
}

/** What People knows about one demo person, made up from their id so it's the same on every load. */
export function demoPersonFacts(personId: string) {
  const n = Number(personId.replace(/\D/g, "")) || 0;
  const pick = <T,>(list: readonly T[], k: number) => list[(n * k + 3) % list.length];
  const membership: Membership = n % 10 === 3 ? "cancelled" : n % 6 === 1 ? "unsubscribed" : MEMBERSHIPS[0];
  const month = String(1 + (n % 11)).padStart(2, "0");
  const day = String(1 + ((n * 7) % 28)).padStart(2, "0");
  return {
    membership,
    joinedAt: `${n % 3 === 0 ? 2025 : 2026}-${month}-${day}`,
    interests: [...new Set([pick(topics, 3).id, pick(topics, 5).id])],
    ways: [...new Set([pick(wayChoices, 1).id, ...(n % 4 === 0 ? [pick(wayChoices, 7).id] : []), ...(n % 9 === 0 ? [OTHER] : [])])],
    location: pick(locationChoices, 7).id,
    availability: pick(timeChoices, 11).id,
  };
}

/** True when the person fits every filter on people. Someone with no person record only fits the default view. */
function personMatches(personId: string | null, f: PersonFilters): boolean {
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

/** The intake answers the member directory demo already holds, worded as the form's choices. */
export interface DemoIntake {
  interests?: string[];
  ways?: string[];
  location?: string;
  time?: string;
  hopes?: string;
  answeredAt: string;
}

const idOf = (choices: Choice[], label: string) => choices.find((c) => c.label === label)?.id;

/**
 * What the member directory shows for one person: their intake form answers as a version 1 response, and for some
 * people a later survey response too, so the panel has more than one to show.
 */
export function demoSurveyForMember(person: { id: string; firstName: string; lastName: string; email: string }, intake: DemoIntake | undefined): ResponseDetail[] {
  const name = `${person.firstName} ${person.lastName}`.trim();
  const v1 = DEMO_VERSIONS[0];
  const out: ResponseDetail[] = [];
  const hash = [...person.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

  if (intake) {
    const [topicsQuestion, waysQuestion, locationQuestion, timeQuestion, hopesQuestion] = v1.questions;
    const day = intake.answeredAt.slice(0, 10);
    const other = (list: string[] | undefined) => list?.find((x) => x.startsWith("Other:"))?.slice(6).trim();
    const ranked = intake.interests?.filter((x) => !x.startsWith("Other:")).map((x) => idOf(topicsQuestion.choices, x)).filter((x): x is string => !!x);
    const wayIds = intake.ways?.filter((x) => !x.startsWith("Other:")).map((x) => idOf(waysQuestion.choices, x)).filter((x): x is string => !!x);
    const topicOther = other(intake.interests);
    const wayOther = other(intake.ways);
    const location = intake.location && idOf(locationQuestion.choices, intake.location);
    const time = intake.time && idOf(timeQuestion.choices, intake.time);
    const answers: Answer[] = [
      makeAnswer(topicsQuestion, ranked?.length || topicOther ? { kind: "rank", ranked: ranked ?? [], other: topicOther } : null, at(day, 4)),
      makeAnswer(waysQuestion, wayIds?.length || wayOther ? { kind: "choices", choices: [...(wayIds ?? []), ...(wayOther ? [OTHER] : [])], other: wayOther } : null, at(day, 6)),
      makeAnswer(locationQuestion, location ? { kind: "choice", choice: location } : null, at(day, 7)),
      makeAnswer(timeQuestion, time ? { kind: "choice", choice: time } : null, at(day, 8)),
      makeAnswer(hopesQuestion, intake.hopes ? { kind: "text", text: intake.hopes } : null, at(day, 11)),
    ];
    out.push({
      id: `intake-${person.id}`,
      personId: person.id,
      name,
      email: person.email,
      source: "intake_form",
      versionNumber: 1,
      nth: null,
      emailName: null,
      sentAt: null,
      startedAt: at(day, 1),
      lastActivityAt: at(day, 11),
      completedAt: at(day, 11),
      answeredCount: answers.filter((a) => a.value !== null).length,
      questionCount: v1.questions.length,
      stoppedAt: null,
      questions: v1.questions,
      answers,
    });
  }

  // About a third have been sent the survey since; most of those finished, one in four stopped partway.
  if (hash % 3 === 0) {
    const rng = seeded(hash);
    const version = DEMO_VERSIONS[2];
    const sent = SENDS[3].on;
    const r = buildResponse(rng, { id: person.id, name, email: person.email }, version, { id: `survey-${person.id}`, source: "email", nth: intake ? 1 : 2, sentAt: at(sent), startedAt: at(addDays(sent, 1), 30) }, 0.75);
    out.unshift(r);
  }
  return out;
}

/** The first `count` answers of someone's response to version 2, for a survey that is being resumed. */
export function demoInviteAnswers(count: number): Answer[] {
  const source = all().find((r) => r.versionNumber === 2 && r.completedAt && r.answers.length >= count && r.answers.slice(0, count).every((a) => a.value !== null));
  return source ? source.answers.slice(0, count) : [];
}
