import { REPLY_TO } from "./footer";
import type { createSecretClient } from "@/lib/supabase/secret";

type Client = NonNullable<ReturnType<typeof createSecretClient>>;

/**
 * The reply-to address saved in Settings (app_settings), read with the secret key once per run or request and given to
 * createSender. Nothing saved, no secret key or a failed read: REPLY_TO, so sending never waits on it.
 */
export async function savedReplyTo(db: Client | null): Promise<string> {
  if (!db) return REPLY_TO;
  try {
    const { data, error } = await db.from("app_settings").select("reply_to").maybeSingle();
    if (error) {
      console.error("[reply-to] app_settings failed:", error.message);
      return REPLY_TO;
    }
    return data?.reply_to || REPLY_TO;
  } catch (thrown) {
    console.error("[reply-to] app_settings failed:", thrown instanceof Error ? thrown.message : thrown);
    return REPLY_TO;
  }
}
