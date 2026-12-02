/*
 * Small CSV helpers for the member import dialog: parse, detect columns, check rows, write CSV.
 * Frontend only. The real import validates again on the server (docs/backend/member-directory.md, "Bulk import").
 */

import { usableEmail } from "@/lib/email";
import { MAX_TAG_NAME, existingTag, matchTag, tagKey } from "@/lib/tagMatch";

export type ImportField = "email" | "firstName" | "lastName" | "tags" | "tier" | "skip";

/** A tier the file can name. */
export interface ImportTier {
  id: string;
  name: string;
}

/** Most rows one import takes. The server enforces the same limit. */
export const MAX_IMPORT_ROWS = 1000;

/** The first line's separator: a semicolon (Excel's CSV in many locales) when it has semicolons and no commas outside quotes, else a comma. */
function separatorOf(src: string): "," | ";" {
  let quoted = false;
  let semicolons = 0;
  for (const ch of src) {
    if (ch === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (ch === ",") return ",";
    else if (ch === ";") semicolons++;
    else if (ch === "\n" || ch === "\r") break;
  }
  return semicolons ? ";" : ",";
}

/** Parses CSV text into rows of cells. Handles a BOM, CRLF or CR line endings, quoted fields, "" escapes, a comma or semicolon separator, Excel's "sep=" first line and separators or line breaks inside quotes. Blank lines are dropped. */
export function parseCsv(text: string): string[][] {
  const bare = text.replace(/^﻿/, "");
  const fromFirstLine = bare.slice(bare.match(/^(?:[ \t]*(?:\r\n|\r|\n))*/)![0].length);
  const hint = fromFirstLine.match(/^[ \t]*sep=([^"\r\n])[ \t]*(?:\r\n|\r|\n|$)/i);
  const src = hint ? fromFirstLine.slice(hint[0].length) : fromFirstLine;
  const separator = hint ? hint[1] : separatorOf(src);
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
    else if (ch === separator) endCell();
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

export const validEmail = (s: string) => usableEmail(s) !== null;

/**
 * Tags are separated by ; or |. Blanks, repeats and names too long to be a tag are dropped; a name that is a known tag
 * (ignoring case, spaces and punctuation) takes that tag's spelling, any other stays as written.
 */
export function splitTags(raw: string, known: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[;|]/)) {
    const name = existingTag(part, known) ?? part.trim().replace(/\s+/g, " ");
    const key = tagKey(name);
    if (!key || seen.has(key) || [...name].length > MAX_TAG_NAME) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

/** The existing tier a typed name means: ignoring case, spaces and punctuation, or one unique small typo. */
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
