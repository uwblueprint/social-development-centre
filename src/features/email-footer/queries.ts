import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { defaultFooterDoc, referLinkTextOrDefault, withReferLink, type FooterDoc } from "./doc";

/**
 * The refer link's saved words. `email_settings` comes from supabase/migrations/20261127000000_refer_link_text.sql;
 * database.types.ts doesn't list it until the types are generated again, so any client is taken untyped.
 */
export async function readReferLinkText(client: unknown): Promise<{ text: string | null; error: string | null }> {
  const supabase = client as SupabaseClient;
  const { data, error } = await supabase.from("email_settings").select("refer_link_text").maybeSingle();
  if (error) return { text: null, error: error.message };
  const row = data as { refer_link_text?: unknown } | null;
  return { text: typeof row?.refer_link_text === "string" ? row.refer_link_text : null, error: null };
}

/**
 * The saved footer, or the default one if no one has edited it yet, with the refer link in its saved words. A footer
 * saved before the refer link existed gets it added. If the words can't be read (the migration isn't applied, a
 * blip), the link shows its default words rather than failing the page.
 */
export async function getEmailFooter(): Promise<FooterDoc> {
  const supabase = await createClient();
  const [footer, refer] = await Promise.all([supabase.from("email_footer").select("doc").maybeSingle(), readReferLinkText(supabase)]);
  if (footer.error) throw footer.error;
  if (refer.error) console.error("email_settings failed:", refer.error);
  const doc = (footer.data?.doc as unknown as FooterDoc | undefined) ?? defaultFooterDoc();
  return withReferLink(doc, referLinkTextOrDefault(refer.text));
}
