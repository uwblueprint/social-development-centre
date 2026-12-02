"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/session";
import type { ActionState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

/*
 * Cash, cheque and e-transfer payments an admin records, fixes or deletes, for People and Payments alike
 * (record_manual_payment, update_payment, delete_payment; docs/product/payment-edit-states.md). Each returns a code the
 * screens turn into their own words.
 */

export type ManualMethod = "cash" | "cheque" | "etransfer";

export type ManualPaymentCode =
  | "failed"
  | "session"
  | "amount"
  | "date"
  | "method"
  | "note"
  | "tier"
  | "not_member"
  | "not_found"
  | "not_manual"
  | "conflict"
  | "invalid";

export interface ManualPaymentInput {
  /** Dollars, at most two decimals. */
  amount: number;
  /** YYYY-MM-DD. */
  date: string;
  method: ManualMethod;
  tierId: string | null;
  note: string;
}

export type ManualPaymentResult = ActionState<{ code?: ManualPaymentCode; paymentId?: string }>;

const MAX_CENTS = 2_147_483_647;
const NOTE_MAX = 2000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const METHODS: readonly string[] = ["cash", "cheque", "etransfer"];

const fail = (code: ManualPaymentCode): ManualPaymentResult => ({ status: "error", data: { code } });

function centsOf(amount: unknown): number | null {
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) return null;
  const cents = Math.round(amount * 100);
  if (Math.abs(amount * 100 - cents) > 1e-6 || cents < 1 || cents > MAX_CENTS) return null;
  return cents;
}

function isDay(text: unknown): text is string {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

/** What's wrong with the input before it reaches the database, or null. */
function check(input: ManualPaymentInput): { cents: number; note: string | null } | ManualPaymentCode {
  const cents = centsOf(input.amount);
  if (cents === null) return "amount";
  if (!isDay(input.date)) return "date";
  if (!METHODS.includes(input.method)) return "method";
  if (input.tierId !== null && !UUID.test(input.tierId)) return "tier";
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if ([...note].length > NOTE_MAX) return "note";
  return { cents, note: note || null };
}

function rpcFailed(what: string, error: { code?: string; message: string }) {
  if (error.code === "42501") return fail("session");
  console.error(`[payments] ${what} failed:`, error.message);
  return fail("failed");
}

function refresh() {
  revalidatePath("/admin/people");
  revalidatePath("/admin/payments");
}

const REFUSED: readonly string[] = ["amount", "date", "method", "note", "tier", "not_member"];

/** Records a payment for a member. Returns its id. */
export async function recordManualPayment(personId: string, input: ManualPaymentInput): Promise<ManualPaymentResult> {
  await requireAdmin();
  if (typeof personId !== "string" || !UUID.test(personId)) return fail("not_member");
  const ok = check(input);
  if (typeof ok === "string") return fail(ok);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_manual_payment", {
    p_person_id: personId,
    p_amount_cents: ok.cents,
    p_paid_on: input.date,
    p_method: input.method,
    p_tier_id: input.tierId,
    p_note: ok.note,
  });
  if (error) {
    if (error.code === "22023" && error.details && REFUSED.includes(error.details)) return fail(error.details as ManualPaymentCode);
    return rpcFailed("record_manual_payment", error);
  }
  refresh();
  return { status: "success", data: { paymentId: data } };
}

/** What the edit form was opened with: if the stored payment has changed since, nothing is saved ("conflict"). */
export type ManualPaymentWas = Partial<ManualPaymentInput>;

function wasJson(was: ManualPaymentWas | undefined) {
  if (!was) return null;
  const out: Record<string, string | number | null> = {};
  if (was.amount !== undefined) {
    const cents = centsOf(was.amount);
    if (cents === null) return undefined;
    out.amount_cents = cents;
  }
  if (was.date !== undefined) {
    if (!isDay(was.date)) return undefined;
    out.paid_on = was.date;
  }
  if (was.method !== undefined) out.method = was.method;
  if (was.tierId !== undefined) {
    if (was.tierId !== null && !UUID.test(was.tierId)) return undefined;
    out.tier_id = was.tierId;
  }
  if (was.note !== undefined) out.note = typeof was.note === "string" ? was.note : "";
  return out;
}

/** Changes a manual payment's tier, amount, date, method and note. */
export async function updateManualPayment(paymentId: string, input: ManualPaymentInput, was?: ManualPaymentWas): Promise<ManualPaymentResult> {
  await requireAdmin();
  if (typeof paymentId !== "string" || !UUID.test(paymentId)) return fail("not_found");
  const ok = check(input);
  if (typeof ok === "string") return fail(ok);
  const pWas = wasJson(was);
  if (pWas === undefined) return fail("conflict");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("update_payment", {
    p_payment_id: paymentId,
    p_tier_id: input.tierId,
    p_amount_cents: ok.cents,
    p_paid_on: input.date,
    p_method: input.method,
    p_note: ok.note,
    p_was: pWas,
  });
  if (error) return rpcFailed("update_payment", error);
  if (data !== "updated") return fail(data === "not_found" || data === "not_manual" || data === "conflict" ? data : "invalid");
  refresh();
  return { status: "success", data: {} };
}

/**
 * Payments' details sheet edits only the tier and the amount; the date, method and note stay as stored.
 */
export async function updateManualPaymentTierAndAmount(
  paymentId: string,
  tierId: string | null,
  amount: number,
  was: { tierId: string | null; amount: number },
): Promise<ManualPaymentResult> {
  await requireAdmin();
  if (typeof paymentId !== "string" || !UUID.test(paymentId)) return fail("not_found");
  const supabase = await createClient();
  const { data: row, error } = await supabase.from("payments").select("paid_at, method, note").eq("id", paymentId).maybeSingle();
  if (error) return rpcFailed("read payment", error);
  if (!row) return fail("not_found");
  if (!METHODS.includes(row.method)) return fail("not_manual");
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(row.paid_at));
  const method = row.method as ManualMethod;
  const note = row.note ?? "";
  return updateManualPayment(paymentId, { amount, date, method, tierId, note }, { ...was, date, method, note });
}

/** Deletes a manual payment recorded by mistake. Not a refund. */
export async function deleteManualPayment(paymentId: string): Promise<ManualPaymentResult> {
  await requireAdmin();
  if (typeof paymentId !== "string" || !UUID.test(paymentId)) return fail("not_found");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_payment", { p_payment_id: paymentId });
  if (error) return rpcFailed("delete_payment", error);
  if (data !== "deleted") return fail(data === "not_manual" ? "not_manual" : "not_found");
  refresh();
  return { status: "success", data: {} };
}
