import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type ReferrerLookup =
  /** The token isn't a current member's: the "This link doesn't work" page. */
  | { status: "unknown" }
  /** The record couldn't be read: the page says so and offers Try again. */
  | { status: "unread" }
  | { status: "found"; firstName: string };

type Connect = () => Promise<Pick<SupabaseClient<Database>, "rpc">>;

/** The member behind a referral link (`referral_page`). Read-only. */
export async function lookUpReferrer(token: string | null | undefined, connect: Connect = createClient): Promise<ReferrerLookup> {
  if (!token) return { status: "unknown" };
  try {
    const { data, error } = await (await connect()).rpc("referral_page", { p_token: token });
    if (error) {
      console.error("referral_page failed:", error.message);
      return { status: "unread" };
    }
    const row = data?.[0];
    return row ? { status: "found", firstName: row.first_name ?? "" } : { status: "unknown" };
  } catch (error) {
    console.error("referral_page failed:", error);
    return { status: "unread" };
  }
}
