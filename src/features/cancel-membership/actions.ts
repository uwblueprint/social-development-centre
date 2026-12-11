"use server";

import { paypalEnvironment } from "@/features/payments/config";
import { memberCopy } from "@/features/payments/copy";
import { getPlan, isPayPalConfigured, PayPalError, reviseSubscriptionPlan } from "@/features/payments/paypal";
import { chargesExactly } from "@/features/payments/planChoice";
import { planFor } from "@/features/payments/plans";
import { parseToken } from "@/features/unsubscribe/load";
import { requestOrigin } from "@/lib/requestOrigin";
import { createSecretClient } from "@/lib/supabase/secret";

interface Offer {
  live: boolean;
  lower: { tier_id: string; name: string; price_cad: number };
}

interface Started {
  limited?: boolean;
  paypal_subscription_id?: string;
  request_id?: string;
  return_token?: string;
}

/**
 * "Confirm plan change" on the cancel page: returns PayPal's page, where they approve the lower tier. Changes no tier
 * itself. PayPal is given the request's own token to send them back with, never the person's.
 */
export async function switchTierByToken(token: string, tierId: string): Promise<{ url: string } | { error: string }> {
  const errors = memberCopy.errors;
  const personToken = parseToken(token);
  const chosen = parseToken(tierId);
  const db = createSecretClient();
  if (!db || !isPayPalConfigured()) return { error: errors.notConfigured };
  if (!personToken || !chosen) return { error: errors.unknownPlan };

  const offered = await db.rpc("pay_less_offer", { p_token: personToken });
  if (offered.error) {
    console.error("[pay less] pay_less_offer failed:", offered.error.message);
    return { error: errors.generic };
  }
  const offer = offered.data as unknown as Offer | null;
  const tier = offer?.lower;
  if (!offer || !tier || tier.tier_id !== chosen) return { error: errors.unknownPlan };
  if (offer.live !== (paypalEnvironment() === "live")) {
    console.error("[pay less] the subscription's plan is from the other PayPal environment; refused");
    return { error: errors.generic };
  }

  try {
    const planId = await planFor(db, { id: tier.tier_id, name: tier.name, price_cad: tier.price_cad });
    if (!chargesExactly(await getPlan(planId), tier.price_cad * 100)) {
      console.error(`[pay less] plan ${planId} doesn't charge ${tier.price_cad} CAD a year; refused`);
      return { error: errors.generic };
    }
    const saved = await db.rpc("request_tier_change", { p_token: personToken, p_tier_id: chosen, p_paypal_plan_id: planId });
    if (saved.error) {
      console.error("[pay less] request_tier_change failed:", saved.error.message);
      return { error: errors.generic };
    }
    const started = saved.data as Started | null;
    if (!started) return { error: errors.unknownPlan };
    if (started.limited || !started.paypal_subscription_id || !started.request_id || !started.return_token) {
      return { error: errors.generic };
    }

    const returnUrl = `${await requestOrigin()}/cancel/plan/${started.return_token}`;
    const approveUrl = await reviseSubscriptionPlan({
      id: started.paypal_subscription_id,
      planId,
      requestId: `revise-${started.request_id}`,
      returnUrl,
      cancelUrl: `${returnUrl}?paypal=cancelled`,
    });
    return { url: approveUrl ?? returnUrl };
  } catch (cause) {
    console.error("[pay less] PayPal call failed:", cause instanceof PayPalError ? `${cause.status} ${cause.body}` : cause);
    return { error: errors.paypalDown };
  }
}
