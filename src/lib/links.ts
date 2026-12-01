/*
 * Every link to an admin page, and the search params each page reads. Pages read and write their own params with
 * the same definitions, so a link and the page it opens can't drift apart. Never hand-build an admin query string.
 *
 * Shared rules: defaults never appear in the URL; lists are comma separated (a comma or % in a value is escaped
 * as %2C / %25); `q` is search; `sort=<column>` ascending, `sort=-<column>` descending; `tab` is the open tab; the
 * open item is a singular noun.
 *
 *   Page               Param        Values
 *   /admin/people      person       a person id. With the panel open the URL is only ?person=<id>
 *                      q            search text
 *                      tags         tag names                     notTags   tag names (people without them)
 *                      tier         tier names                    membership  subscribed,unsubscribed,cancelled,unpaid
 *                                                                              (default: subscribed)
 *                      joined       2025-01-01..2025-06-30 | 2025-01-01.. | ..2025-06-30 | <2025-03-01 | >2025-03-01
 *                      sort         name | email | tier | contribution | joined | emailed | referred, -name for
 *                                   descending (default: name)
 *                      page         2 and up
 *                      Columns shown stay in this browser (localStorage), not the URL.
 *                      Old links still read: sort=value, dir=asc|desc, nottags=, tag= (repeated), /admin/members.
 *   /admin/payments    tab          transactions | tiers (default: overview)
 *                      range        2026-01..2026-03 | 2026-11 | all (default: the last 12 months)
 *                      on           a chart column: 2026-11-08 | 2026-03 | 2025
 *                      Transactions only (a link with any of these opens that tab):
 *                      q, tier (ids), type (membership,gifted,declined,chargeback), status (matched,unmatched),
 *                      method (online,etransfer,cash,cheque),
 *                      page, payment (an open payment id)
 *   /admin/outbox      tab          all | couldnt-send (default: For review)
 *                      email        an open send id
 *   /admin/automatic-emails
 *                      email        an open automatic email id
 *                      tab          drafts | trash (default: published)
 *                      q            search text
 *                      tags         tag names                     notTags   tag names
 *                      tier         a tier name                   notTier   tier names
 *                      page         2 and up
 *                      Old links still read: has= and not= (repeated), notTier= (repeated), /admin/automatic-emails/<id>.
 *   /admin/community-survey
 *                      see src/features/community-survey/view.ts (tab, response, tags, notTags, membership, ...)
 *   /admin/tags, /admin/signup-links, /admin/join-page, /admin/settings: no view params.
 */
import { parseSurveyView, surveyHref } from "@/features/community-survey/view";

export const PATHS = {
  people: "/admin/people",
  payments: "/admin/payments",
  outbox: "/admin/outbox",
  automaticEmails: "/admin/automatic-emails",
  tags: "/admin/tags",
  signupLinks: "/admin/signup-links",
  joinPage: "/admin/join-page",
  communitySurvey: "/admin/community-survey",
  settings: "/admin/settings",
} as const;

/* ---------- shared encoding ---------- */

const esc = (v: string) => v.replace(/%/g, "%25").replace(/,/g, "%2C");
const unesc = (v: string) => v.replace(/%2C/gi, ",").replace(/%25/g, "%");
/** A list as one param value. */
export const toList = (values: readonly string[]) => values.map(esc).join(",");
/** A list param back to its values. Each occurrence of a repeated param counts too (?tags=a&tags=b). */
export function fromList(params: URLSearchParams, name: string): string[] {
  return params.getAll(name).flatMap((raw) => raw.split(",").map(unesc)).filter(Boolean);
}
/** Commas stay readable in the address bar. */
const readable = (query: string) => query.replace(/%2C/gi, ",");
/** `path?query`, or the bare path when there's nothing to say. */
export function withQuery(path: string, params: URLSearchParams) {
  const query = readable(params.toString());
  return query ? `${path}?${query}` : path;
}

export interface Sort<C extends string> {
  column: C;
  desc: boolean;
}
const sortToParam = <C extends string>(s: Sort<C>) => `${s.desc ? "-" : ""}${s.column}`;
function sortFromParam<C extends string>(raw: string | null, columns: readonly C[]): Sort<C> | null {
  if (!raw) return null;
  const desc = raw.startsWith("-");
  const column = (desc ? raw.slice(1) : raw) as C;
  return columns.includes(column) ? { column, desc } : null;
}

/* ---------- People ---------- */

export const PEOPLE_SORT_COLUMNS = ["name", "email", "tags", "tier", "contribution", "joined", "emailed", "referred"] as const;
export type PeopleSortColumn = (typeof PEOPLE_SORT_COLUMNS)[number];
export const DEFAULT_PEOPLE_MEMBERSHIP = ["subscribed"];

export interface PeopleView {
  /** The person whose panel is open. When set, the link carries nothing else. */
  person?: string | null;
  q?: string;
  tags?: string[];
  notTags?: string[];
  tier?: string[];
  membership?: string[];
  /** The joined rule as written in the URL (see the table above). */
  joined?: string;
  sort?: Sort<PeopleSortColumn> | null;
  page?: number;
}

const PEOPLE_PARAMS = ["person", "q", "tags", "notTags", "tier", "membership", "joined", "sort", "page"];
/** Old params: still read, and gone from the URL on the next write. The intake-form ones were never read. */
const PEOPLE_OLD_PARAMS = ["dir", "nottags", "tag", "interests", "help", "location", "availability"];
const isDefaultPeopleMembership = (v: readonly string[]) =>
  !v.length || (v.length === DEFAULT_PEOPLE_MEMBERSHIP.length && DEFAULT_PEOPLE_MEMBERSHIP.every((m) => v.includes(m)));

/** Writes People's view into `params`, keeping params People doesn't own (the State lab's, say). */
export function writePeopleParams(params: URLSearchParams, view: PeopleView) {
  for (const k of [...PEOPLE_PARAMS, ...PEOPLE_OLD_PARAMS]) params.delete(k);
  // An open panel's URL is the person alone, so a shared link means just them.
  if (view.person) {
    params.set("person", view.person);
    return params;
  }
  if (view.q?.trim()) params.set("q", view.q.trim());
  if (view.tags?.length) params.set("tags", toList(view.tags));
  if (view.notTags?.length) params.set("notTags", toList(view.notTags));
  if (view.tier?.length) params.set("tier", toList(view.tier));
  if (view.membership && !isDefaultPeopleMembership(view.membership)) params.set("membership", toList(view.membership));
  if (view.joined) params.set("joined", view.joined);
  if (view.sort && (view.sort.column !== "name" || view.sort.desc)) params.set("sort", sortToParam(view.sort));
  if (view.page && view.page > 1) params.set("page", String(view.page));
  return params;
}

/** Reads People's params, old forms included. Values are as written; the page checks them against its lists. */
export function readPeopleParams(params: URLSearchParams): PeopleView {
  const view: PeopleView = {};
  const person = params.get("person");
  if (person) view.person = person;
  const q = params.get("q");
  if (q) view.q = q;
  const tags = [...fromList(params, "tags"), ...fromList(params, "tag")];
  if (tags.length) view.tags = tags;
  const notTags = [...fromList(params, "notTags"), ...fromList(params, "nottags")];
  if (notTags.length) view.notTags = notTags;
  const tier = fromList(params, "tier");
  if (tier.length) view.tier = tier;
  const membership = fromList(params, "membership");
  if (membership.length) view.membership = membership;
  const joined = params.get("joined");
  if (joined) view.joined = joined;
  // Old links: sort=value (the contribution column's old name) with dir=asc|desc.
  let sortRaw = params.get("sort");
  if (sortRaw && params.has("dir")) sortRaw = `${params.get("dir") === "desc" ? "-" : ""}${sortRaw.replace(/^-/, "")}`;
  if (sortRaw) sortRaw = sortRaw.replace(/^(-?)value$/, "$1contribution");
  const sort = sortFromParam(sortRaw, PEOPLE_SORT_COLUMNS);
  if (sort) view.sort = sort;
  const page = Math.floor(Number(params.get("page")));
  if (page > 1) view.page = page;
  return view;
}

/** A link to People: `peopleHref({ person })` for someone's panel, or a filtered list. */
export const peopleHref = (view: PeopleView = {}) => withQuery(PATHS.people, writePeopleParams(new URLSearchParams(), view));

/** The same params in the current form, People's old ones rewritten. Params People doesn't own are kept. */
export function normalizePeopleParams(params: URLSearchParams) {
  return writePeopleParams(new URLSearchParams(params), readPeopleParams(params));
}

/* ---------- Payments ---------- */

export type PaymentsTab = "overview" | "transactions" | "tiers";

export interface PaymentsView {
  tab?: PaymentsTab;
  /** "2026-01..2026-03", "2026-11" or "all"; the default (the last 12 months) is left out. */
  range?: string | null;
  on?: string | null;
  q?: string;
  tier?: string[];
  type?: string[];
  status?: string[];
  method?: string[];
  page?: number;
  payment?: string | null;
}

const PAYMENTS_PARAMS = ["range", "tab", "on", "q", "tier", "type", "status", "method", "page", "payment"];

/** Writes Payments' view into `params`, keeping params Payments doesn't own. */
export function writePaymentsParams(params: URLSearchParams, view: PaymentsView) {
  for (const k of PAYMENTS_PARAMS) params.delete(k);
  const transactionsOnly = Boolean(view.q || view.tier?.length || view.type?.length || view.status?.length || view.method?.length || view.payment || (view.page ?? 1) > 1);
  const tab = view.tab ?? (transactionsOnly ? "transactions" : "overview");
  if (view.range) params.set("range", view.range);
  if (tab !== "overview") params.set("tab", tab);
  if (view.on) params.set("on", view.on);
  if (tab === "transactions") {
    if (view.q) params.set("q", view.q);
    if (view.tier?.length) params.set("tier", view.tier.join(","));
    if (view.type?.length) params.set("type", view.type.join(","));
    if (view.status?.length) params.set("status", view.status.join(","));
    if (view.method?.length) params.set("method", view.method.join(","));
    if (view.page && view.page > 1) params.set("page", String(view.page));
    if (view.payment) params.set("payment", view.payment);
  }
  return params;
}

/** A link to Payments. Any Transactions filter (q, type, payment...) opens the Transactions tab. */
export const paymentsHref = (view: PaymentsView = {}) => withQuery(PATHS.payments, writePaymentsParams(new URLSearchParams(), view));

/* ---------- Outbox ---------- */

export type OutboxTab = "all" | "couldnt-send";
export const outboxHref = ({ tab, email }: { tab?: OutboxTab | null; email?: string | null } = {}) => {
  const params = new URLSearchParams();
  if (tab) params.set("tab", tab);
  if (email) params.set("email", email);
  return withQuery(PATHS.outbox, params);
};

/* ---------- Automatic emails ---------- */

export interface AutomaticEmailsView {
  tab?: string | null;
  q?: string;
  tags?: string[];
  notTags?: string[];
  tier?: string | null;
  notTier?: string[];
  page?: number;
  /** The email open in the editor. */
  email?: string | null;
}

const AUTOMATIC_EMAILS_PARAMS = ["email", "tab", "q", "tags", "notTags", "tier", "notTier", "page"];
const AUTOMATIC_EMAILS_OLD_PARAMS = ["has", "not"];

export function writeAutomaticEmailsParams(params: URLSearchParams, view: AutomaticEmailsView) {
  for (const k of [...AUTOMATIC_EMAILS_PARAMS, ...AUTOMATIC_EMAILS_OLD_PARAMS]) params.delete(k);
  if (view.email) params.set("email", view.email);
  if (view.tab && view.tab !== "published") params.set("tab", view.tab);
  if (view.q?.trim()) params.set("q", view.q.trim());
  if (view.tags?.length) params.set("tags", toList(view.tags));
  if (view.notTags?.length) params.set("notTags", toList(view.notTags));
  if (view.tier) params.set("tier", view.tier);
  const notTier = (view.notTier ?? []).filter((t) => t !== view.tier);
  if (notTier.length) params.set("notTier", toList(notTier));
  if (view.page && view.page > 1) params.set("page", String(view.page));
  return params;
}

/** Reads the list's params, old forms (repeated has= / not= / notTier=) included. */
export interface AutomaticEmailsParams {
  email: string | null;
  tab: string;
  q: string;
  tags: string[];
  notTags: string[];
  tier: string | null;
  notTier: string[];
  page: number;
}
export function readAutomaticEmailsParams(params: URLSearchParams): AutomaticEmailsParams {
  const page = Math.floor(Number(params.get("page")));
  return {
    email: params.get("email"),
    tab: params.get("tab") ?? "published",
    q: params.get("q") ?? "",
    tags: [...fromList(params, "tags"), ...params.getAll("has")],
    notTags: [...fromList(params, "notTags"), ...params.getAll("not")],
    tier: params.get("tier"),
    notTier: fromList(params, "notTier"),
    page: page > 1 ? page : 1,
  };
}

/** True when the URL uses an old form, so the page rewrites it. */
export const hasOldAutomaticEmailsParams = (params: URLSearchParams) =>
  AUTOMATIC_EMAILS_OLD_PARAMS.some((k) => params.has(k)) || params.getAll("notTier").length > 1;

export const automaticEmailsHref = (view: Omit<AutomaticEmailsView, "email"> = {}) =>
  withQuery(PATHS.automaticEmails, writeAutomaticEmailsParams(new URLSearchParams(), view));
/** One automatic email, open in its editor. */
export const automaticEmailHref = (id: string) => withQuery(PATHS.automaticEmails, writeAutomaticEmailsParams(new URLSearchParams(), { email: id }));

/* ---------- the rest ---------- */

export const tagsHref = () => PATHS.tags;
export const signupLinksHref = ({ create }: { create?: boolean } = {}) => (create ? `${PATHS.signupLinks}?create=1` : PATHS.signupLinks);
/** A survey response, open on the Responses tab. */
export const surveyResponseHref = (id: string) =>
  surveyHref(parseSurveyView(new URLSearchParams()), { tab: "responses", response: id }, PATHS.communitySurvey);
