"use server";

import { memberCopy } from "@/features/payments/copy";
import { createSubscription, getPlan, isPayPalConfigured, stopSubscription } from "@/features/payments/paypal";
import { chargesExactly, yearlyCharge } from "@/features/payments/planChoice";
import { planFor } from "@/features/payments/plans";
import { giftsEnabled } from "./gifts";
import { parseUuid } from "@/features/referrals/types";
import { usableEmail } from "@/lib/email";
import { requestOrigin } from "@/lib/requestOrigin";
import { createClient } from "@/lib/supabase/server";
import { createSecretClient } from "@/lib/supabase/secret";

/**
 * The public join page's two actions (docs/backend/join.md). Open to anyone, so every argument is
 * untrusted. The browser never sends an amount or a PayPal plan: only which tier.
 */

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function slug(source: unknown): string | undefined {
  return typeof source === "string" && source.length <= 520 && SLUG.test(source) ? source : undefined;
}

/** The join page loaded from a signup link. Never throws: counting must not get in the way of joining. */
export async function recordSignupLinkClick(source: unknown, visitId: unknown): Promise<void> {
  const p_source = slug(source);
  const p_visit_id = parseUuid(visitId);
  // Local UI work without Supabase credentials: nothing to count into.
  if (!p_source || !p_visit_id || !process.env.NEXT_PUBLIC_SUPABASE_URL) return;
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("record_signup_link_click", { p_source, p_visit_id });
    if (error) console.error("record_signup_link_click failed:", error.message);
  } catch (error) {
    console.error("record_signup_link_click failed:", error);
  }
}

/** How they arrived, read from the link by the page: a referral id, or a signup link's slug and this visit's id. */
export interface Arrival {
  referralId?: string;
  source?: string;
  visit?: string;
}

/**
 * Pay with PayPal: starts a yearly subscription on the tier's plan and returns PayPal's page to approve
 * it. They become a member when PayPal confirms the payment (completeJoin), not here.
 *
 * With `gift` ("Support gifted memberships") the plan is the tier's gift plan, which PayPal must confirm charges
 * exactly twice the tier's price, the price the page showed (`shownPrice`). Anything else is refused before PayPal
 * is asked for a subscription; there is never a fall back to the plain plan.
 */
export async function startJoin(
  arrival: Arrival,
  input: { firstName: string; lastName: string; email: string; planId: string; gift?: boolean; shownPrice?: number },
): Promise<{ url: string } | { error: string }> {
  const errors = memberCopy.errors;
  const firstName = String(input?.firstName ?? "").trim();
  const lastName = String(input?.lastName ?? "").trim();
  const email = usableEmail(String(input?.email ?? ""));
  const tierId = parseUuid(input?.planId);
  const valid = firstName && lastName && firstName.length <= 100 && lastName.length <= 100;
  if (!valid || !email) return { error: errors.generic };
  const db = createSecretClient();
  if (!db || !isPayPalConfigured()) return { error: errors.notConfigured };

  if (!tierId) return { error: errors.unknownPlan };
  const found = await db.from("tiers").select("id, name, price_cad").eq("id", tierId).is("archived_at", null).maybeSingle();
  if (found.error) return { error: errors.generic };
  const tier = found.data;
  if (!tier) return { error: errors.unknownPlan };
  const gift = input?.gift === true;
  if (gift) {
    if (!giftsEnabled()) return { error: errors.generic };
    if (input.shownPrice !== tier.price_cad) return { error: errors.unknownPlan };
    const ready = await db.rpc("gifts_ready");
    if (ready.error || ready.data !== true) return { error: errors.generic };
  }

  const referralId = parseUuid(arrival?.referralId);
  const source = slug(arrival?.source);
  const visit = parseUuid(arrival?.visit);
  const back = new URLSearchParams({
    paypal: "cancelled",
    ...(referralId ? { ref: referralId } : {}),
    ...(source ? { source } : {}),
  });
  const origin = await requestOrigin();

  try {
    const planId = await planFor(db, tier, gift);
    if (gift && !chargesExactly(await getPlan(planId), yearlyCharge(tier, true) * 100)) {
      console.error(`[join] gift plan ${planId} doesn't charge twice ${tier.price_cad} CAD a year; refused`);
      return { error: errors.generic };
    }
    const created = await createSubscription({
      planId,
      email,
      returnUrl: `${origin}/join/thank-you`,
      cancelUrl: `${origin}/join?${back}`,
    });
    const saved = await db.rpc("begin_join", {
      p_paypal_subscription_id: created.id,
      p_paypal_plan_id: planId,
      p_tier_id: tier.id,
      p_first_name: firstName,
      p_last_name: lastName,
      p_email: email,
      ...(referralId ? { p_referral_id: referralId } : {}),
      ...(source ? { p_source: source } : {}),
      ...(visit ? { p_visit_id: visit } : {}),
      ...(gift ? { p_gift: true } : {}),
    });
    if (saved.data) return { url: created.approveUrl };
    // Not saved (they already pay, too many tries, or the save failed): it must not be left to be approved.
    if (saved.error) console.error("[join] begin_join failed:", saved.error.message);
    await stopSubscription(created.id, "Not started");
    return { error: errors.generic };
  } catch (cause) {
    console.error("[join] PayPal call failed:", cause instanceof Error ? cause.message : cause);
    return { error: errors.paypalDown };
  }
}
