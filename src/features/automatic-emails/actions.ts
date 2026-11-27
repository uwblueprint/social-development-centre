"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/session";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { getEmailOutbox, type EmailOutbox } from "./queries";

/*
 * The automatic emails page's writes. Each checks the admin here and again in the database. They
 * return a small result instead of throwing, so the page can keep the admin's edits and say what
 * went wrong.
 */

type Result = { ok: true } | { ok: false };
const LIST = "/admin/automatic-emails";

function failed(what: string, error: { message: string }): { ok: false } {
  console.error(`${what} failed:`, error.message);
  return { ok: false };
}

/** A blank draft. Returns its id. No revalidate: the page holds its own list, so a refresh would only re-read it. */
export async function createAutomaticEmail(): Promise<{ ok: true; id: string } | { ok: false }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_automatic_email");
  if (error) return failed("create_automatic_email", error);
  return { ok: true, id: data };
}

/** Autosave: the whole draft (see patchFromEmail). Only drafts can be saved. */
export async function saveAutomaticEmail(id: string, patch: Record<string, Json>): Promise<Result> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_automatic_email", { p_id: id, p_patch: patch });
  if (error) return failed("save_automatic_email", error);
  return { ok: true };
}

/**
 * Publishes, or returns what still blocks it in the editor's words ("add a name"). A split copy that goes live
 * hands its tag over (finish_split), so the original stops going to people with it. `handover` says how that
 * went: "failed" means the copy is live but the original still goes to people with the tag, so they could get
 * both emails until finishSplit succeeds.
 */
export async function publishAutomaticEmail(
  id: string,
): Promise<{ ok: true; blockers: string[]; handover: "done" | "none" | "failed" } | { ok: false }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("publish_automatic_email", { p_id: id });
  if (error) return failed("publish_automatic_email", error);
  if (data.length > 0) return { ok: true, blockers: data, handover: "none" };
  const { data: split, error: splitError } = await supabase.rpc("finish_split", { p_id: id });
  revalidatePath(LIST);
  if (splitError) {
    console.error("finish_split failed:", splitError.message);
    return { ok: true, blockers: [], handover: "failed" };
  }
  return { ok: true, blockers: [], handover: split === "excluded" ? "done" : "none" };
}

/**
 * Try again after a split copy published but its tag didn't reach the original. Safe to call twice.
 * `handover` is "done" only when finish_split says it excluded the tag; "none" means it changed nothing
 * (the copy isn't published, the original is in trash, or the tag is gone).
 */
export async function finishSplit(id: string): Promise<{ ok: true; handover: "done" | "none" } | { ok: false }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("finish_split", { p_id: id });
  if (error) return failed("finish_split", error);
  revalidatePath(LIST);
  return { ok: true, handover: data === "excluded" ? "done" : "none" };
}

export async function unpublishAutomaticEmail(id: string): Promise<Result> {
  return run("unpublish_automatic_email", id);
}

export async function trashAutomaticEmail(id: string): Promise<Result> {
  return run("trash_automatic_email", id);
}

/** A new draft with the same setup ("Copy of …"). Returns its id. */
export async function duplicateAutomaticEmail(id: string): Promise<{ ok: true; id: string } | { ok: false }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("duplicate_automatic_email", { p_id: id });
  if (error) return failed("duplicate_automatic_email", error);
  revalidatePath(LIST);
  return { ok: true, id: data };
}

/** A draft copy for people with the tag ("Welcome pack ($1,000+)"). Returns its id. */
export async function splitAutomaticEmail(id: string, tagId: string): Promise<{ ok: true; id: string } | { ok: false }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("split_automatic_email", { p_id: id, p_tag_id: tagId });
  if (error) return failed("split_automatic_email", error);
  revalidatePath(LIST);
  return { ok: true, id: data };
}

/** The backup text for one personalized field, shared by every email not yet sent. */
export async function setEmailFallback(field: string, value: string): Promise<Result> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_email_fallback", { p_field: field, p_value: value });
  if (error) return failed("set_email_fallback", error);
  return { ok: true };
}

/** Who the Outbox has one email queued for, and its edited / approved / waiting counts. A read, for the open email. */
export async function loadEmailOutbox(id: string): Promise<({ ok: true } & EmailOutbox) | { ok: false }> {
  await requireAdmin();
  try {
    return { ok: true, ...(await getEmailOutbox(id)) };
  } catch (error) {
    return failed("outbox_upcoming", error as { message: string });
  }
}

async function run(fn: "unpublish_automatic_email" | "trash_automatic_email", id: string): Promise<Result> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, { p_id: id });
  if (error) return failed(fn, error);
  revalidatePath(LIST);
  return { ok: true };
}
