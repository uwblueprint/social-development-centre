"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/session";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, Question } from "./model";

/*
 * The Questions tab's writes (EditorActions in model.ts). Each checks the admin here and again in the
 * database, and returns a result instead of throwing so the editor keeps the admin's changes.
 */

const PAGE = "/admin/community-survey";

const copy = {
  invalid: "Some questions can't be saved yet. Give each one a question, and choice questions two or more choices",
  saveFailed: "Couldn't save your changes. Check your connection and try again",
  discardFailed: "Couldn't discard the draft. Try again",
  publishFailed: "Couldn't publish. Try again",
};

function failed(what: string, error: { message: string }, message: string): ActionResult<never> {
  console.error(`${what} failed:`, error.message);
  return { status: "error", message };
}

/** The whole draft: the questions in order and the welcome letter. */
export async function saveDraft(questions: Question[], intro: string): Promise<ActionResult<{ updatedAt: string }>> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_survey_draft", { p_questions: questions as unknown as Json, p_intro: intro });
  if (error) return failed("save_survey_draft", error, error.code === "22023" ? copy.invalid : copy.saveFailed);
  return { status: "success", data: { updatedAt: data } };
}

/** Back to the latest published version. */
export async function discardDraft(): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("discard_survey_draft");
  if (error) return failed("discard_survey_draft", error, copy.discardFailed);
  revalidatePath(PAGE);
  return { status: "success" };
}

/** The draft becomes the next version. Links already sent keep the version they were sent with. */
export async function publish(): Promise<ActionResult<{ versionNumber: number }>> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("publish_survey_draft");
  if (error) {
    // "Nothing has changed since version 3" and "Add a question before publishing" are written for people. Its other
    // refusals (a question's type out of step) aren't about prompts or choices, so copy.invalid would mislead.
    const readable = error.code === "55000" || error.message === "Add a question before publishing";
    return failed("publish_survey_draft", error, readable ? error.message : copy.publishFailed);
  }
  revalidatePath(PAGE);
  return { status: "success", data: { versionNumber: data } };
}
