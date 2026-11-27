/**
 * Demo insights, counted from the demo world (src/lib/demo/world.ts) the way the database counts them
 * (survey_answers_insights and survey_sends_insights in supabase/migrations/20261126000000_community_survey.sql):
 * - Answers: the same responses the Responses tab and People's survey tab show (demo/responses.ts), intake form
 *   rows included, narrowed by the same filters. So the headline's started equals the Responses tab's total.
 * - Sends: the survey invites the world's automatic emails sent (SURVEY_INVITES), and who opened, started and
 *   finished each. Intake form responses have no send, so they only count on Answers.
 */
import { MIN_GROUP, OTHER_CHOICE_ID, rate, type AnswersInsights, type ChoiceCount, type Funnel, type InsightFilters, type PersonFilters, type Question, type QuestionInsight, type RankAverage, type ResponseDetail, type SendInsight, type SendsInsights, type TextAnswer, type TimingBucket } from "../model";
import { NO_PERSON_FILTERS } from "../model";
import { CAST, DEMO_EMAILS, DEMO_TODAY as WORLD_TODAY, SURVEY_INVITES, addMonths, diffDays, latestJoin, type SurveyInvite } from "@/lib/demo/world";
import { DEMO_SURVEY_TAGS, DEMO_VERSIONS, allResponses, periodStart, personMatches, sentAtOf } from "./responses";

export const DEMO_TODAY = WORLD_TODAY;
export const DEMO_LATEST_VERSION = DEMO_VERSIONS.length;
export const DEMO_TAGS = DEMO_SURVEY_TAGS;

/** Every question across the versions, newest wording first, in the newest version's order; questions no longer asked last. */
function questionsOf(versions: number[]): Question[] {
  const out: Question[] = [];
  for (const v of [...DEMO_VERSIONS].reverse()) {
    if (!versions.includes(v.number)) continue;
    for (const q of v.questions) if (!out.some((x) => x.id === q.id)) out.push(q);
  }
  return out;
}

export const demoQuestions: Question[] = questionsOf(DEMO_VERSIONS.map((v) => v.number));

type Filters = InsightFilters & Partial<PersonFilters>;
const personFiltersOf = (f: Filters): PersonFilters => ({ ...NO_PERSON_FILTERS, ...f });
const inPeriod = (date: string, f: Filters) => {
  const from = periodStart(f.period);
  return !from || date >= from;
};

/** Keep about `extra` of a list (0 keeps none, 1 keeps all): what the State lab uses for empty and tiny groups. */
const keepShare = <T>(list: T[], extra: number) => (extra >= 1 ? list : extra <= 0 ? [] : list.slice(0, Math.max(1, Math.round(list.length * extra))));

/* ---------- Answers ---------- */

function choiceIdsOf(r: ResponseDetail, qid: string): string[] {
  const v = r.answers.find((a) => a.questionId === qid)?.value;
  if (!v) return [];
  if (v.kind === "choice") return v.choice ? [v.choice] : [];
  if (v.kind === "choices") return v.choices;
  if (v.kind === "rank") return v.ranked;
  return [];
}

function insightFor(q: Question, responses: ResponseDetail[], inView: number[]): QuestionInsight {
  const latest = DEMO_VERSIONS.at(-1)!.questions.find((x) => x.id === q.id);
  const withQ = responses.filter((r) => r.questions.some((x) => x.id === q.id));
  let reached = 0;
  let answered = 0;
  let skipped = 0;
  let leftHere = 0;
  const seconds: number[] = [];
  for (const r of withQ) {
    const i = r.questions.findIndex((x) => x.id === q.id);
    const answer = r.answers.find((a) => a.questionId === q.id);
    if (answer) {
      reached++;
      if (answer.value) answered++;
      else skipped++;
      const before = i === 0 ? r.startedAt : r.answers[i - 1]?.answeredAt;
      if (answer.value && before) seconds.push((Date.parse(answer.answeredAt) - Date.parse(before)) / 1000);
    } else if (!r.completedAt && r.stoppedAt === i + 1) {
      reached++;
      leftHere++;
    }
  }
  seconds.sort((a, b) => a - b);
  const mid = seconds.length / 2;
  const median = seconds.length >= MIN_GROUP ? Math.round((seconds.length % 2 ? seconds[Math.floor(mid)] : (seconds[mid - 1] + seconds[mid]) / 2) * 10) / 10 : null;

  const insight: QuestionInsight = {
    question: q,
    versions: DEMO_VERSIONS.filter((v) => v.questions.some((x) => x.id === q.id)).map((v) => v.number),
    health: { reached, answered, skipped, leftHere, medianSeconds: median },
  };

  if (q.type === "single_choice" || q.type === "multi_choice" || q.type === "ranking") {
    // The question's own choices in order, then any only older versions offered; Other last.
    const offered = DEMO_VERSIONS.filter((v) => inView.includes(v.number))
      .reverse()
      .flatMap((v) => v.questions.find((x) => x.id === q.id)?.choices ?? []);
    const ids = [...new Set([...offered.map((c) => c.id), ...withQ.flatMap((r) => choiceIdsOf(r, q.id))])].filter((id) => id !== OTHER_CHOICE_ID);
    if (q.allowOther) ids.push(OTHER_CHOICE_ID);
    const labelOf = (id: string) => (id === OTHER_CHOICE_ID ? "Other" : (offered.find((c) => c.id === id)?.label ?? id));
    const retired = (id: string) => !(id === OTHER_CHOICE_ID ? latest?.allowOther : latest?.choices.some((c) => c.id === id));
    const pickers = (id: string) => withQ.filter((r) => choiceIdsOf(r, q.id).includes(id));
    if (q.type === "ranking") {
      const ranks: RankAverage[] = ids.map((id) => {
        const by = pickers(id);
        const places = by.map((r) => choiceIdsOf(r, q.id).indexOf(id) + 1);
        const positions = ids.filter((x) => x !== OTHER_CHOICE_ID).map((_, k) => places.filter((n) => n === k + 1).length);
        const average = by.length >= MIN_GROUP ? Math.round((places.reduce((a, b) => a + b, 0) / by.length) * 100) / 100 : null;
        return { choiceId: id, label: labelOf(id), averageRank: average, rankedBy: by.length, positions, retired: retired(id) };
      });
      insight.ranks = ranks;
    } else {
      insight.choices = ids.map((id): ChoiceCount => ({ choiceId: id, label: labelOf(id), count: pickers(id).length, retired: retired(id) }));
    }
  }

  // Typed text: the answer itself, or what was written for Other. Newest first.
  const texts: TextAnswer[] = [];
  for (const r of withQ) {
    const a = r.answers.find((x) => x.questionId === q.id);
    const v = a?.value;
    const text = v?.kind === "text" ? v.text : v && "other" in v ? v.other : undefined;
    if (a && text?.trim()) texts.push({ responseId: r.id, personName: r.name, text, answeredAt: a.answeredAt });
  }
  if (texts.length || q.type === "long_text" || q.type === "short_text" || q.allowOther) insight.texts = texts.sort((a, b) => b.answeredAt.localeCompare(a.answeredAt));
  return insight;
}

/** The responses the Answers tab counts: the Responses tab's, for the same version, period and filters on people. */
function responsesIn(f: Filters, from: string | null = null, to: string | null = null): ResponseDetail[] {
  const people = personFiltersOf(f);
  return allResponses().filter((r) => {
    const day = r.startedAt.slice(0, 10);
    if (from !== null || to !== null) {
      if ((from && day < from) || (to && day >= to)) return false;
    } else if (!inPeriod(day, f)) return false;
    return (f.version === null || r.versionNumber === f.version) && personMatches(r.personId, people);
  });
}

export function filterDemoAnswers(filters: Filters, extra = 1): AnswersInsights {
  const responses = keepShare(responsesIn(filters), extra);
  const inView = filters.version === null ? DEMO_VERSIONS.map((v) => v.number) : [filters.version];
  const started = responses.length;
  const finished = responses.filter((r) => r.completedAt).length;
  // The period before, of the same length, to compare with. Nothing comes before "all time".
  const from = periodStart(filters.period);
  let previousRate: number | null = null;
  if (from && extra > 0) {
    const before = responsesIn(filters, addDaysIso(from, -diffDays(from, DEMO_TODAY)), from);
    previousRate = rate(before.filter((r) => r.completedAt).length, before.length);
  }
  return {
    headline: { completionRate: rate(finished, started), previousRate, started, finished },
    questions: questionsOf(inView).map((q) => insightFor(q, responses, inView)),
  };
}

const addDaysIso = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The answers with no filter on: every version's questions, every response. */
export const demoAnswers: AnswersInsights = filterDemoAnswers({ period: "all", version: null, tag: null });

/* ---------- Sends ---------- */

const funnelOf = (list: SurveyInvite[], responses: ResponseDetail[]): Funnel => {
  const answer = (i: SurveyInvite) => responses.find((r) => r.personId === i.personId && r.source === "email" && r.sentAt === sentAtOf(i.date));
  return {
    sent: list.length,
    opened: list.filter((i) => i.opened).length,
    started: list.filter((i) => answer(i)).length,
    finished: list.filter((i) => answer(i)?.completedAt).length,
  };
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Every email goes out together at 10:30 AM, Waterloo Region time. */
const SEND_HOUR = "10 am";

function tenureOf(i: SurveyInvite): number {
  const p = CAST.find((c) => c.id === i.personId);
  const joined = p ? latestJoin(p) : i.date;
  if (i.date < addMonths(joined, 1)) return 1;
  if (i.date < addMonths(joined, 6)) return 2;
  if (i.date < addMonths(joined, 12)) return 3;
  return 4;
}
const TENURE = ["First month", "1 to 6 months", "6 to 12 months", "Over a year"];

function group<K>(list: SurveyInvite[], key: (i: SurveyInvite) => K): Map<K, SurveyInvite[]> {
  const out = new Map<K, SurveyInvite[]>();
  for (const i of list) out.set(key(i), [...(out.get(key(i)) ?? []), i]);
  return out;
}

export function filterDemoSends(filters: Filters, extra = 1): SendsInsights {
  const people = personFiltersOf(filters);
  const list = keepShare(
    SURVEY_INVITES.filter((i) => inPeriod(i.date, filters) && (filters.version === null || i.version === filters.version) && personMatches(i.personId, people)),
    extra,
  );
  const responses = allResponses();
  const f = (xs: SurveyInvite[]) => funnelOf(xs, responses);
  const name = (id: string) => DEMO_EMAILS.find((e) => e.id === id)?.name ?? id;

  const sends: SendInsight[] = [...group(list, (i) => `${i.emailId}:${i.date}:${i.version}`)]
    .map(([id, xs]) => ({ id, emailName: name(xs[0].emailId), sentOn: xs[0].date, versionNumber: xs[0].version, ...f(xs) }))
    .sort((a, b) => b.sentOn.localeCompare(a.sentOn) || a.emailName.localeCompare(b.emailName));
  const weekday = (i: SurveyInvite) => new Date(`${i.date}T12:00:00Z`).getUTCDay();
  const byWeekday: TimingBucket[] = [...group(list, weekday)]
    .sort(([a], [b]) => ((a + 6) % 7) - ((b + 6) % 7))
    .map(([d, xs]) => ({ label: WEEKDAYS[d], ...f(xs) }));
  const byTenure: TimingBucket[] = [...group(list, tenureOf)].sort(([a], [b]) => a - b).map(([t, xs]) => ({ label: TENURE[t - 1], ...f(xs) }));
  return {
    total: f(list),
    sends,
    byNth: [...group(list, (i) => i.nth)].sort(([a], [b]) => a - b).map(([nth, xs]) => ({ nth, ...f(xs) })),
    byWeekday,
    byHour: list.length ? [{ label: SEND_HOUR, ...f(list) }] : [],
    byTenure,
  };
}

/** The sends with no filter on. */
export const demoSends: SendsInsights = filterDemoSends({ period: "all", version: null, tag: null });
