import "server-only";
import { REPLY_TO } from "@/features/automatic-emails/footer";
import { createClient } from "@/lib/supabase/server";

/** Where replies go now: the address saved in Settings, or REPLY_TO when none is. Throws when it can't be read. */
export async function getReplyTo(): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_reply_to");
  if (error) throw error;
  return data || REPLY_TO;
}
