import { SDC_TIME_ZONE } from "@/lib/date";
import { OTHER_CHOICE_ID, type ResponseSummary } from "../model";

const day = new Intl.DateTimeFormat("en-GB", { timeZone: SDC_TIME_ZONE, day: "numeric", month: "short" });

/** "3 Oct" */
export const shortDay = (iso: string) => day.format(new Date(iso));

/** 1st, 2nd, 3rd, 4th, 11th, 21st. */
export function ordinal(n: number): string {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

export const isFinished = (r: Pick<ResponseSummary, "completedAt">) => r.completedAt !== null;

/** "Finished" or "Stopped at 4 of 7", for a list row. */
export function statusText(r: ResponseSummary): string {
  return isFinished(r) ? "Finished" : `Stopped at ${r.stoppedAt ?? 1} of ${r.questionCount}`;
}

/** "2nd invite", or "Intake form" for answers from before the survey. */
export const inviteText = (r: ResponseSummary) => (r.nth === null ? "Intake form" : `${ordinal(r.nth)} invite`);

/** "Finished 3 Oct · 2nd invite · version 2" or "Stopped at question 4 of 7 · 3 Oct · 2nd invite · version 2". */
export function responseLine(r: ResponseSummary): string {
  const head = isFinished(r)
    ? `Finished ${shortDay(r.completedAt ?? r.lastActivityAt)}`
    : `Stopped at question ${r.stoppedAt ?? 1} of ${r.questionCount} · ${shortDay(r.lastActivityAt)}`;
  return `${head} · ${inviteText(r)} · version ${r.versionNumber}`;
}

/**
 * A ranking's choice ids in the order they were ranked, Other in its own place. The public survey stores Other last;
 * answers copied from the intake form can have it anywhere. Other text with no Other in the list still shows, last.
 */
export function rankedOrder(value: { ranked: string[]; other?: string }): string[] {
  return value.other && !value.ranked.includes(OTHER_CHOICE_ID) ? [...value.ranked, OTHER_CHOICE_ID] : value.ranked;
}
