"use server";

import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, AnswerValue, InviteState } from "./model";

/*
 * The public survey page (/survey/<token>). No sign-in: the invite token in the link is the proof, and
 * the database checks everything again (docs/backend/community-survey.md). Bind the token on the server
 * (`saveAnswer.bind(null, token)`) so the page never handles it as a form field.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (value: unknown) => (typeof value === "string" && UUID.test(value) ? value.toLowerCase() : null);

const copy = {
  notFound: "This link doesn't work. Open the survey from the link in your email",
  finished: "You've already finished this survey. Thank you",
  closed: "This survey has closed",
  tooFast: "That was a lot of saves at once. Wait a moment and try again",
  invalid: "We couldn't save that answer. Check it and try again",
  required: "Answer the required questions before finishing",
  failed: "We couldn't save your answer. Check your connection and try again",
};

function result(what: string, error: { code: string; message: string } | null): ActionResult {
  if (!error) return { status: "success" };
  switch (error.code) {
    case "P0002":
      return { status: "error", message: copy.notFound };
    case "55000":
      return { status: "error", message: error.message === "finished" ? copy.finished : copy.closed };
    case "54000":
      return { status: "error", message: copy.tooFast };
    case "22023":
      return { status: "error", message: error.message.startsWith("unanswered:") ? copy.required : copy.invalid };
    default:
      console.error(`${what} failed:`, error.message);
      return { status: "error", message: copy.failed };
  }
}

/** What the page shows for this link. Records that it was opened. */
export async function openInvite(token: string): Promise<InviteState> {
  const t = uuid(token);
  if (!t) return { status: "not_found" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("survey_open", { p_token: t });
  if (error) throw error;
  return data as unknown as InviteState;
}

/** Saves one answer; null skips an optional question. `ms`: time on the question before answering. */
export async function saveAnswer(token: string, questionId: string, value: AnswerValue | null, ms: number | null): Promise<ActionResult> {
  const t = uuid(token);
  const q = uuid(questionId);
  if (!t) return { status: "error", message: copy.notFound };
  if (!q) return { status: "error", message: copy.invalid };
  const supabase = await createClient();
  const { error } = await supabase.rpc("survey_save_answer", {
    p_token: t,
    p_question_id: q,
    p_value: (value ?? null) as unknown as Json,
    p_ms: typeof ms === "number" && Number.isFinite(ms) && ms >= 0 ? Math.min(Math.round(ms), 86_400_000) : null,
  });
  return result("survey_save_answer", error);
}

/** The page showed a question (for "reached" and "left here"). */
export async function viewQuestion(token: string, questionId: string): Promise<ActionResult> {
  const t = uuid(token);
  const q = uuid(questionId);
  if (!t) return { status: "error", message: copy.notFound };
  if (!q) return { status: "error", message: copy.invalid };
  const supabase = await createClient();
  const { error } = await supabase.rpc("survey_view_question", { p_token: t, p_question_id: q });
  return result("survey_view_question", error);
}

/** Finishes the response. Fails while a required question has no answer. */
export async function finishSurvey(token: string): Promise<ActionResult> {
  const t = uuid(token);
  if (!t) return { status: "error", message: copy.notFound };
  const supabase = await createClient();
  const { error } = await supabase.rpc("survey_finish", { p_token: t });
  return result("survey_finish", error);
}
