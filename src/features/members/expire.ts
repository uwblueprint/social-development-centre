import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

type Db = SupabaseClient<Database>;

/** The most memberships one run ends. expire_memberships never ends more than 200, whatever it's asked. */
export const EXPIRY_LIMIT = 200;
/** The step doesn't start with less than this left before the run's deadline. */
export const EXPIRY_NEEDS_MS = 10_000;
const CALL_MS = 8_000;

export type Expiry = { expired: number; skipped?: "off" | "no_time"; error?: string };

/** `MEMBERSHIP_EXPIRY=off` (or 0, false, no) stops the step. Anything else, or nothing, leaves it on. */
export const expiryIsOff = (value: string | undefined = process.env.MEMBERSHIP_EXPIRY) =>
  ["off", "0", "false", "no"].includes((value ?? "").trim().toLowerCase());

/**
 * The daily run's expiry step (docs/backend/member-directory.md, "Expiry"): ends memberships more than 30 days past
 * their end date, as expire_memberships decides. Never throws. `deadline` is a time in ms.
 */
export async function expireMemberships(db: Db, deadline: number, now: () => number = Date.now): Promise<Expiry> {
  if (expiryIsOff()) return { expired: 0, skipped: "off" };
  if (now() + EXPIRY_NEEDS_MS > deadline) return { expired: 0, skipped: "no_time" };
  try {
    const ended = await db.rpc("expire_memberships", { p_limit: EXPIRY_LIMIT }).abortSignal(AbortSignal.timeout(CALL_MS));
    if (ended.error) throw new Error(ended.error.message);
    const expired = ended.data ?? 0;
    console.info("[membership-expiry] ended", expired);
    return { expired };
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : String(cause);
    console.error("[membership-expiry] stopped:", error);
    return { expired: 0, error };
  }
}
