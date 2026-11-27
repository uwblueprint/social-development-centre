/**
 * Demo insights for the design screen: about 150 people, three versions, four sends. Versions, sends, question and
 * choice ids line up with demo/responses.ts, so a bar here opens people that exist there.
 * The numbers tie out: every send's funnel adds up to the totals, and each question's reached splits into
 * answered, skipped and left here. `filterDemoAnswers` and `filterDemoSends` narrow them by version and period
 * the way the database will, and scale them by about the share of people each filter on people keeps.
 */
import {
  MIN_GROUP,
  rate,
  type AnswersInsights,
  type ChoiceCount,
  type Funnel,
  type InsightFilters,
  type PersonFilters,
  type Question,
  type QuestionInsight,
  type RankAverage,
  type SendInsight,
  type SendsInsights,
  type TextAnswer,
  type TimingBucket,
} from "../model";

export const DEMO_TODAY = "2026-11-26";
export const DEMO_LATEST_VERSION = 3;
export const DEMO_TAGS = [
  { id: "volunteer", name: "Volunteer" },
  { id: "ride-for-refuge", name: "Ride for Refuge" },
  { id: "board", name: "Board" },
];

const choice = (id: string, label: string) => ({ id, label });

/*
 * The questions across versions, in survey order, as the latest version of each reads. Version 2 relabelled a
 * topic and added "frequency"; version 3 retired the topic "Arts", dropped "location" and added "next".
 * The ids match demo/responses.ts, so a bar here opens the right people there.
 */
export const demoQuestions: Question[] = [
  {
    id: "topics",
    type: "ranking",
    prompt: "Which topics would you most like to see featured in SDC’s monthly member emails?",
    required: false,
    allowOther: true,
    choices: [
      choice("housing", "Housing, tenants’ rights and eviction prevention"),
      choice("homelessness", "Homelessness, encampments, and ending chronic homelessness"),
      choice("climate", "Climate resilience, environmental justice, and community-led climate action"),
      choice("lived-expertise", "Lived expertise and community-led policy change"),
      choice("grassroots", "Grassroots groups, community organizing, and the Civic Hub"),
      choice("neighbourhood", "Neighbourhood connections and community-building"),
      choice("research", "Research, policy, and social justice"),
      choice("arts", "Arts-based approaches to civic and community engagement"),
    ],
  },
  {
    id: "ways",
    type: "multi_choice",
    prompt: "How would you most like to connect with SDC?",
    required: false,
    allowOther: true,
    choices: [
      choice("events", "Receive invitations to occasional workshops, discussions, or community events"),
      choice("expertise", "Be contacted about opportunities to share my knowledge, skills, or lived experience"),
      choice("campaigns", "Receive invitations to participate in campaigns or community actions"),
      choice("informed", "For now, I’d prefer to just stay informed about SDC’s work on local issues"),
    ],
  },
  {
    id: "frequency",
    type: "single_choice",
    prompt: "How often would you like to hear from us?",
    required: true,
    allowOther: false,
    choices: [choice("monthly", "Once a month"), choice("quarterly", "Every few months"), choice("big-news", "Only for big news")],
  },
  {
    id: "location",
    type: "single_choice",
    prompt: "Where are you based?",
    required: true,
    allowOther: false,
    choices: [
      choice("kitchener", "Kitchener"),
      choice("waterloo", "Waterloo"),
      choice("cambridge", "Cambridge"),
      choice("woolwich", "Woolwich"),
      choice("wilmot", "Wilmot"),
      choice("wellesley", "Wellesley"),
      choice("north-dumfries", "North Dumfries"),
      choice("outside", "Outside Waterloo Region"),
    ],
  },
  {
    id: "time",
    type: "single_choice",
    prompt:
      "If an opportunity becomes available for you to get involved (in an SDC campaign, event, focus group, etc.), how much time would usually feel manageable?",
    required: false,
    allowOther: false,
    choices: [
      choice("quick", "A few minutes for a quick action"),
      choice("few-hours", "A few hours for an event or activity"),
      choice("ongoing", "I’m open to an ongoing volunteer role"),
      choice("depends", "It depends on the opportunity"),
      choice("informed", "I just want to stay informed for now"),
    ],
  },
  {
    id: "hopes",
    type: "long_text",
    prompt: "What would make being part of SDC useful or meaningful to you?",
    required: false,
    allowOther: false,
    choices: [],
  },
  {
    id: "next",
    type: "long_text",
    prompt: "What is one thing SDC should do next?",
    required: true,
    allowOther: false,
    choices: [],
  },
];

const q = (id: string) => demoQuestions.find((x) => x.id === id)!;

const text = (n: number, name: string, answeredAt: string, body: string): TextAnswer => ({
  responseId: `demo-r-${n}`,
  personName: name,
  text: body,
  answeredAt: answeredAt.length === 10 ? `${answeredAt}T15:00:00Z` : answeredAt,
});

const hopes: TextAnswer[] = [
  text(141, "Priya Raman", "2026-11-24", "Knowing what is actually happening at city council before it happens, and a way to show up for it."),
  text(139, "Daniel Okafor", "2026-11-22", "Meeting neighbours who care about the same things I do. I moved here two years ago and still know almost nobody."),
  text(136, "Marguerite Lavoie", "2026-11-19", "Short, practical ways to help. I can’t do evenings but I can write a letter."),
  text(133, "Tomasz Kowalski", "2026-11-17", "Honest updates on what worked and what didn’t."),
  text(130, "Aisha Rahman", "2026-11-15", "Learning from people who have lived through the housing system, not only from reports."),
  text(127, "Jon Whitehorse", "2026-11-12", "A reason to get out of the house on a Saturday that matters."),
  text(124, "Sofia Mendes", "2026-11-11", "More events in Cambridge, not only Kitchener and Waterloo."),
  text(120, "Ben Fraser", "2026-11-09", "Connecting what I know from my research to people who can use it."),
  text(117, "Hannah Brouwer", "2026-10-30", "Being part of something that lasts longer than one campaign."),
  text(112, "Karim Haddad", "2026-10-28", "Training. I would like to learn how to organize a block meeting."),
  text(108, "Eleanor Whitmore", "2026-10-21", "Staying informed without being asked for money every month."),
  text(101, "Luis Ortega", "2026-10-14", "A place to bring my lived experience where it counts for something."),
  text(95, "Nadia Petrova", "2026-10-06", "Knowing that my small bit of time adds up to something."),
  text(88, "Greg Stanton", "2026-09-29", "Fewer emails, better ones."),
];

const waysOther: TextAnswer[] = [
  text(138, "Rosa Delgado", "2026-11-21", "A phone call is fine, I don’t use email much."),
  text(129, "Walter Kim", "2026-11-14", "Print newsletter at the library"),
  text(115, "Imani Brooks", "2026-10-26", "Through my congregation"),
  text(99, "Colin Marsh", "2026-10-12", "Text message when something is urgent"),
];

const nextTexts: TextAnswer[] = [
  text(150, "Maya Okafor", "2026-11-25", "Run a renters’ rights night in Cambridge."),
  text(148, "Jordan Brooks", "2026-11-24", "Publish what SDC heard from people and what changed because of it."),
  text(146, "Priya Nair", "2026-11-23", "More events outside the evening, I work shifts."),
  text(143, "Tomas Rivera", "2026-11-22", "Connect people who live on the same street."),
  text(140, "Aisha Haddad", "2026-11-21", "A simple way to volunteer for one hour."),
  text(137, "Liam Murphy", "2026-11-20", "Run a renters’ rights night in Kitchener."),
];

const count = (choiceId: string, name: string, n: number, retired = false): ChoiceCount => ({ choiceId, label: name, count: n, retired });
const labelOf = (qid: string, id: string) => q(qid).choices.find((c) => c.id === id)?.label ?? "";
const choiceCount = (qid: string, id: string, n: number) => count(id, labelOf(qid, id), n);
const rank = (id: string, averageRank: number, positions: number[], retired = false): RankAverage => ({
  choiceId: id,
  label: labelOf("topics", id),
  averageRank,
  // How many put it 1st, 2nd… Each person puts one topic 1st, so the 1st places add up to about everyone.
  rankedBy: positions.reduce((a, b) => a + b, 0),
  positions,
  retired,
});

const base: QuestionInsight[] = [
  {
    question: q("topics"),
    versions: [1, 2, 3],
    health: { reached: 140, answered: 122, skipped: 14, leftHere: 4, medianSeconds: 41 },
    ranks: [
      rank("housing", 2.6, [38, 24, 18, 13, 10, 8, 5, 3]),
      rank("homelessness", 3.4, [26, 25, 20, 15, 12, 9, 7, 4]),
      rank("neighbourhood", 3.9, [16, 18, 19, 18, 16, 13, 10, 7]),
      rank("lived-expertise", 4.2, [14, 15, 16, 17, 17, 15, 12, 10]),
      rank("climate", 4.4, [12, 14, 15, 16, 17, 17, 15, 12]),
      rank("grassroots", 4.9, [7, 10, 12, 14, 17, 18, 19, 17]),
      rank("research", 5.6, [4, 7, 9, 12, 14, 18, 22, 26]),
      rank("arts", 6.1, [3, 5, 6, 8, 10, 15, 24, 44], true),
    ],
  },
  {
    question: q("ways"),
    versions: [1, 2, 3],
    health: { reached: 136, answered: 128, skipped: 6, leftHere: 2, medianSeconds: 18 },
    choices: [
      choiceCount("ways", "events", 71),
      choiceCount("ways", "expertise", 52),
      choiceCount("ways", "informed", 49),
      choiceCount("ways", "campaigns", 38),
      count("other", "Other", 9),
    ],
    texts: waysOther,
  },
  {
    question: q("frequency"),
    versions: [2, 3],
    health: { reached: 89, answered: 87, skipped: 0, leftHere: 2, medianSeconds: 8 },
    choices: [choiceCount("frequency", "monthly", 39), choiceCount("frequency", "quarterly", 31), choiceCount("frequency", "big-news", 17)],
  },
  {
    question: q("location"),
    versions: [1, 2],
    health: { reached: 117, answered: 114, skipped: 0, leftHere: 3, medianSeconds: 7 },
    choices: [
      choiceCount("location", "kitchener", 38),
      choiceCount("location", "waterloo", 33),
      choiceCount("location", "cambridge", 20),
      choiceCount("location", "outside", 9),
      choiceCount("location", "woolwich", 6),
      choiceCount("location", "wilmot", 4),
      choiceCount("location", "wellesley", 3),
      choiceCount("location", "north-dumfries", 1),
    ],
  },
  {
    question: q("time"),
    versions: [1, 2, 3],
    health: { reached: 128, answered: 119, skipped: 8, leftHere: 1, medianSeconds: 12 },
    choices: [
      choiceCount("time", "few-hours", 38),
      choiceCount("time", "quick", 31),
      choiceCount("time", "depends", 27),
      choiceCount("time", "ongoing", 15),
      choiceCount("time", "informed", 8),
    ],
  },
  {
    question: q("hopes"),
    versions: [1, 2, 3],
    health: { reached: 127, answered: 87, skipped: 25, leftHere: 15, medianSeconds: 64 },
    texts: hopes,
  },
  {
    question: q("next"),
    versions: [3],
    health: { reached: 15, answered: 14, skipped: 0, leftHere: 1, medianSeconds: 22 },
    texts: nextTexts,
  },
];

const funnel = (sent: number, opened: number, started: number, finished: number): Funnel => ({ sent, opened, started, finished });
const timing = (name: string, f: Funnel): TimingBucket => ({ label: name, ...f });

const sends: SendInsight[] = [
  { id: "send-1", emailName: "Monthly update", sentOn: "2026-10-08", versionNumber: 1, ...funnel(90, 66, 47, 38) },
  { id: "send-2", emailName: "Monthly update", sentOn: "2026-10-22", versionNumber: 2, ...funnel(105, 60, 31, 24) },
  { id: "send-3", emailName: "Monthly update", sentOn: "2026-11-05", versionNumber: 2, ...funnel(140, 74, 46, 36) },
  { id: "send-4", emailName: "Monthly update", sentOn: "2026-11-19", versionNumber: 3, ...funnel(52, 30, 16, 14) },
];

const baseSends: SendsInsights = {
  total: funnel(387, 230, 140, 112),
  sends,
  byNth: [
    { nth: 1, ...funnel(150, 110, 74, 61) },
    { nth: 2, ...funnel(128, 70, 41, 32) },
    { nth: 3, ...funnel(82, 38, 19, 16) },
    { nth: 4, ...funnel(27, 12, 6, 3) },
  ],
  byWeekday: [
    timing("Monday", funnel(70, 40, 22, 17)),
    timing("Tuesday", funnel(88, 56, 34, 28)),
    timing("Wednesday", funnel(104, 66, 41, 34)),
    timing("Thursday", funnel(62, 34, 21, 17)),
    timing("Friday", funnel(41, 20, 12, 9)),
    timing("Saturday", funnel(18, 11, 8, 6)),
    // Under MIN_GROUP: counts only.
    timing("Sunday", funnel(4, 3, 2, 1)),
  ],
  byHour: [
    timing("7 am", funnel(30, 16, 8, 6)),
    timing("9 am", funnel(112, 70, 40, 33)),
    timing("11 am", funnel(84, 52, 30, 25)),
    timing("1 pm", funnel(60, 34, 22, 17)),
    timing("3 pm", funnel(48, 27, 17, 14)),
    timing("5 pm", funnel(33, 18, 13, 10)),
    timing("7 pm", funnel(20, 13, 10, 7)),
  ],
  byTenure: [
    timing("First month", funnel(140, 98, 62, 50)),
    timing("1 to 3 months", funnel(118, 60, 38, 31)),
    timing("3 to 6 months", funnel(74, 36, 22, 17)),
    timing("6 to 12 months", funnel(38, 22, 11, 9)),
    timing("Over a year", funnel(17, 14, 7, 5)),
  ],
};

export const demoAnswers: AnswersInsights = {
  headline: { completionRate: rate(112, 140), previousRate: null, started: 140, finished: 112 },
  questions: base,
};
export const demoSends: SendsInsights = baseSends;

/* ---------- Filters ---------- */

const DAY = 86_400_000;
const PERIOD_DAYS = { "30d": 30, "90d": 90, "12m": 365, all: Infinity } as const;
/** People with a tag are about this share of everyone. */
const TAG_SHARE = 0.4;

/** The share that has at least one of `n` things, when each alone is `each`. */
const anyOf = (n: number, each: number) => 1 - (1 - each) ** n;
/** How many people each membership is, next to the subscribed people the page shows by default. */
const MEMBERSHIP_SHARE = { subscribed: 1, unsubscribed: 0.2, cancelled: 0.1 } as const;
/** How common each intake location is (the member directory demo's weights). */
const LOCATION_SHARE: Record<string, number> = {
  kitchener: 0.34,
  waterloo: 0.26,
  cambridge: 0.18,
  woolwich: 0.07,
  wilmot: 0.05,
  wellesley: 0.03,
  "north-dumfries": 0.03,
  outside: 0.04,
};

/**
 * About how much of everyone the filters on people keep, so the demo numbers shrink believably as filters go on.
 * 1 with none applied; can pass 1 when Membership takes in more than subscribed people.
 */
export function demoPersonShare(f: Partial<PersonFilters>): number {
  let share = 1;
  const tags = f.tags?.length ?? 0;
  if (tags) share *= f.tagMode === "all" ? TAG_SHARE ** tags : anyOf(tags, TAG_SHARE);
  if (f.notTags?.length) share *= (1 - TAG_SHARE / 2) ** f.notTags.length;
  if (f.joined && (f.joined.from || f.joined.to)) share *= 0.5;
  if (f.membership?.length) share *= f.membership.reduce((sum, m) => sum + MEMBERSHIP_SHARE[m], 0);
  if (f.interests?.length) share *= anyOf(f.interests.length, 0.3);
  if (f.ways?.length) share *= anyOf(f.ways.length, 0.4);
  if (f.location?.length) share *= Math.min(1, f.location.reduce((sum, l) => sum + (LOCATION_SHARE[l] ?? 0.05), 0));
  if (f.availability?.length) share *= Math.min(1, f.availability.length * 0.2);
  return share;
}

function sendsIn(filters: InsightFilters): SendInsight[] {
  const days = PERIOD_DAYS[filters.period];
  const today = new Date(`${DEMO_TODAY}T12:00:00`).getTime();
  return sends.filter((s) => {
    const age = (today - new Date(`${s.sentOn}T12:00:00`).getTime()) / DAY;
    return age <= days && (filters.version === null || s.versionNumber === filters.version);
  });
}

const sumFunnel = (list: Funnel[]): Funnel =>
  list.reduce((t, s) => funnel(t.sent + s.sent, t.opened + s.opened, t.started + s.started, t.finished + s.finished), funnel(0, 0, 0, 0));

const scale = (n: number, by: number) => Math.round(n * by);
const scaleFunnel = <T extends Funnel>(row: T, by: number): T => ({
  ...row,
  sent: scale(row.sent, by),
  opened: scale(row.opened, by),
  started: scale(row.started, by),
  finished: scale(row.finished, by),
});

export function filterDemoAnswers(filters: InsightFilters & Partial<PersonFilters>, extra = 1): AnswersInsights {
  // The old single tag still narrows when there's no tag list (InsightFilters alone).
  const tag = (filters.tags ? demoPersonShare(filters) : filters.tag ? TAG_SHARE : 1) * extra;
  const kept = sumFunnel(sendsIn(filters));
  const by = (kept.started / baseSends.total.started) * tag;
  const started = scale(kept.started, tag);
  const finished = scale(kept.finished, tag);
  const questions = base
    .filter((x) => filters.version === null || x.versions.includes(filters.version))
    .map((x): QuestionInsight => {
      const h = x.health;
      const reached = scale(h.reached, by);
      return {
        ...x,
        health: {
          reached,
          answered: scale(h.answered, by),
          skipped: scale(h.skipped, by),
          leftHere: scale(h.leftHere, by),
          medianSeconds: reached >= MIN_GROUP ? h.medianSeconds : null,
        },
        choices: x.choices?.map((c) => ({ ...c, count: scale(c.count, by) })),
        ranks: x.ranks?.map((r) => {
          const rankedBy = scale(r.rankedBy, by);
          return { ...r, rankedBy, averageRank: rankedBy >= MIN_GROUP ? r.averageRank : null, positions: r.positions?.map((n) => scale(n, by)) };
        }),
        texts: x.texts?.slice(0, Math.ceil(x.texts.length * by)),
      };
    });
  return {
    headline: {
      completionRate: rate(finished, started),
      // Nothing comes before "all time" to compare with.
      previousRate: filters.period === "all" ? null : 0.74,
      started,
      finished,
    },
    questions,
  };
}

export function filterDemoSends(filters: InsightFilters & Partial<PersonFilters>, extra = 1): SendsInsights {
  // The old single tag still narrows when there's no tag list (InsightFilters alone).
  const tag = (filters.tags ? demoPersonShare(filters) : filters.tag ? TAG_SHARE : 1) * extra;
  const list = sendsIn(filters);
  const total = sumFunnel(list);
  const by = (total.sent / baseSends.total.sent) * tag;
  return {
    total: scaleFunnel(total, tag),
    sends: list.map((s) => scaleFunnel(s, tag)),
    byNth: baseSends.byNth.map((row) => scaleFunnel(row, by)),
    byWeekday: baseSends.byWeekday.map((row) => scaleFunnel(row, by)),
    byHour: baseSends.byHour.map((row) => scaleFunnel(row, by)),
    byTenure: baseSends.byTenure.map((row) => scaleFunnel(row, by)),
  };
}
