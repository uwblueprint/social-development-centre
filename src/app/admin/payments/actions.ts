"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/session";
import type { ActionState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

/*
 * Thin server actions for the Payments page. Each calls an existing RPC (assign_payment, add_tier, update_tier,
 * archive_tier, reorder_tiers) and returns a code the page turns into the design's own words, so a field error, a
 * clash and a failure each show where the design puts them.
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

const validTier = (name: string, price: number) => name.trim() !== "" && name.trim().length <= 60 && Number.isInteger(price) && price >= 1;

/** Adds a tier (add_tier), last in the order. */
export async function addTierAction(name: string, price: number): Promise<Result> {
  await requireAdmin();
  if (!validTier(name, price)) return fail("invalid");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_tier", { p_name: name.trim(), p_price_cad: price });
  if (error) return rpcFailed("add_tier", error);
  if (data === "name_taken") return fail("name_taken");
  if (data !== "added") return fail("invalid");
  refresh();
  return ok;
}

/** Renames or reprices a tier still offered (update_tier). A deleted tier answers "not_found". */
export async function updateTierAction(tierId: string, name: string, price: number): Promise<Result> {
  await requireAdmin();
  if (!validTier(name, price)) return fail("invalid");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("update_tier", { p_tier_id: tierId, p_name: name.trim(), p_price_cad: price });
  if (error) return rpcFailed("update_tier", error);
  if (data === "name_taken") return fail("name_taken");
  if (data === "not_found") return fail("not_found");
  if (data !== "updated") return fail("invalid");
  refresh();
  return ok;
}

/** Deletes a tier (archive_tier): new members can't choose it; people on it keep it. */
export async function archiveTierAction(tierId: string): Promise<Result> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("archive_tier", { p_tier_id: tierId });
  if (error) return rpcFailed("archive_tier", error);
  refresh();
  return ok;
}

/** `tierIds` is every tier still offered, in the new order (reorder_tiers). */
export async function reorderTiersAction(tierIds: string[]): Promise<Result> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("reorder_tiers", { p_ids: tierIds });
  if (error) return rpcFailed("reorder_tiers", error);
  refresh();
  return ok;
}
