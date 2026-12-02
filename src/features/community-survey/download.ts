/**
 * The open tab's data as a spreadsheet: what the admin sees, with the filters they have on.
 * Answers: one row per answer option (or typed answer). Responses: one sheet per version, one row per response. Sends: one row per funnel step,
 * then finished by membership duration. Plain functions; the page saves the file in the browser.
 */
import { SDC_TIME_ZONE } from "@/lib/date";
import { OTHER } from "@/features/intake/copy";
import { inviteText, isFinished } from "./components/responseText";
import { rate, type Answer, type AnswersInsights, type Question, type ResponseDetail, type SendsInsights } from "./model";

/** CSV (CRLF). Cells that start like a formula get a leading apostrophe so a spreadsheet doesn't run them. */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (value: string | number | null) => {
    const raw = value === null ? "" : String(value);
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Saves text as a .csv file. */
export function saveCsv(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob(["﻿", text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const share = (part: number, whole: number) => {
  const r = rate(part, whole);
  return r === null ? null : `${Math.round(r * 100)}%`;
};

export function answersCsv(data: AnswersInsights): string {
  const rows: (string | number | null)[][] = [["Question", "Answer", "People", "Share", "Put it 1st"]];
  for (const { question, health, choices, ranks, texts } of data.questions) {
    for (const c of choices ?? []) rows.push([question.prompt, c.label, c.count, share(c.count, health.answered), null]);
    for (const r of ranks ?? []) rows.push([question.prompt, r.label, r.rankedBy, null, r.positions?.[0] ?? null]);
    for (const t of texts ?? []) rows.push([question.prompt, t.text, null, null, null]);
  }
  return toCsv(rows);
}

export function sendsCsv(data: SendsInsights): string {
  const { sent, opened, started, finished } = data.total;
  return toCsv([
    ["Step", "People", "Of the step before"],
    ["Sent", sent, null],
    ["Opened", opened, share(opened, sent)],
    ["Started", started, share(started, opened)],
    ["Finished", finished, share(finished, started)],
    [],
    ["Membership duration", "Sent", "Started", "Finished"],
    ...data.byTenure.map((b) => [b.label, b.sent, b.started, b.finished]),
  ]);
}

const sdcTime = new Intl.DateTimeFormat("en-CA", {
  timeZone: SDC_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "2026-11-24 04:07" in SDC's time zone, so a spreadsheet reads the same day and time as the screen. Blank for none. */
export function sdcDateTime(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const part = Object.fromEntries(sdcTime.formatToParts(date).map((p) => [p.type, p.value]));
  return `${part.year}-${part.month}-${part.day} ${part.hour}:${part.minute}`;
}

/* ---------- Responses: one sheet per version ---------- */

/** A cell: text, a number, a moment (a real date cell in a workbook, SDC local time), or blank. */
export type SheetCell = string | number | { at: string } | null;

/** One sheet of the Responses workbook: one header row, then one row per response. */
export interface ResponseSheet {
  /** "Version 3". */
  name: string;
  versionNumber: number;
  header: string[];
  rows: SheetCell[][];
}

const minutesBetween = (from: string, to: string) => Math.round(((Date.parse(to) - Date.parse(from)) / 60_000) * 10) / 10;
const secondsBetween = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));

function label(question: Question, answer: Answer, id: string, other?: string): string {
  if (id === OTHER) return other ? `Other: ${other}` : "Other";
  return answer.labels[id] ?? question.choices.find((c) => c.id === id)?.label ?? id;
}

/** What the person answered, as one cell. Skipped and not reached are blank. */
export function answerCell(question: Question, answer: Answer | undefined): string | null {
  const v = answer?.value;
  if (!answer || !v) return null;
  switch (v.kind) {
    case "text":
      return v.text || null;
    case "choice":
      return v.choice ? label(question, answer, v.choice, v.other) : null;
    case "choices":
      return v.choices.length ? v.choices.map((id) => label(question, answer, id, v.other)).join("; ") : null;
    case "rank": {
      // A typed topic is stored as Other ranked last, with its text beside it: written once, as the text.
      const ranked = [...v.ranked.filter((id) => id !== OTHER).map((id) => label(question, answer, id)), ...(v.other ? [`Other: ${v.other}`] : [])];
      return ranked.length ? ranked.map((text, i) => `${i + 1}. ${text}`).join("; ") : null;
    }
  }
}

/**
 * The Responses download, shaped for analysis: one sheet per version (different versions ask different questions),
 * newest first, each with one row per response. The facts first, then one column per question with the answer, then
 * the seconds spent on each question (from one answer to the next).
 */
export function responseSheets(responses: ResponseDetail[]): ResponseSheet[] {
  const byVersion = new Map<number, ResponseDetail[]>();
  for (const r of responses) byVersion.set(r.versionNumber, [...(byVersion.get(r.versionNumber) ?? []), r]);
  return [...byVersion.entries()]
    .sort(([a], [b]) => b - a)
    .map(([versionNumber, list]) => {
      const questions = list[0].questions;
      const header = [
        "Name",
        "Email",
        "Status",
        "Source",
        "Sent",
        "Started",
        "Last activity",
        "Time taken (min)",
        "Answered",
        "Stopped at",
        ...questions.map((q) => q.prompt),
        ...questions.map((q) => `${q.prompt} (seconds)`),
      ];
      const rows = list.map((r): SheetCell[] => {
        const answers = new Map(r.answers.map((a) => [a.questionId, a]));
        // Each answer's time runs from the one before it (in answering order), or from the start.
        const order = [...r.answers].sort((a, b) => Date.parse(a.answeredAt) - Date.parse(b.answeredAt));
        const seconds = new Map(order.map((a, i) => [a.questionId, secondsBetween(i === 0 ? r.startedAt : order[i - 1].answeredAt, a.answeredAt)]));
        const ended = r.completedAt ?? r.lastActivityAt;
        const stopped = isFinished(r) ? null : (questions[(r.stoppedAt ?? 1) - 1]?.prompt ?? null);
        return [
          r.name || "Deleted person",
          r.email || null,
          isFinished(r) ? "Finished" : "Stopped",
          inviteText(r),
          r.sentAt ? { at: r.sentAt } : null,
          { at: r.startedAt },
          { at: ended },
          minutesBetween(r.startedAt, ended),
          r.answeredCount,
          stopped,
          ...questions.map((q) => answerCell(q, answers.get(q.id))),
          ...questions.map((q) => seconds.get(q.id) ?? null),
        ];
      });
      return { name: `Version ${versionNumber}`, versionNumber, header, rows };
    });
}

/** A sheet as CSV, with moments written as SDC-local "YYYY-MM-DD HH:mm" (until the workbook download lands). */
export function sheetCsv(sheet: ResponseSheet): string {
  const cell = (c: SheetCell) => (c !== null && typeof c === "object" ? sdcDateTime(c.at) : c);
  return toCsv([sheet.header, ...sheet.rows.map((r) => r.map(cell))]);
}
