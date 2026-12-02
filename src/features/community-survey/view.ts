/**
 * The Community survey's view state as search params, so any view can be bookmarked, shared or reopened.
 *
 *   tab           answers | sends | questions | responses   (default: answers, left out)
 *   version       2                                          a version number (default: the newest; one at a time)
 *   period        30d | 90d | 12m | all                      (default: all, left out)
 *   tags          tag ids, comma separated                   (default: everyone; the old single `tag` still reads)
 *   tagMode       all                                        (default: any, left out; only with two tags or more)
 *   notTags       tag ids, comma separated                   people with none of them
 *   joined        before:2026-01-31 | after:2026-01-31 | between:2026-01-01:2026-01-31 (either date may be empty)
 *   membership    subscribed,unsubscribed,cancelled          (default: subscribed, left out)
 *   interests     intake form choice ids, comma separated    (src/features/intake/copy.ts)
 *   ways          intake form choice ids
 *   location      intake form choice ids
 *   availability  intake form choice ids
 *   status        finished | unfinished                      (Responses)
 *   question      a question id                              (Responses, from the Answers tab)
 *   choice        a choice id                                (Responses, with question)
 *   leftAt        a question id                              (Responses: unfinished people who stopped there)
 *   nth           1 and up                                   (Responses, from the Sends tab)
 *   page          2 and up                                   (Responses; 1 is left out)
 *   response      the response whose details are open        (Responses)
 *
 * Anything invalid falls back to its default without a message. Defaults never appear in the URL.
 * Plain functions only, so the server route and the browser share them. Import from url.ts.
 */
import { locationChoices, OTHER, otherLabel, timeChoices, topicChoices, wayChoices, type Choice } from "@/features/intake/copy";
import {
  DEFAULT_PERIOD,
  DEFAULT_TAB,
  MEMBERSHIPS,
  NO_JOINED,
  NO_PERSON_FILTERS,
  PERIODS,
  RESPONSE_STATUSES,
  TABS,
  TAG_MODES,
  isDefaultMembership,
  type JoinedRule,
  type Membership,
  type Period,
  type PersonFilters,
  type ResponseFilters,
  type SurveyInsightFilters,
  type SurveyTab,
} from "./model";

/** Everything the page can show: the filters every tab shares, the drill-down the Responses tab adds, and the open response. */
export interface SurveyView extends Omit<ResponseFilters, "tag">, PersonFilters {
  tab: SurveyTab;
  /** The response whose details are open, or null. */
  response: string | null;
}

export type SearchParamsInput = URLSearchParams | Record<string, string | string[] | undefined>;

export type IntakeFilterKey = "interests" | "ways" | "location" | "availability";

/** The intake form's choices for each intake filter, in the form's order. Ways to help has an Other answer too. */
export const INTAKE_FILTER_CHOICES: Record<IntakeFilterKey, Choice[]> = {
  interests: topicChoices,
  ways: wayChoices.some((c) => c.id === OTHER) ? wayChoices : [...wayChoices, { id: OTHER, label: otherLabel }],
  location: locationChoices,
  availability: timeChoices,
};

const DEFAULT_VIEW: SurveyView = {
  tab: DEFAULT_TAB,
  period: DEFAULT_PERIOD,
  version: null,
  ...NO_PERSON_FILTERS,
  status: null,
  question: null,
  choice: null,
  leftAt: null,
  nth: null,
  page: 1,
  response: null,
};

/** The patch that takes every shared filter back to its default (the Responses tab's own filters stay). */
export const CLEARED_FILTERS: Partial<SurveyView> = { period: DEFAULT_PERIOD, version: null, ...NO_PERSON_FILTERS };

/** True for a param the survey view owns; anything else in the address (the design State lab's `lab`) isn't ours to drop. */
export const isSurveyParam = (name: string) => name in DEFAULT_VIEW || name === "tag";

function reader(input: SearchParamsInput) {
  return (name: string): string | null => {
    // An empty value ("?tags=") means nothing, the same as in the plain-object form below.
    if (input instanceof URLSearchParams) return input.get(name) || null;
    const value = input[name];
    const first = Array.isArray(value) ? value[0] : value;
    return first ? first : null;
  };
}

/** A whole number from 1 to 100,000. Anything else in a hand-edited link is ignored, so it never reaches the database. */
const whole = (text: string | null): number | null => {
  const n = Number(text);
  return text !== null && Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : null;
};

/** A comma-separated list, each value once, empty parts dropped. With `allowed`, anything else is dropped too. */
function list(text: string | null, allowed?: readonly string[]): string[] {
  if (!text) return [];
  const values = text
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  return [...new Set(allowed ? values.filter((v) => allowed.includes(v)) : values)];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isoOrEmpty = (text: string | undefined) => (text && ISO_DATE.test(text) && !Number.isNaN(Date.parse(text)) ? text : "");

/** "before:2026-01-31", "after:…", "between:from:to". Anything else, or no date at all, is no rule. */
function parseJoined(text: string | null): JoinedRule {
  if (!text) return NO_JOINED;
  const [op, from, to] = text.split(":");
  if (op === "before" || op === "after") {
    const date = isoOrEmpty(from);
    return date ? { op, from: date, to: "" } : NO_JOINED;
  }
  if (op === "between") {
    const rule: JoinedRule = { op, from: isoOrEmpty(from), to: isoOrEmpty(to) };
    return rule.from || rule.to ? rule : NO_JOINED;
  }
  return NO_JOINED;
}

function joinedText(rule: JoinedRule): string | null {
  if (rule.op === "between") return rule.from || rule.to ? `between:${rule.from}:${rule.to}` : null;
  return rule.from ? `${rule.op}:${rule.from}` : null;
}

/** Only the Responses tab has these; on any other tab they mean nothing. */
function withoutDrillDown(view: SurveyView): SurveyView {
  return { ...view, status: null, question: null, choice: null, leftAt: null, nth: null, page: 1, response: null };
}

function tidy(view: SurveyView): SurveyView {
  let next = view.tab === "responses" ? view : withoutDrillDown(view);
  // A choice only means something on its question; "all of" only with two tags or more; ticking no membership is the default.
  if (!next.question && next.choice !== null) next = { ...next, choice: null };
  if (next.tags.length < 2 && next.tagMode !== "any") next = { ...next, tagMode: "any" };
  if (!next.membership.length) next = { ...next, membership: [...NO_PERSON_FILTERS.membership] };
  return next;
}

const ids = (choices: Choice[]) => choices.map((c) => c.id);

export function parseSurveyView(input: SearchParamsInput): SurveyView {
  const get = reader(input);
  const tabText = get("tab");
  const periodText = get("period");
  const statusText = get("status");
  const tagModeText = get("tagMode");
  return tidy({
    tab: TABS.find((t) => t === tabText) ?? DEFAULT_VIEW.tab,
    period: PERIODS.find((p) => p === periodText) ?? DEFAULT_VIEW.period,
    version: whole(get("version")),
    tags: list(get("tags") ?? get("tag")),
    tagMode: TAG_MODES.find((m) => m === tagModeText) ?? "any",
    notTags: list(get("notTags")),
    joined: parseJoined(get("joined")),
    membership: list(get("membership"), MEMBERSHIPS) as Membership[],
    interests: list(get("interests"), ids(INTAKE_FILTER_CHOICES.interests)),
    ways: list(get("ways"), ids(INTAKE_FILTER_CHOICES.ways)),
    location: list(get("location"), ids(INTAKE_FILTER_CHOICES.location)),
    availability: list(get("availability"), ids(INTAKE_FILTER_CHOICES.availability)),
    status: RESPONSE_STATUSES.find((s) => s === statusText) ?? null,
    question: get("question"),
    choice: get("choice"),
    leftAt: get("leftAt"),
    nth: whole(get("nth")),
    page: whole(get("page")) ?? 1,
    response: get("response"),
  });
}

/** The query string for `view`, with every default left out. No leading "?". */
export function surveySearch(view: SurveyView): string {
  const v = tidy(view);
  const params = new URLSearchParams();
  const set = (name: string, value: string | number | null, fallback: string | number | null = null) => {
    if (value !== null && value !== fallback) params.set(name, String(value));
  };
  const setList = (name: string, values: readonly string[]) => {
    if (values.length) params.set(name, values.join(","));
  };
  set("tab", v.tab, DEFAULT_VIEW.tab);
  set("version", v.version);
  set("period", v.period, DEFAULT_VIEW.period);
  setList("tags", v.tags);
  set("tagMode", v.tagMode, "any");
  setList("notTags", v.notTags);
  set("joined", joinedText(v.joined));
  if (!isDefaultMembership(v.membership)) setList("membership", MEMBERSHIPS.filter((m) => v.membership.includes(m)));
  setList("interests", v.interests);
  setList("ways", v.ways);
  setList("location", v.location);
  setList("availability", v.availability);
  set("status", v.status);
  set("question", v.question);
  set("choice", v.choice);
  set("leftAt", v.leftAt);
  set("nth", v.nth);
  set("page", v.page, 1);
  set("response", v.response);
  return params.toString();
}

/**
 * The link to `view` with `patch` applied. Changing anything but the page or the open response starts
 * the list over: back to page 1 with no response open. Pass `pathname` for an absolute link; without it
 * the link is relative ("?tab=sends") and keeps whatever page it's on.
 */
export function surveyHref(view: SurveyView, patch: Partial<SurveyView> = {}, pathname = ""): string {
  const resets = Object.keys(patch).some((key) => key !== "page" && key !== "response");
  const next = { ...view, ...(resets ? { page: 1, response: null } : {}), ...patch };
  const search = surveySearch(next);
  return search ? `${pathname}?${search}` : pathname || "?";
}

/** The filters on people alone, out of a view. */
export function personFilters(view: PersonFilters): PersonFilters {
  return {
    tags: view.tags,
    tagMode: view.tagMode,
    notTags: view.notTags,
    joined: view.joined,
    membership: view.membership,
    interests: view.interests,
    ways: view.ways,
    location: view.location,
    availability: view.availability,
  };
}

/**
 * The filters the insight seams take. The RPCs only read period, version and one tag today (the first chosen);
 * the rest is there for the demo and for when the RPCs take it (docs/backend/community-survey.md).
 */
export function insightFilters(view: SurveyView, latestVersion: number): SurveyInsightFilters {
  // One version at a time: no version in the address means the newest. 0 (nothing published) means none to pin.
  return { period: view.period, version: view.version !== null && (latestVersion === 0 || view.version <= latestVersion) ? view.version : latestVersion || null, tag: view.tags[0] ?? null, ...personFilters(view) };
}

/** The filters the responses seam takes: the drill-down plus the same shared filters. */
export function responseFilters(view: SurveyView, latestVersion: number): ResponseFilters & PersonFilters {
  return {
    ...insightFilters(view, latestVersion),
    status: view.status,
    question: view.question,
    choice: view.choice,
    leftAt: view.leftAt,
    nth: view.nth,
    page: view.page,
  };
}

/** True when any filter on people narrows the view (not the version or the period). */
export function isPersonFiltered(f: PersonFilters): boolean {
  return (
    f.tags.length > 0 ||
    f.notTags.length > 0 ||
    Boolean(f.joined.from || f.joined.to) ||
    !isDefaultMembership(f.membership) ||
    f.interests.length > 0 ||
    f.ways.length > 0 ||
    f.location.length > 0 ||
    f.availability.length > 0
  );
}

/** True when the version, the period or any filter on people narrows the view. */
export function isFiltered(view: SurveyView): boolean {
  return view.period !== DEFAULT_PERIOD || view.version !== null || isPersonFiltered(view);
}

/**
 * The view with the version dropped when it's the newest published (a drill-down link names it outright) or one the
 * survey doesn't have (above the newest, from an old or hand-edited link, or any version before the first publish),
 * so it reads as the default and not as a filter: no Clear filters.
 */
export function normaliseView(view: SurveyView, latestVersion: number): SurveyView {
  return view.version !== null && view.version >= latestVersion ? { ...view, version: null } : view;
}

/**
 * Which filters the page's data honours: every one (the demo data), or only the version, the period and one tag (the
 * real page, until the RPCs take the rest: docs/backend/community-survey.md).
 */
export type FilterSupport = "all" | "oneTag";

/** The view with every filter the page can't apply set back to its default, so an old link never reads as filtered by one. */
export function supportedView(view: SurveyView, support: FilterSupport): SurveyView {
  return support === "all" ? view : { ...view, ...NO_PERSON_FILTERS, tags: view.tags.slice(0, 1) };
}

export type { Period };
