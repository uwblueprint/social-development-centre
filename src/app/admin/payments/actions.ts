"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/session";
import type { ActionState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

/*
 * Thin server actions for the Payments page. Each calls an existing RPC (assign_payment) and returns a code the
 * page turns into the design's own words, so a clash and a failure each show where the design puts them. Tiers
 * are edited on the Join page now (src/features/join-page/actions.ts).
 */

/** What went wrong, in the page's terms. "session": the admin session ended (the RPC raised 42501). */
export type PaymentsActionCode = "failed" | "session" | "not_member" | "already_assigned" | "name_taken" | "not_found" | "invalid";

type Result = ActionState<{ code?: PaymentsActionCode }>;

const ok: Result = { status: "success" };
const fail = (code: PaymentsActionCode): Result => ({ status: "error", data: { code } });

function rpcFailed(what: string, error: { code?: string; message: string }): Result {
  if (error.code === "42501") return fail("session");
  console.error(`[payments] ${what} failed:`, error.message);
  return fail("failed");
}

function refresh() {
  revalidatePath("/admin/payments");
  revalidatePath("/tiers");
}

/** Links an unmatched payment to a member (assign_payment). */
export async function matchPayment(paymentId: string, personId: string): Promise<Result> {
  await requireAdmin();
  if (!paymentId || !personId) return fail("invalid");
  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_payment", { p_payment_id: paymentId, p_person_id: personId });
  if (error) {
    // assign_payment raises 22023 for both of these; only the message tells them apart.
    if (/not a member/i.test(error.message)) return fail("not_member");
    if (/already assigned/i.test(error.message)) return fail("already_assigned");
    return rpcFailed("assign_payment", error);
  }
  refresh();
  return ok;
}
