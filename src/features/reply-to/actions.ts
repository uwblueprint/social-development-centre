"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/session";
import { usableEmail } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";

/** invalid: not an address the platform can use (set_reply_to's rule), for the field's own error. */
export type SaveReplyToResult = { ok: true; replyTo: string } | { ok: false; invalid: boolean };

/** Saves where replies to every email the platform sends go, trimmed and lowercased. Emails not sent yet use it. */
export async function saveReplyTo(input: string): Promise<SaveReplyToResult> {
  await requireAdmin();
  const email = typeof input === "string" ? usableEmail(input) : null;
  if (!email) return { ok: false, invalid: true };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_reply_to", { p_email: email });
  if (error) {
    console.error("set_reply_to failed:", error.message);
    return { ok: false, invalid: error.code === "22023" };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, replyTo: email };
}
