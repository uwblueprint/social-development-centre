/**
 * Search over the Documentation page: every guide section (a journey, a task or a problem) is one entry. Runs in the
 * browser for instant results and on the server to pick the sections the AI answer may use (src/app/api/docs/ask).
 *
 * Staff search in their own words ("bounced", "didn't get the email", "refund", "voting list"), not the product's.
 * So the query is expanded with SYNONYMS before scoring, small typos are forgiven, and a question that sounds like a
 * problem ("why", "not", "can't") ranks troubleshooting entries first.
 */

export type DocKind = "journey" | "task" | "problem";

export interface DocEntry {
  /** The guide's id, as in `?guide=` (e.g. "people"). */
  guide: string;
  guideLabel: string;
  /** The heading's id, for `#` links. */
  id: string;
  title: string;
  kind: DocKind;
  /** Extra words people search for, from the `<!-- search: … -->` comment under the heading. */
  keywords: string[];
  /** The section's text, plain, for scoring and the result snippet. */
  text: string;
  /** The section's first paragraph, for cards. */
  summary: string;
}

/**
 * Words staff use → words the guides use. Each group is searched as one: typing any word in a group also matches the
 * others. Keep groups small and specific; a vague group ("problem") would match everything.
 */
const SYNONYMS: string[][] = [
  ["person", "people", "member", "members", "contact", "contacts", "supporter", "donor", "donors", "directory", "crm"],
  ["unsubscribe", "unsubscribed", "opt out", "opt-out", "stop emails", "no emails", "remove from list", "mailing list"],
  ["cancel", "cancelled", "canceled", "cancellation", "end membership", "quit", "leave", "lapsed"],
  ["delete", "deleted", "erase", "forget", "remove", "privacy", "gdpr", "right to be forgotten"],
  ["email", "emails", "message", "newsletter", "mail"],
  ["automatic", "automated", "automation", "drip", "sequence", "scheduled", "template", "templates", "trigger"],
  ["outbox", "queue", "review", "approve", "approval", "pending", "waiting"],
  ["bounce", "bounced", "undeliverable", "invalid address", "wrong address", "couldn't send", "failed", "not delivered"],
  ["didn't get", "not received", "never got", "didn't receive", "missing email", "no email"],
  ["send now", "urgent", "right away", "immediately", "asap", "send today"],
  ["tag", "tags", "label", "labels", "group", "groups", "segment", "list", "category"],
  ["payment", "payments", "paid", "money", "donation", "dues", "fee", "fees", "revenue", "raised", "paypal"],
  ["refund", "refunds", "chargeback", "money back", "dispute", "reversal"],
  ["cash", "e-transfer", "etransfer", "cheque", "check", "offline", "in person", "manual payment"],
  ["not linked", "unmatched", "match", "matched", "unknown payer"],
  ["tier", "tiers", "price", "prices", "pricing", "level", "membership type", "amount"],
  ["renew", "renewal", "renewals", "expiry", "anniversary", "reminder", "11 months", "yearly", "annual"],
  ["agm", "annual general meeting", "vote", "voting", "voters", "voting list", "bylaws", "notice", "legal"],
  ["export", "download", "spreadsheet", "csv", "excel", "google sheets", "report"],
  ["import", "upload", "bulk add", "sign-in sheet", "signup sheet"],
  ["join page", "join", "landing page", "sign up page", "membership page", "benefits"],
  ["signup link", "signup links", "sign-up link", "qr", "qr code", "event link", "tracking link", "campaign"],
  ["survey", "community survey", "intake", "questionnaire", "form", "answers", "responses"],
  ["admin", "admins", "staff", "access", "invite", "permission", "login", "account"],
  ["sign in", "log in", "login", "signin", "sign-in link", "magic link", "password"],
  ["alert", "alerts", "notification", "notifications", "bell", "digest", "vacation", "away", "cover"],
  ["footer", "signature", "address", "unsubscribe link"],
  ["referral", "referrals", "refer", "refer a friend", "invite a friend", "referred"],
  ["activity", "history", "timeline", "log"],
  ["note", "notes", "comment"],
  ["organisation", "organization", "group membership", "business", "company"],
  ["gift", "gifted", "sponsor", "sponsored"],
  ["scroll", "stuck", "frozen", "can't click", "page won't move"],
  ["search", "find", "look up", "filter", "where is"],
];

/** Words that make a query sound like a problem, so troubleshooting entries rank higher. */
const PROBLEM_WORDS = new Set([
  "why", "not", "isn't", "isnt", "didn't", "didnt", "doesn't", "doesnt", "can't", "cant", "won't", "wont", "error",
  "wrong", "missing", "broken", "failed", "fail", "problem", "issue", "help", "stuck", "bounced", "couldn't",
]);

const STOP = new Set(["a", "an", "the", "to", "of", "for", "in", "on", "my", "i", "do", "how", "is", "it", "and", "or", "with", "can", "what", "where", "when"]);

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, "'");

export function tokenize(s: string): string[] {
  return norm(s)
    .split(/[^a-z0-9']+/)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter((w) => w && !STOP.has(w));
}

/** Damerau-free edit distance, capped: enough to forgive one slip ("unsubcribe", "paypall"). */
function within1(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** The query's words, each with the words it stands for (itself, plus its synonym group). */
function expand(query: string): { words: string[]; phrases: string[] }[] {
  const q = norm(query);
  const groups = SYNONYMS.filter((g) => g.some((term) => (term.includes(" ") ? q.includes(term) : tokenize(q).includes(term))));
  return tokenize(query).map((word) => {
    const group = groups.find((g) => g.some((term) => term === word || term.split(" ").includes(word)));
    const terms = group ?? [word];
    return {
      words: [...new Set([word, ...terms.filter((t) => !t.includes(" ")).map(norm)])],
      phrases: terms.filter((t) => t.includes(" ")).map(norm),
    };
  });
}

function matchWord(word: string, tokens: string[]): number {
  let best = 0;
  for (const t of tokens) {
    if (t === word) return 1;
    if (word.length >= 3 && t.startsWith(word)) best = Math.max(best, 0.8);
    else if (word.length >= 5 && within1(word, t)) best = Math.max(best, 0.6);
  }
  return best;
}

export interface DocResult extends DocEntry {
  score: number;
}

/** Ranked entries for a query: title matches first, then the search keywords, then the text. */
export function searchDocs(entries: DocEntry[], query: string, limit = 20): DocResult[] {
  const parts = expand(query);
  if (!parts.length) return [];
  const problemish = tokenize(query).some((w) => PROBLEM_WORDS.has(w)) || /n't\b/.test(norm(query));
  const phrase = norm(query).trim();
  const out: DocResult[] = [];
  for (const e of entries) {
    const title = tokenize(e.title);
    const keys = tokenize(e.keywords.join(" "));
    const text = tokenize(e.text);
    const titleText = norm(e.title);
    const keyText = norm(e.keywords.join(" | "));
    const bodyText = norm(e.text);
    let score = 0;
    let matched = 0;
    for (const p of parts) {
      let best = 0;
      for (const w of p.words) {
        const exact = w === p.words[0] ? 1 : 0.85; // a synonym counts a little less than the word typed
        best = Math.max(best, exact * (10 * matchWord(w, title) + 6 * matchWord(w, keys) + 1.5 * matchWord(w, text)));
      }
      for (const ph of p.phrases) {
        if (titleText.includes(ph)) best = Math.max(best, 9);
        else if (keyText.includes(ph)) best = Math.max(best, 6);
        else if (bodyText.includes(ph)) best = Math.max(best, 2);
      }
      if (best > 0) matched++;
      score += best;
    }
    if (!matched) continue;
    // Every word found beats some words found many times.
    score *= 0.4 + 0.6 * (matched / parts.length);
    if (phrase.length > 3 && titleText.includes(phrase)) score += 15;
    else if (phrase.length > 3 && keyText.includes(phrase)) score += 8;
    if (problemish && e.kind === "problem") score *= 1.6;
    if (!problemish && e.kind === "journey") score *= 1.15;
    out.push({ ...e, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** A short piece of the text around the first word that matched, for the result list. */
export function snippet(text: string, query: string, length = 150): string {
  const words = expand(query).flatMap((p) => p.words);
  const lower = norm(text);
  let at = -1;
  for (const w of words) {
    const i = lower.search(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  const start = Math.max(0, at < 0 ? 0 : at - 40);
  const piece = text.slice(start, start + length).trim();
  return `${start > 0 ? "…" : ""}${piece}${start + length < text.length ? "…" : ""}`;
}
