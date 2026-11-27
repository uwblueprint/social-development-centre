/*
 * Small CSV helpers for the member import dialog: parse, detect columns, check rows, write CSV.
 * Frontend only. The real import validates again on the server (docs/backend/member-directory.md, "Bulk import").
 */

export type ImportField = "email" | "firstName" | "lastName" | "tags" | "tier" | "skip";

/** A tier the file can name. */
export interface ImportTier {
  id: string;
  name: string;
}

/** Most rows one import takes. The server enforces the same limit. */
export const MAX_IMPORT_ROWS = 1000;

/** Parses CSV text into rows of cells. Handles a BOM, CRLF or CR line endings, quoted fields, "" escapes and commas or line breaks inside quotes. Blank lines are dropped. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c.trim() !== "")) rows.push(row);
    row = [];
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") endCell();
    else if (ch === "\n") endRow();
    else if (ch === "\r") {
      if (src[i + 1] === "\n") i++;
      endRow();
    } else cell += ch;
  }
  if (cell !== "" || row.length) endRow();
  return rows;
}

/**
 * Writes rows as CSV (CRLF). Text cells that start like a spreadsheet formula (=, +, -, @, tab or CR) get a leading
 * apostrophe so Excel doesn't run them. Numbers are written as they are, so -5 stays a number.
 */
export function toCsv(rows: (string | number)[][]): string {
  const cell = (raw: string | number) => {
    const s = typeof raw === "number" ? String(raw) : /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Saves text as a file in the browser (the real feature does the same client-side). */
export function downloadCsv(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob(["﻿", text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const GUESSES: Record<Exclude<ImportField, "skip">, string[]> = {
  email: ["email", "emailaddress", "mail", "email1"],
  firstName: ["firstname", "first", "givenname", "given", "forename"],
  lastName: ["lastname", "last", "surname", "familyname"],
  tags: ["tags", "tag", "groups", "labels"],
  tier: ["tier", "tiers", "membershiptier", "membership", "level", "membershiplevel"],
};

/** Guesses a field per header, case-insensitively. A field is used once: the first matching column wins. Tier is only guessed when `withTier` (real data stores no tier yet). */
export function detectFields(headers: string[], withTier = true): ImportField[] {
  const used = new Set<ImportField>();
  return headers.map((h) => {
    const key = norm(h);
    const hit = (Object.keys(GUESSES) as (keyof typeof GUESSES)[]).find((f) => (withTier || f !== "tier") && GUESSES[f].includes(key));
    if (!hit || used.has(hit)) return "skip";
    used.add(hit);
    return hit;
  });
}

export const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

/** A tag name reduced for comparing: no case, spaces or punctuation ("Ride-for-Refuge " and "ride for refuge" match). */
const tagKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Edit distance, stopping early once it is past `max`. */
function within(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** The existing tag a typed name means: the same name ignoring case, spaces and punctuation, else the one tag within 2 typos (names of 5+ characters). */
export function matchTag(name: string, known: string[]): string | undefined {
  const key = tagKey(name);
  if (!key) return undefined;
  const exact = known.find((k) => tagKey(k) === key);
  if (exact) return exact;
  if (key.length < 5) return undefined;
  const close = known.filter((k) => {
    const kk = tagKey(k);
    return kk.length >= 5 && within(key, kk, 2) <= 2;
  });
  return close.length === 1 ? close[0] : undefined;
}

/** Tags are separated by ; or |. Blanks and repeats are dropped; a name that matches a known tag takes that tag's spelling. */
export function splitTags(raw: string, known: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[;|]/)) {
    const name = (matchTag(part, known) ?? part.trim().replace(/\s+/g, " "));
    const key = tagKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

/** The existing tier a typed name means: the same forgiving match as tags (case, spaces, punctuation, one unique small typo). */
export function matchTier(name: string, tiers: ImportTier[]): ImportTier | undefined {
  const hit = matchTag(name, tiers.map((t) => t.name));
  return hit === undefined ? undefined : tiers.find((t) => t.name === hit);
}

export type RowIssue = "missing" | "invalid" | "duplicate" | "existing" | "tier";

export interface CheckedRow {
  /** 1-based row number in the file, counting the header as row 1 (what a spreadsheet shows). */
  line: number;
  raw: string[];
  firstName: string;
  lastName: string;
  email: string;
  tags: string[];
  /** The tier the file names, matched to an existing one. Undefined when blank or unmatched. */
  tier?: ImportTier;
  /** What the Tier cell said, for the "isn't one of your tiers" message. */
  tierText: string;
  issue?: RowIssue;
}

/** Applies the column mapping to the data rows and flags each row's issue. `existingEmails` is compared case-insensitively. */
export function checkRows(
  data: string[][],
  fields: ImportField[],
  existingEmails: Set<string>,
  knownTags: string[],
  tiers?: ImportTier[],
): CheckedRow[] {
  const col = (f: ImportField) => fields.indexOf(f);
  const get = (r: string[], f: ImportField) => (col(f) < 0 ? "" : (r[col(f)] ?? "").trim());
  const existing = new Set([...existingEmails].map((e) => e.toLowerCase()));
  const seen = new Set<string>();
  return data.map((raw, i) => {
    const email = get(raw, "email");
    const key = email.toLowerCase();
    let issue: RowIssue | undefined;
    if (!email) issue = "missing";
    else if (!validEmail(email)) issue = "invalid";
    else if (seen.has(key)) issue = "duplicate";
    else if (existing.has(key)) issue = "existing";
    if (email && validEmail(email)) seen.add(key);
    const tierText = tiers ? get(raw, "tier") : "";
    const tier = tierText && tiers ? matchTier(tierText, tiers) : undefined;
    /* Blank is fine (no tier). A name that matches nothing is a problem, but only for rows that would otherwise be added. */
    if (!issue && tierText && !tier) issue = "tier";
    return {
      line: i + 2,
      raw,
      firstName: get(raw, "firstName"),
      lastName: get(raw, "lastName"),
      email,
      tags: splitTags(get(raw, "tags"), knownTags),
      tier,
      tierText,
      issue,
    };
  });
}

/** Headers only: the template carries no sample people. Tier only where it can be stored. */
export const templateCsv = (withTier: boolean) => toCsv([["Email", "First name", "Last name", "Tags", ...(withTier ? ["Tier"] : [])]]);
