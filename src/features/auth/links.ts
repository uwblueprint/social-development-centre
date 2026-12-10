import "server-only";
import { headers } from "next/headers";
import { renderAdminInvite, type Adder } from "@/features/admins/inviteEmail";
import { savedReplyTo } from "@/features/automatic-emails/replyTo";
import { canSend, createSender } from "@/features/automatic-emails/sender";
import { appOrigin } from "@/lib/appOrigin";
import { normalizeEmail } from "@/lib/email";
import { requestOrigin } from "@/lib/requestOrigin";
import { createClient } from "@/lib/supabase/server";
import { createSecretClient } from "@/lib/supabase/secret";
import type { Portal } from "./portals";

export async function emailSignInLink(email: string, portal: Portal, next?: string) {
  const origin = appOrigin((await headers()).get("origin"));
  const supabase = await createClient();
  const redirect = new URL("/auth/confirm", origin ?? undefined);
  redirect.searchParams.set("portal", portal);
  if (next) redirect.searchParams.set("next", next);
  return supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect.toString() } });
}

/**
 * "You're now a Potluck admin" (docs/backend/system-emails.md, section 2), from Add admin and Resend invite. No
 * sign-in link: an invite can sit unread for days, so it sends them to the sign-in page instead. Whether it really
 * sent: the caller is an admin, so unlike the public sign-in form there's nothing to hide. Only sends to someone
 * who is an admin. Named as from whoever added them; `sentBy` when that isn't known.
 */
export async function sendAdminInvite(input: string, sentBy: { id: string }): Promise<boolean> {
  const email = normalizeEmail(input);
  if (!email) return false;
  if (!canSend()) {
    console.error("Admin invite not sent: SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASSWORD are not all set");
    return false;
  }
  const secret = createSecretClient();
  const db = secret ?? (await createClient());
  const { data: allowed, error } = await db.rpc("can_sign_in", { p_email: email, p_portal: "admin" });
  if (error || !allowed) return false;
  if (!secret) {
    console.error("Admin invite not sent: SUPABASE_SECRET_KEY is not set, so their login can't be made");
    return false;
  }

  try {
    // Their login, made now and confirmed, so asking for a link works even if new sign-ups are turned off. Opening a link still proves the address.
    const { error: userError } = await secret.auth.admin.createUser({ email, email_confirm: true });
    if (userError && userError.code !== "email_exists" && userError.code !== "user_already_exists") {
      console.error("Admin invite: couldn't make their login:", userError.code ?? userError.message);
      return false;
    }
    const adder = await whoAdded(db, email, sentBy.id);
    if (!adder) return false;
    const result = await createSender(await savedReplyTo(secret)).send(renderAdminInvite(email, adder, appOrigin(await requestOrigin())));
    if (!result.ok) console.error("Admin invite failed:", result.error);
    // Only logged (outside production, an address not on EMAIL_TEST_ALLOWLIST): it didn't reach them.
    else if (result.messageId.startsWith("log:")) console.error("Admin invite only logged, not sent");
    return result.ok && !result.messageId.startsWith("log:");
  } catch (thrown) {
    console.error("Admin invite failed:", thrown instanceof Error ? thrown.message : thrown);
    return false;
  }
}

type Db = NonNullable<ReturnType<typeof createSecretClient>> | Awaited<ReturnType<typeof createClient>>;

async function whoAdded(db: Db, email: string, fallbackId: string): Promise<Adder | null> {
  const { data: invited } = await db.from("people").select("id").eq("email", email).maybeSingle();
  const { data: admin } = invited
    ? await db.from("admins").select("added_by").eq("person_id", invited.id).maybeSingle()
    : { data: null };
  for (const id of new Set([admin?.added_by, fallbackId])) {
    if (!id) continue;
    const { data: person, error } = await db
      .from("people")
      .select("email, first_name, full_name, deleted_at")
      .eq("id", id)
      .maybeSingle();
    if (error) console.error("Admin invite: couldn't read who added them:", error.message);
    if (person && !person.deleted_at) return { email: person.email, firstName: person.first_name, fullName: person.full_name };
  }
  return null;
}
