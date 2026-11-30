import "server-only";
import { headers } from "next/headers";
import { normalizeEmail } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";
import { createSecretClient } from "@/lib/supabase/secret";
import type { Portal } from "./portals";

export async function emailSignInLink(email: string, portal: Portal, next?: string) {
  const origin = (await headers()).get("origin");
  const supabase = await createClient();
  const redirect = new URL("/auth/confirm", origin ?? undefined);
  redirect.searchParams.set("portal", portal);
  if (next) redirect.searchParams.set("next", next);
  return supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect.toString() } });
}

/**
 * An admin sends another admin their sign-in link. Whether it really sent: the caller is an admin, so
 * unlike the public sign-in form there's nothing to hide. Only sends to someone who is an admin.
 */
export async function sendAdminInvite(input: string): Promise<boolean> {
  const email = normalizeEmail(input);
  if (!email) return false;
  const db = createSecretClient() ?? (await createClient());
  const { data: allowed, error } = await db.rpc("can_sign_in", { p_email: email, p_portal: "admin" });
  if (error || !allowed) return false;
  const { error: sendError } = await emailSignInLink(email, "admin");
  if (sendError) console.error("Admin invite failed:", sendError.code ?? sendError.message);
  return !sendError;
}
