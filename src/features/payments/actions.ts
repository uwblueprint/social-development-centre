"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { sendCancellationEmails } from "@/features/cancel-membership/email";
import { requireAdmin, requireMember } from "@/features/auth/session";
import { appOrigin } from "@/lib/appOrigin";
import type { ActionState } from "@/lib/forms";
import { requestOrigin } from "@/lib/requestOrigin";
import { createClient } from "@/lib/supabase/server";
import { createSecretClient } from "@/lib/supabase/secret";
import { findPlan } from "./config";
import { adminCopy, memberCopy, updatePaymentCopy } from "./copy";
import {
  activateSubscription,
  cancelSubscription,
  createSubscription,
  getSubscription,
  isPayPalConfigured,
  PayPalError,
  stopSubscription,
} from "./paypal";
import { planFor } from "./plans";
import { LIVE_STATUSES as LIVE } from "./types";

/** Subscriptions a member can cancel: they're paying, or trying to. */
const PAYING = ["active", "payment_problem", "suspended"];

/**
 * Starting, cancelling and resuming a membership subscription. Every action checks who is signed in
 * first, then writes with the secret key (members can't write payment tables themselves). PayPal's
 * webhooks keep the same rows up to date afterwards, so writing here too only makes the screens
 * update sooner.
 *
 * Cancelling ends the subscription and the membership at once (client, 27 Nov 2026; confirmed 29 Nov).
 * Rejoining is a new subscription and a new membership. docs/backend/payments.md.
 */

type Db = ReturnType<typeof secretClient>;

function secretClient() {
  const db = createSecretClient();
  if (!db) throw new Error("SUPABASE_SECRET_KEY is not set");
  return db;
}

const now = () => new Date().toISOString();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------- member ----------

/**
 * The Pay / Resubscribe button. Form field: `plan`. In order:
 * - Cancelled, but before cancel_at: reactivate the same PayPal subscription. No PayPal page, no new charge.
 * - Cancelled, after cancel_at: end the old one for good in PayPal, then start anew.
 * - Pending (they went to PayPal before): ask PayPal what happened first, so nobody pays twice.
 * - Otherwise: create the subscription in PayPal and send the member to PayPal to approve it.
 */
export async function startSubscription(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const member = await requireMember();
  if (!isPayPalConfigured()) return { status: "error", message: memberCopy.errors.notConfigured };
  const plan = findPlan(String(formData.get("plan") ?? ""));
  if (!plan?.paypalPlanId) return { status: "error", message: memberCopy.errors.unknownPlan };

  const db = secretClient();
  const { data: live, error } = await db
    .from("subscriptions")
    .select("id, status, paypal_subscription_id, cancel_at")
    .eq("person_id", member.id)
    .in("status", LIVE)
    .maybeSingle();
  if (error) return failed("startSubscription lookup", error);

  if (live?.status === "cancelling") {
    const stillPaidFor = live.cancel_at !== null && new Date(live.cancel_at) > new Date();
    if (stillPaidFor) {
      const reactivated = await reactivate(db, live);
      if (reactivated) return reactivated;
      // PayPal wouldn't reactivate it (e.g. the member cancelled it in their PayPal account): start anew.
    }
    // Past the billing date: end the paused one for good (nothing else does yet), then start anew.
    const ended = await endForGood(db, live, "Cancelled: billing date passed before resubscribing");
    if (ended) return ended;
  } else if (live?.status === "pending") {
    const settled = await settlePending(db, live);
    if (settled) return settled;
  } else if (live) {
    return { status: "error", message: memberCopy.errors.alreadyPaying };
  }

  const base = await requestOrigin();
  let approveUrl: string;
  try {
    const created = await createSubscription({
      planId: plan.paypalPlanId,
      personId: member.id,
      email: member.email,
      returnUrl: `${base}/membership/thanks`,
      cancelUrl: `${base}/`,
    });
    const saved = await db.from("subscriptions").insert({
      person_id: member.id,
      paypal_subscription_id: created.id,
      paypal_plan_id: plan.paypalPlanId,
      status: "pending",
    });
    // 23505: another tab started one at the same moment (one live subscription per member). The one
    // we just created is never approved, so it can't charge anyone.
    if (saved.error?.code === "23505") return { status: "error", message: memberCopy.errors.alreadyStarted };
    if (saved.error) return failed("startSubscription save", saved.error);
    approveUrl = created.approveUrl;
  } catch (cause) {
    return paypalFailed("startSubscription", cause, memberCopy.errors.paypalDown);
  }
  redirect(approveUrl);
}

/** Reactivates a paused subscription. Null when PayPal refuses (422), so the caller starts a new one. */
async function reactivate(
  db: Db,
  live: { id: string; paypal_subscription_id: string },
): Promise<ActionState | null> {
  try {
    await activateSubscription(live.paypal_subscription_id, "Resubscribed before the next billing date");
  } catch (cause) {
    if (cause instanceof PayPalError && cause.status === 422) {
      console.error(`[payments] reactivate ${live.paypal_subscription_id} refused: ${cause.body}`);
      return null;
    }
    return paypalFailed("reactivate", cause, memberCopy.errors.paypalDown);
  }

  let nextBillingAt: string | null = null;
  try {
    nextBillingAt = (await getSubscription(live.paypal_subscription_id)).billing_info?.next_billing_time ?? null;
  } catch (cause) {
    console.error(`[payments] couldn't refresh ${live.paypal_subscription_id}:`, cause);
  }
  const updated = await db
    .from("subscriptions")
    .update({
      status: "active",
      cancel_at: null,
      cancelled_at: null,
      cancelled_by: null,
      failed_attempts: 0,
      last_failed_at: null,
      ...(nextBillingAt ? { next_billing_at: nextBillingAt } : {}),
      updated_at: now(),
    })
    .eq("id", live.id);
  if (updated.error) return failed("reactivate save", updated.error);

  revalidatePath("/");
  revalidatePath("/admin/payments");
  return { status: "success", message: memberCopy.resubscribed };
}

/** Cancels it in PayPal for good and ends the membership. Null on success, or the error to show. */
async function endForGood(
  db: Db,
  live: { id: string; paypal_subscription_id: string },
  reason: string,
  cancelledBy?: string,
  source: "member" | "admin" | "paypal" = "paypal",
  memberReason?: string,
): Promise<ActionState | null> {
  try {
    await stopSubscription(live.paypal_subscription_id, reason);
  } catch (cause) {
    return paypalFailed("endForGood", cause, memberCopy.errors.paypalDown);
  }
  const ended = await db.rpc("end_paid_membership", {
    p_subscription_id: live.id,
    p_source: source,
    ...(cancelledBy ? { p_cancelled_by: cancelledBy } : {}),
    ...(memberReason ? { p_reason: memberReason } : {}),
  });
  if (ended.error) return failed("end_paid_membership", ended.error);
  return null;
}

/**
 * The member went to PayPal before and we haven't heard how it ended. Ask PayPal:
 * - Active: they did pay. Mark it active and stop, so no second subscription is made.
 * - Approved but not active yet: cancel it so it never charges, then the caller starts a new one.
 * - Never approved (or gone): drop our row; the caller starts a new one.
 * Null when the caller should go on and start a new subscription.
 */
async function settlePending(
  db: Db,
  live: { id: string; paypal_subscription_id: string },
): Promise<ActionState | null> {
  let paypalStatus: string | null = null;
  let nextBillingAt: string | null = null;
  try {
    const subscription = await getSubscription(live.paypal_subscription_id);
    paypalStatus = subscription.status;
    nextBillingAt = subscription.billing_info?.next_billing_time ?? null;
  } catch (cause) {
    if (!(cause instanceof PayPalError && cause.status === 404)) {
      return paypalFailed("settlePending lookup", cause, memberCopy.errors.paypalDown);
    }
  }

  if (paypalStatus === "ACTIVE") {
    const updated = await db
      .from("subscriptions")
      .update({ status: "active", next_billing_at: nextBillingAt, updated_at: now() })
      .eq("id", live.id)
      .eq("status", "pending");
    if (updated.error) return failed("settlePending activate", updated.error);
    revalidatePath("/");
    revalidatePath("/admin/payments");
    return { status: "success", message: memberCopy.alreadyActive };
  }

  if (paypalStatus === "APPROVED") {
    try {
      await cancelSubscription(live.paypal_subscription_id, "Replaced by a new subscription before it started");
    } catch (cause) {
      if (!(cause instanceof PayPalError && cause.status === 422)) {
        return paypalFailed("settlePending cancel", cause, memberCopy.errors.paypalDown);
      }
    }
  }

  const removed = await db.from("subscriptions").delete().eq("id", live.id).eq("status", "pending");
  if (removed.error) return failed("settlePending replace", removed.error);
  return null;
}

/** Shared by the member's and an admin's Cancel. */
function stopPayments(
  db: Db,
  live: { id: string; paypal_subscription_id: string },
  who: "member" | "admin",
  cancelledBy?: string,
): Promise<ActionState | null> {
  const reason = who === "member" ? "Cancelled by the member" : "Cancelled by an SDC admin";
  return endForGood(db, live, reason, cancelledBy, who);
}

/** The member cancels: PayPal stops charging and their membership ends. */
export async function cancelMyMembership(): Promise<ActionState> {
  const member = await requireMember();
  const db = secretClient();
  const { data: live, error } = await db
    .from("subscriptions")
    .select("id, status, paypal_subscription_id, next_billing_at")
    .eq("person_id", member.id)
    .in("status", PAYING)
    .maybeSingle();
  if (error) return failed("cancelMyMembership lookup", error);
  if (!live) return { status: "error", message: memberCopy.errors.nothingToCancel };

  const stopped = await stopPayments(db, live, "member");
  if (stopped) return stopped;

  revalidatePath("/");
  revalidatePath("/admin/payments");
  return { status: "success" };
}

/**
 * The member cancels from the link in their emails (/cancel/<token>). No sign-in: the person token
 * (people.unsubscribe_token) is the proof. Safe to repeat. "unknown": the token isn't anyone's.
 */
export async function cancelByToken(token: string, reason?: string): Promise<"cancelled" | "unknown" | "failed"> {
  if (!UUID.test(token)) return "unknown";
  const db = createSecretClient();
  if (!db) return "failed";
  const { data: person, error } = await db.from("people").select("id").eq("unsubscribe_token", token).maybeSingle();
  if (error) {
    console.error("cancelByToken lookup failed:", error.message);
    return "failed";
  }
  if (!person) return "unknown";

  // Pending ones too: left alone, approving it later in PayPal would charge them every year.
  const { data: live, error: liveError } = await db
    .from("subscriptions")
    .select("id, paypal_subscription_id")
    .eq("person_id", person.id)
    .in("status", LIVE)
    .maybeSingle();
  if (liveError) {
    console.error("cancelByToken subscription lookup failed:", liveError.message);
    return "failed";
  }
  if (live && (await endForGood(db, live, "Cancelled by the member", undefined, "member", reason))) return "failed";

  // Members who pay by cash or e-transfer have no subscription; this ends their membership.
  const ended = await db.rpc("cancel_by_token", { p_token: token, ...(reason ? { p_reason: reason } : {}) });
  if (ended.error) {
    console.error("cancel_by_token failed:", ended.error.message);
    return "failed";
  }
  revalidatePath("/admin/payments");
  revalidatePath("/admin/people");
  const origin = appOrigin(await requestOrigin());
  after(() => sendCancellationEmails(origin));
  return "cancelled";
}

/** Resumes a suspended subscription, after the member has fixed their payment method in PayPal. */
export async function resumeMyMembership(): Promise<ActionState> {
  const member = await requireMember();
  const db = secretClient();
  const { data: live, error } = await db
    .from("subscriptions")
    .select("id, paypal_subscription_id")
    .eq("person_id", member.id)
    .eq("status", "suspended")
    .maybeSingle();
  if (error) return failed("resumeMyMembership lookup", error);
  if (!live) return { status: "error", message: memberCopy.errors.nothingToResume };
  return resume(db, live);
}

/**
 * Resume from the payment update link (/update-payment/<token>), after the member fixed their payment method
 * in PayPal. No sign-in: the subscription's update_token is the proof, and it can only resume that one.
 */
export async function resumeByToken(token: string): Promise<ActionState> {
  if (!UUID.test(token)) return { status: "error", message: memberCopy.errors.nothingToResume };
  const db = secretClient();
  const { data: live, error } = await db
    .from("subscriptions")
    .select("id, paypal_subscription_id")
    .eq("update_token", token)
    .eq("status", "suspended")
    .maybeSingle();
  if (error) return failed("resumeByToken lookup", error);
  if (!live) return { status: "error", message: memberCopy.errors.nothingToResume };
  const resumed = await resume(db, live);
  if (resumed.status === "success") revalidatePath(`/update-payment/${token}`);
  return resumed;
}

/**
 * "Pay again" on the payment update link (/update-payment/<token>), for someone who can't change their card in
 * PayPal (they paid without a PayPal account). Form field: `tier`. Ends the failing subscription, then starts a
 * new yearly one on the chosen tier through the join flow and sends them to PayPal. They stay a member the whole
 * time: complete_join finds them by email and puts the new subscription on their existing membership, so their
 * join date and history carry on and no join emails go out. A new year starts the day they pay.
 */
export async function payAgainByToken(token: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const errors = updatePaymentCopy.errors;
  if (!UUID.test(token)) return { status: "error", message: errors.cantPayAgain };
  if (!isPayPalConfigured()) return { status: "error", message: memberCopy.errors.notConfigured };
  const tierId = String(formData.get("tier") ?? "");
  if (!UUID.test(tierId)) return { status: "error", message: errors.chooseTier };

  const db = secretClient();
  const { data: sub, error } = await db
    .from("subscriptions")
    .select("id, status, paypal_subscription_id, person_id, person:people!subscriptions_person_id_fkey(email, first_name, last_name, deleted_at, memberships(person_id))")
    .eq("update_token", token)
    .maybeSingle();
  if (error) return failed("payAgainByToken lookup", error);
  const person = sub?.person;
  const failing = sub?.status === "payment_problem" || sub?.status === "suspended";
  if (!sub || !person || person.deleted_at || !person.memberships || !(failing || sub.status === "cancelled")) {
    return { status: "error", message: errors.cantPayAgain };
  }

  const { data: tier, error: tierError } = await db
    .from("tiers")
    .select("id, name, price_cad")
    .eq("id", tierId)
    .is("archived_at", null)
    .maybeSingle();
  if (tierError) return failed("payAgainByToken tier", tierError);
  if (!tier) return { status: "error", message: errors.chooseTier };

  const { count, error: liveError } = await db
    .from("subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("person_id", sub.person_id!)
    .neq("id", sub.id)
    .in("status", LIVE);
  if (liveError) return failed("payAgainByToken live", liveError);
  if (count) return { status: "error", message: memberCopy.errors.alreadyPaying };

  if (failing) {
    // Here first, so PayPal's CANCELLED webhook finds it already cancelled and leaves the membership alone
    // (end_paid_membership only acts on one that isn't cancelled yet).
    const ended = await db
      .from("subscriptions")
      .update({ status: "cancelled", cancelled_at: now(), updated_at: now() })
      .eq("id", sub.id)
      .eq("status", sub.status);
    if (ended.error) return failed("payAgainByToken end", ended.error);
    try {
      await stopSubscription(sub.paypal_subscription_id, "Replaced: paying again with a new payment method");
    } catch (cause) {
      await db.from("subscriptions").update({ status: sub.status, cancelled_at: null, updated_at: now() }).eq("id", sub.id);
      return paypalFailed("payAgainByToken stop", cause, memberCopy.errors.paypalDown);
    }
    revalidatePath("/admin/payments");
    revalidatePath("/admin/people");
  }

  const origin = await requestOrigin();
  let approveUrl: string;
  try {
    const planId = await planFor(db, tier);
    const created = await createSubscription({
      planId,
      email: person.email,
      returnUrl: `${origin}/join/thank-you`,
      cancelUrl: `${origin}/update-payment/${token}`,
    });
    // The join flow's own save: complete_join matches them by email when PayPal confirms. The names are only used
    // for someone new, never to rename an existing person, so a missing one gets a stand-in.
    const saved = await db.rpc("begin_join", {
      p_paypal_subscription_id: created.id,
      p_paypal_plan_id: planId,
      p_tier_id: tier.id,
      p_first_name: person.first_name?.trim() || "Member",
      p_last_name: person.last_name?.trim() || "Member",
      p_email: person.email,
    });
    if (!saved.data) {
      if (saved.error) console.error("[payments] payAgainByToken begin_join failed:", saved.error.message);
      await stopSubscription(created.id, "Not started");
      return { status: "error", message: memberCopy.errors.generic };
    }
    approveUrl = created.approveUrl;
  } catch (cause) {
    return paypalFailed("payAgainByToken start", cause, memberCopy.errors.paypalDown);
  }
  redirect(approveUrl);
}

/** Turns a suspended subscription back on in PayPal, then here. */
async function resume(db: Db, live: { id: string; paypal_subscription_id: string }): Promise<ActionState> {
  try {
    await activateSubscription(live.paypal_subscription_id, "Resumed by the member");
  } catch (cause) {
    return paypalFailed("resume", cause, memberCopy.errors.resumeFailed);
  }
  const updated = await db
    .from("subscriptions")
    .update({ status: "active", failed_attempts: 0, last_failed_at: null, updated_at: now() })
    .eq("id", live.id);
  if (updated.error) return failed("resume save", updated.error);

  revalidatePath("/");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/people");
  return { status: "success" };
}

// ---------- admin ----------

/** An admin cancels a member's subscription. Same result as the member cancelling. */
export async function cancelMemberSubscription(personId: string): Promise<ActionState> {
  const admin = await requireAdmin();
  const db = secretClient();
  const { data: live, error } = await db
    .from("subscriptions")
    .select("id, status, paypal_subscription_id, next_billing_at")
    .eq("person_id", personId)
    .in("status", LIVE)
    .maybeSingle();
  if (error) return failed("cancelMemberSubscription lookup", error);
  if (!live) return { status: "error", message: adminCopy.errors.generic };

  const stopped = await stopPayments(db, live, "admin", admin.id);
  if (stopped) return stopped.message === memberCopy.errors.paypalDown ? { status: "error", message: adminCopy.errors.paypalDown } : stopped;

  revalidatePath("/admin/payments");
  revalidatePath("/admin/people");
  return { status: "success" };
}

/** Links an unmatched payment to a member. Form field: `personId`. */
export async function assignPayment(paymentId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const personId = String(formData.get("personId") ?? "");
  if (!personId) return { status: "error", fieldErrors: { personId: adminCopy.errors.chooseMember } };

  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_payment", { p_payment_id: paymentId, p_person_id: personId });
  if (error) return failed("assign_payment", error);
  revalidatePath("/admin/payments");
  return { status: "success", message: adminCopy.assignDone };
}

// ---------- shared ----------

function failed(what: string, error: { message: string }): ActionState {
  console.error(`[payments] ${what} failed:`, error.message);
  return { status: "error", message: memberCopy.errors.generic };
}

function paypalFailed(what: string, cause: unknown, message: string): ActionState {
  console.error(`[payments] ${what}: PayPal call failed:`, cause instanceof PayPalError ? `${cause.status} ${cause.body}` : cause);
  return { status: "error", message };
}
