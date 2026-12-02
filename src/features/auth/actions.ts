"use server";
import { NO_BACKEND } from "@/lib/demoData";

import { redirect, RedirectType } from "next/navigation";
import { normalizeEmail } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";
import { createSecretClient } from "@/lib/supabase/secret";
import { finishSignIn } from "./finish";
import { emailSignInLink } from "./links";
import { isPortal, portals, safeAdminPath, type Portal } from "./portals";

export type SignInResult = "sent" | "invalid-email" | "not-allowed" | "rate-limited" | "failed";

/**
 * Admins only: members don't sign in. `next` is where the admin was going when they were asked to sign
 * in. The answer is "sent" whether or not the email has access, so it doesn't reveal who the admins are.
 */
export async function sendSignInLink(portal: Portal, input: string, next?: string): Promise<SignInResult> {
  const email = normalizeEmail(input);
  if (!email) return "invalid-email";
  if (portal !== "admin") return "failed";

  // With the secret key once it's set; until then the public key, which can_sign_in allows until
  // supabase/migrations/20261023000200_can_sign_in_server_only.sql is applied.
  const db = createSecretClient() ?? (await createClient());
  const { data: allowed, error } = await db.rpc("can_sign_in", {
    p_email: email,
    p_portal: portal,
  });
  if (error) {
    console.error("can_sign_in failed:", error.message);
    return "failed";
  }
  if (!allowed) return "sent";

  // Five links an hour for each address (sign_in_link_allowed). Past that nothing is sent, and the answer
  // stays the same. If the check itself fails the link still goes out: signing in matters more.
  const { data: underLimit, error: limitError } = await db.rpc("sign_in_link_allowed", { p_email: email });
  if (limitError) console.error("sign_in_link_allowed failed:", limitError.message);
  else if (!underLimit) {
    console.error("Sign-in email not sent: over the limit for this address");
    return "sent";
  }

  const { error: sendError } = await emailSignInLink(email, portal, safeAdminPath(next));
  if (sendError) {
    console.error("Sign-in email failed:", sendError.code ?? sendError.message);
    // Any answer other than "sent" would differ from the one an unknown email gets, and so reveal that
    // this email is an admin. Answer the same; the error is in the logs.
  }
  return "sent";
}

/**
 * The button on /auth/confirm: verify the link, link the login to its person, then send them straight
 * to the app. Only this uses the link up; opening the page doesn't. Problems go back to the sign-in
 * page as `?error=`: `broken` (the link lost its token, e.g. copied in part), `expired` (used or older
 * than an hour; Supabase can't tell those apart), `no-access` (no longer an admin) or `failed`
 * (anything else).
 */
export async function confirmSignIn(portalInput: Portal, tokenHash: string, next: string | null): Promise<void> {
  if (NO_BACKEND) redirect("/admin");
  const portal = isPortal(portalInput) ? portalInput : "member";
  const { signInPath } = portals[portal];
  if (typeof tokenHash !== "string" || tokenHash.length < 20) redirect(`${signInPath}?error=broken`);

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
  if (error) {
    console.error("Sign-in link failed:", error.code ?? error.message);
    redirect(`${signInPath}?error=${error.code === "otp_expired" ? "expired" : "failed"}`);
  }

  const result = await finishSignIn(supabase, portal, typeof next === "string" ? next : null);
  // Replace, so Back doesn't return to a link that is now used up.
  redirect("destination" in result ? result.destination : `${signInPath}?error=${result.error}`, RedirectType.replace);
}

/**
 * Whether this browser now has a session for the portal. Check your inbox asks every few seconds, so
 * when the link is opened in another tab, the first tab can say "You're in!" instead of waiting.
 * Sessions live in cookies, which every tab shares.
 */
export async function isSignedIn(portal: Portal): Promise<boolean> {
  if (!isPortal(portal)) return false;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return false;
  if (portal === "member") return true;
  const { data: isAdmin } = await supabase.rpc("is_admin");
  return isAdmin === true;
}

export async function signOut(portal: Portal) {
  // The keyless demo has no session to end.
  if (NO_BACKEND) redirect("/admin");
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect(`${portals[isPortal(portal) ? portal : "member"].signInPath}?reason=signed-out`);
}
