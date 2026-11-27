"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/features/auth/session";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { footerProblem, REFER_LINK, referTextOf, withoutReferText, type FooterDoc } from "./doc";
import { readReferLinkText } from "./queries";

export type SaveFooterResult = { ok: true } | { ok: false; message: string };

/**
 * Saves the footer every email ends with. Emails not sent yet use it, because the sender reads the footer
 * when each one goes out. The database checks the same things (set_email_footer), so the fixed links stay.
 *
 * The refer link's words are saved first, and only when they changed (set_refer_link_text checks the same rules as
 * the editor). If that fails, the footer isn't saved either, so nothing shows as saved that wasn't.
 *
 * If the saved words can't be read (the migration isn't applied, a blip), the editor showed the default words
 * (getEmailFooter). Words still at the default weren't changed, so only the footer is saved. Words the admin did
 * change are still sent to set_refer_link_text, and if that fails the save fails rather than dropping them.
 */
export async function saveEmailFooter(doc: FooterDoc): Promise<SaveFooterResult> {
  await requireAdmin();
  const problem = footerProblem(doc);
  if (problem) return { ok: false, message: problem };

  const supabase = await createClient();
  const words = referTextOf(doc);
  const stored = await readReferLinkText(supabase);
  const changed = stored.error ? words !== REFER_LINK.defaultText : stored.text !== words;
  if (changed) {
    // set_refer_link_text: 20261127000000_refer_link_text.sql, not in database.types.ts yet.
    const { error } = await (supabase as unknown as SupabaseClient).rpc("set_refer_link_text", { p_text: words });
    if (error) {
      console.error("set_refer_link_text failed:", error.message);
      // 22023: the database's rules caught something ours didn't.
      return {
        ok: false,
        message: error.code === "22023" ? "The refer link’s text can’t be used in emails. Try other words." : "We couldn’t save the footer. Try again.",
      };
    }
  }

  const { error } = await supabase.rpc("set_email_footer", { p_doc: withoutReferText(doc) as Json });
  if (error) {
    console.error("set_email_footer failed:", error.message);
    return { ok: false, message: "We couldn’t save the footer. Try again." };
  }
  // Every page that draws the footer (Settings, Automatic emails, the Outbox) reads it when it loads.
  revalidatePath("/admin", "layout");
  return { ok: true };
}
