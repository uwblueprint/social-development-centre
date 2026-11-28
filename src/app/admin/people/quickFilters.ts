import type { DateRule } from "@/components/ui/DateRulePicker";
import { DEMO_DATA } from "@/lib/demoData";
import { readPeopleParams, writePeopleParams, type PeopleSortColumn } from "@/lib/links";

/*
 * Quick filters typed into the People search box, Gmail style: `tag:speaker membership:unsubscribed,cancelled`.
 * Pure text in, plain data out (no React), so the grammar is easy to read, test and port to the server.
 *
 *   tag:Board,Volunteer        people with any of these tags         (alias tags:)
 *   -tag:"Do not contact"      people without these tags
 *   membership:cancelled       subscribed, unsubscribed, cancelled or all
 *   tier:Champion,"No tier"    people on any of these tiers
 *   joined:2025                a year, a month (2025-03), a day, >date (after), <date (before), a..b (between)
 *
 * Keys and values ignore case. Values can be a start of the name ("uns"), and names with spaces go in quotes.
 */

export type QuickField = "tags" | "notTags" | "membership" | "tier" | "joined";

/** The filter values the grammar can set. Structurally the same as the screen's `Filters`. */
export interface QuickFilters {
  joined: DateRule;
  tags: string[];
  tagMode: "any" | "all";
  notTags: string[];
  membership: string[];
  tier: string[];
}

/** What can be typed after a key. */
export interface Vocabulary {
  tags: string[];
  membership: { value: string; label: string }[];
  /** Tier names, "No tier" included. */
  tier: string[];
}

interface Operator {
  key: string;
  aliases: string[];
  field: QuickField;
  /** Written `-key:` */
  minus?: boolean;
  /** For messages: "No {noun} called ..." */
  noun: string;
}

const OPERATORS: Operator[] = [
  { key: "tag", aliases: ["tags"], field: "tags", noun: "tag" },
  { key: "tag", aliases: ["tags"], field: "notTags", minus: true, noun: "tag" },
  { key: "membership", aliases: [], field: "membership", noun: "membership" },
  { key: "tier", aliases: ["tiers"], field: "tier", noun: "tier" },
  { key: "joined", aliases: [], field: "joined", noun: "date" },
];

/** The keys offered by Tab, in the order they are tried. */
const KEYS = ["tag", "membership", "tier", "joined"];

function findOperator(minus: boolean, key: string): Operator | undefined {
  const k = key.toLowerCase();
  return OPERATORS.find((o) => Boolean(o.minus) === minus && (o.key === k || o.aliases.includes(k)));
}

/* ---------- reading the text ---------- */

interface Token {
  raw: string;
  start: number;
}

/** Splits on spaces outside double quotes. */
function tokenize(text: string): Token[] {
  const out: Token[] = [];
  let start = -1;
  let quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (ch === undefined || (!quoted && /\s/.test(ch))) {
      if (start >= 0) out.push({ raw: text.slice(start, i), start });
      start = -1;
      continue;
    }
    if (start < 0) start = i;
    if (ch === '"') quoted = !quoted;
  }
  return out;
}

const unquote = (s: string) => s.replace(/"/g, "");
const quoteIfNeeded = (s: string) => (/[\s,"]/.test(s) ? `"${s.replace(/"/g, "")}"` : s);

/** `-tag:Board` or `membership:x`, when the key is one the grammar knows. Anything else is plain search text. */
function parseOperator(raw: string): { op: Operator; minus: boolean; value: string } | null {
  const m = /^(-?)([A-Za-z]+):([\s\S]*)$/.exec(raw);
  if (!m) return null;
  const op = findOperator(m[1] === "-", m[2]);
  return op ? { op, minus: m[1] === "-", value: m[3] } : null;
}

/** Values split on commas outside quotes, without the quotes. */
function splitValues(value: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (const ch of value) {
    if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim()).filter(Boolean);
}

/** The search words left once the filter operators are taken out. This is what filters the list as you type. */
export function plainSearch(text: string): string {
  return tokenize(text)
    .filter((t) => !parseOperator(t.raw))
    .map((t) => unquote(t.raw))
    .join(" ");
}

export const hasOperators = (text: string) => tokenize(text).some((t) => parseOperator(t.raw));

/** A name from the list: the exact name, else the only name starting with it, else the only one with a word starting with it. */
function resolve(list: string[], typed: string): string | null {
  const t = typed.trim().toLowerCase();
  if (!t) return null;
  const exact = list.find((x) => x.toLowerCase() === t);
  if (exact) return exact;
  const starts = list.filter((x) => x.toLowerCase().startsWith(t));
  if (starts.length === 1) return starts[0];
  if (starts.length > 1) return null;
  const words = list.filter((x) => x.toLowerCase().split(/\s+/).some((w) => w.startsWith(t)));
  return words.length === 1 ? words[0] : null;
}

/* ---------- dates ---------- */

const pad = (n: number) => String(n).padStart(2, "0");

/** The first and last day of "2025", "2025-03" or "2025-03-14". Null when it isn't a real date. */
function period(s: string): { start: string; end: string } | null {
  const m = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(s.trim());
  if (!m) return null;
  const y = Number(m[1]);
  if (y < 1900 || y > 2200) return null;
  if (m[2] === undefined) return { start: `${m[1]}-01-01`, end: `${m[1]}-12-31` };
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return null;
  const last = new Date(y, mo, 0).getDate();
  if (m[3] === undefined) return { start: `${m[1]}-${pad(mo)}-01`, end: `${m[1]}-${pad(mo)}-${pad(last)}` };
  const d = Number(m[3]);
  if (d < 1 || d > last) return null;
  const day = `${m[1]}-${pad(mo)}-${pad(d)}`;
  return { start: day, end: day };
}

/** `2025`, `2025-03`, `2025-03-14`, `>2025-03-01`, `<2025-06`, `2025-01..2025-06`, `..2025-06`, `2025-01..`. */
export function parseJoined(value: string): DateRule | null {
  const v = value.trim();
  if (v.startsWith(">") || v.startsWith("<")) {
    const p = period(v.slice(1));
    if (!p) return null;
    return v[0] === ">" ? { op: "after", from: p.end, to: "" } : { op: "before", from: p.start, to: "" };
  }
  if (v.includes("..")) {
    const [a, b, ...more] = v.split("..");
    if (more.length || (!a.trim() && !b.trim())) return null;
    const pa = a.trim() ? period(a) : null;
    const pb = b.trim() ? period(b) : null;
    if ((a.trim() && !pa) || (b.trim() && !pb)) return null;
    return { op: "between", from: pa?.start ?? "", to: pb?.end ?? "" };
  }
  const p = period(v);
  return p ? { op: "between", from: p.start, to: p.end } : null;
}

/* ---------- applying ---------- */

export interface QuickResult {
  /** The filters to set (each replaces what that filter held). */
  set: Partial<Pick<QuickFilters, QuickField>>;
  /** What stays in the search box: plain words, plus any operator that couldn't be read. */
  rest: string;
  /** The first thing that couldn't be read, in a short sentence. Empty when everything applied. */
  problem: string;
}

/* Real data has no cancelled memberships yet (launch-gaps/people.md), so only the demo offers it. */
const MEMBERSHIP_HELP = DEMO_DATA ? "Try subscribed, unsubscribed or cancelled" : "Try subscribed or unsubscribed";

/** Reads every operator in the text. Plain words and operators that couldn't be read stay in `rest`. */
export function applyQuick(text: string, vocab: Vocabulary): QuickResult {
  const set: QuickResult["set"] = {};
  const keep: string[] = [];
  const problems: string[] = [];
  for (const token of tokenize(text)) {
    const parsed = parseOperator(token.raw);
    if (!parsed) {
      keep.push(token.raw);
      continue;
    }
    const { op, minus, value } = parsed;
    const label = `${minus ? "-" : ""}${op.key}:`;
    if (op.field === "joined") {
      const rule = value.trim() ? parseJoined(unquote(value)) : null;
      if (rule) set.joined = rule;
      else {
        keep.push(token.raw);
        problems.push(value.trim() ? "Couldn't read that date. Try 2025, 2025-03 or >2025-03-01" : `Add a date after ${label}`);
      }
      continue;
    }
    const typed = splitValues(value);
    if (!typed.length) {
      keep.push(token.raw);
      problems.push(`Add a value after ${label}`);
      continue;
    }
    const good: string[] = [];
    const bad: string[] = [];
    for (const v of typed) {
      if (op.field === "membership") {
        if (v.toLowerCase() === "all") {
          good.push(...vocab.membership.map((m) => m.value));
          continue;
        }
        const hit = resolve(vocab.membership.map((m) => m.value), v);
        if (hit) good.push(hit);
        else {
          bad.push(v);
          problems.push(`"${v}" isn't a membership. ${MEMBERSHIP_HELP}`);
        }
        continue;
      }
      const list = op.field === "notTags" ? vocab.tags : vocab[op.field as "tags" | "tier"];
      const hit = resolve(list, v);
      if (hit) good.push(hit);
      else {
        bad.push(v);
        problems.push(`No ${op.noun} called "${v}"`);
      }
    }
    if (good.length) {
      // The same key twice in one go adds up; a key already set on the screen is replaced.
      const field = op.field as Exclude<QuickField, "joined">;
      set[field] = Array.from(new Set([...(set[field] ?? []), ...good]));
    }
    if (bad.length) keep.push(`${label}${bad.map(quoteIfNeeded).join(",")}`);
  }
  return { set, rest: keep.join(" "), problem: problems[0] ?? "" };
}

/* ---------- Tab completion ---------- */

export interface Completion {
  /** Shown faintly after the text. */
  ending: string;
  /** The whole text after accepting. */
  next: string;
  /** A filter's name ("tag", "mem…"): accepting opens that filter instead of typing `key:` (PM, 24 Nov), and
      `next` is the text with the word taken out. */
  openFilter?: QuickField;
}

const byName = (a: string, b: string) => a.localeCompare(b);

/**
 * What Tab would finish. Only at the end of the text, for the word being typed:
 * - a start of a tag name (3 letters or more) becomes `tag:Name`;
 * - else a start of a key (3 letters or more) becomes `key:`;
 * - after `key:`, a start of a value (1 letter or more) becomes the whole value.
 */
export function completeQuick(text: string, vocab: Vocabulary): Completion | null {
  if (!text || /\s$/.test(text)) return null;
  const tokens = tokenize(text);
  const cur = tokens[tokens.length - 1];
  if (!cur) return null;
  const before = text.slice(0, cur.start);
  const parsed = parseOperator(cur.raw);

  if (parsed) {
    const { op, value } = parsed;
    if (op.field === "joined") return null;
    // The value being typed: after the last comma outside quotes.
    let fragStart = 0;
    let quoted = false;
    for (let i = 0; i < value.length; i++) {
      if (value[i] === '"') quoted = !quoted;
      else if (value[i] === "," && !quoted) fragStart = i + 1;
    }
    const frag = value.slice(fragStart);
    const open = frag.startsWith('"');
    if (open && frag.length > 1 && frag.endsWith('"') && !quoted) return null;
    const typed = unquote(frag);
    if (!typed) return null;
    const names =
      op.field === "membership"
        ? vocab.membership.map((m) => m.value)
        : vocab[op.field as "tags" | "tier"] ?? [];
    const hit = [...(op.field === "notTags" ? vocab.tags : names)].sort(byName).find((n) => n.toLowerCase().startsWith(typed.toLowerCase()) && n.length > typed.length);
    if (!hit) return null;
    const needQuote = open || /[\s,]/.test(hit);
    const head = cur.raw.slice(0, cur.raw.length - frag.length);
    const ending = hit.slice(typed.length) + (needQuote ? '"' : "");
    return { ending, next: `${before}${head}${needQuote ? `"${hit}"` : hit}` };
  }

  // A bare word, with or without a leading "-".
  const minus = cur.raw.startsWith("-");
  const word = minus ? cur.raw.slice(1) : cur.raw;
  if (word.length < 3 || /[:",]/.test(word)) return null;
  const lower = word.toLowerCase();
  const tag = [...vocab.tags].sort(byName).find((t) => t.toLowerCase().startsWith(lower) && t.length > word.length);
  if (tag) return { ending: tag.slice(word.length), next: `${before}${minus ? "-" : ""}tag:${quoteIfNeeded(tag)}` };
  const key = (minus ? ["tag"] : KEYS).find((k) => k.startsWith(lower));
  if (key) {
    const op = OPERATORS.find((o) => o.key === key && !!o.minus === minus);
    if (op) return { ending: key.slice(word.length), next: before, openFilter: op.field };
  }
  return null;
}

/* ---------- the URL ---------- */

/** Screen sort keys whose URL name differs: the contribution column's key is "value" on screen. */
const SORT_TO_URL: Record<string, PeopleSortColumn> = { value: "contribution" };
const sortKeyFromUrl = (column: PeopleSortColumn) => Object.keys(SORT_TO_URL).find((k) => SORT_TO_URL[k] === column) ?? column;

export interface View {
  q: string;
  filters: QuickFilters;
  sort: { key: string; direction: "asc" | "desc" };
  page: number;
}

/** The date rule as one value: `<2025-03-01`, `>2025-03-01`, `2025-01-01..2025-06-30`, `2025-01-01..`, `..2025-06-30`. */
function joinedToParam(r: DateRule): string {
  if (!r.from && !r.to) return "";
  if (r.op === "before") return `<${r.from}`;
  if (r.op === "after") return `>${r.from}`;
  return `${r.from}..${r.to}`;
}

/**
 * Writes the view into the params (src/lib/links.ts has the scheme): only what differs from the default view, so a
 * plain People page has a clean URL. With someone's panel open (`person`), the URL is that person alone.
 */
export function writeView(params: URLSearchParams, view: View & { person?: string | null }, isDefaultMembership: (v: string[]) => boolean) {
  const { filters: f } = view;
  writePeopleParams(params, {
    person: view.person,
    q: view.q,
    tags: f.tags,
    notTags: f.notTags,
    tier: f.tier,
    membership: isDefaultMembership(f.membership) ? undefined : f.membership,
    joined: joinedToParam(f.joined),
    sort: { column: (SORT_TO_URL[view.sort.key] ?? view.sort.key) as PeopleSortColumn, desc: view.sort.direction === "desc" },
    page: view.page,
  });
}

/** Reads the view back, old link forms included. Anything unreadable is ignored. `sortKeys` are the sort columns on show. */
export function readView(params: URLSearchParams, vocab: Vocabulary, sortKeys: string[]): { q: string; filters: Partial<QuickFilters>; sort?: View["sort"]; page?: number } {
  const url = readPeopleParams(params);
  const tagNames = (values: string[] = []) => values.map((t) => vocab.tags.find((x) => x.toLowerCase() === t.toLowerCase()) ?? t);
  const filters: Partial<QuickFilters> = {};
  if (url.tags) filters.tags = tagNames(url.tags);
  if (url.notTags) filters.notTags = tagNames(url.notTags);
  const membership = (url.membership ?? []).filter((v) => vocab.membership.some((m) => m.value === v));
  if (membership.length) filters.membership = membership;
  if (url.tier) filters.tier = url.tier.map((t) => vocab.tier.find((x) => x.toLowerCase() === t.toLowerCase()) ?? t);
  const joined = url.joined ? parseJoined(url.joined) : null;
  if (joined) filters.joined = joined;

  const key = url.sort ? sortKeyFromUrl(url.sort.column) : null;
  const sort = key && url.sort && sortKeys.includes(key) ? { key, direction: url.sort.desc ? ("desc" as const) : ("asc" as const) } : undefined;
  return { q: url.q ?? "", filters, sort, page: url.page };
}
