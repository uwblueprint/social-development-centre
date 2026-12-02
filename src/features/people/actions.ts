"use server";

import { sendAdminInvite } from "@/features/auth/links";
import type { Portal } from "@/features/auth/portals";
import { requireAdmin } from "@/features/auth/session";
import type { ActionState } from "@/lib/forms";

/** Only admins sign in, and it only sends to someone who still is one. */
export async function resendSignInLink(portal: Portal, email: string): Promise<ActionState> {
  const me = await requireAdmin();
  return portal === "admin" && (await sendAdminInvite(email, me))
    ? { status: "success", message: "Sent" }
    : { status: "error", message: "Didn’t send. Try again." };
}
