"use server";

import { memberCopy } from "@/features/payments/copy";
import { paypalEnvironment } from "@/features/payments/config";
import { createSubscription, createYearlyPlan, isPayPalConfigured, stopSubscription } from "@/features/payments/paypal";
import { parseUuid } from "@/features/referrals/types";
import { EMAIL_PATTERN } from "@/features/intake/submit";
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
 */
export async function startJoin(
  arrival: Arrival,
  input: { firstName: string; lastName: string; email: string; planId: string },
): Promise<{ url: string } | { error: string }> {
  const errors = memberCopy.errors;
  const firstName = String(input?.firstName ?? "").trim();
  const lastName = String(input?.lastName ?? "").trim();
  const email = String(input?.email ?? "").trim().toLowerCase();
  const tierId = parseUuid(input?.planId);
  const valid = firstName && lastName && firstName.length <= 100 && lastName.length <= 100;
  if (!valid || email.length > 254 || !EMAIL_PATTERN.test(email)) return { error: errors.generic };
  const db = createSecretClient();
  if (!db || !isPayPalConfigured()) return { error: errors.notConfigured };

  if (!tierId) return { error: errors.unknownPlan };
  const found = await db.from("tiers").select("id, name, price_cad").eq("id", tierId).is("archived_at", null).maybeSingle();
  if (found.error) return { error: errors.generic };
  const tier = found.data;
  if (!tier) return { error: errors.unknownPlan };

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
    const planId = await planFor(db, tier);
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

type Db = NonNullable<ReturnType<typeof createSecretClient>>;

/** The tier's PayPal plan at its current price, made in PayPal the first time someone picks it. */
async function planFor(db: Db, tier: { id: string; name: string; price_cad: number }): Promise<string> {
  const live = paypalEnvironment() === "live";
  const saved = () =>
    db.from("tier_plans").select("paypal_plan_id").match({ tier_id: tier.id, price_cad: tier.price_cad, live }).maybeSingle();

  const existing = await saved();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return existing.data.paypal_plan_id;

  const paypal_plan_id = await createYearlyPlan({
    name: `${tier.name} membership`,
    priceCad: tier.price_cad,
    requestId: `plan-${tier.id}-${tier.price_cad}`,
  });
  const { error } = await db
    .from("tier_plans")
    .upsert({ tier_id: tier.id, price_cad: tier.price_cad, live, paypal_plan_id }, { onConflict: "tier_id,price_cad,live", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  return paypal_plan_id;
}
