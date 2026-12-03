import "server-only";
import { createSecretClient } from "@/lib/supabase/secret";
import { paypalEnvironment } from "./config";
import { createYearlyPlan, isPayPalConfigured, renamePlan } from "./paypal";
import { findOrMakePlan, renamePlans, type PlanTier } from "./planChoice";

type Db = NonNullable<ReturnType<typeof createSecretClient>>;

/**
 * The tier's yearly PayPal plan at its current price, made in PayPal the first time someone picks it (planChoice.ts).
 * Used by the join page (with or without a gifted membership) and the payment update link's "pay again".
 */
export async function planFor(db: Db, tier: PlanTier, gift = false): Promise<string> {
  const environment = paypalEnvironment();
  if (!environment) throw new Error('PAYPAL_ENV must be "sandbox" or "live"');
  return findOrMakePlan(db, tier, gift, { live: environment === "live", createYearlyPlan });
}

/** Tiers were renamed: their PayPal plans get the new name (planChoice.ts). Never throws, and does nothing while PayPal is off. */
export async function renameTierPlans(tierIds: string[]): Promise<void> {
  try {
    const db = createSecretClient();
    const environment = paypalEnvironment();
    if (!db || !environment || tierIds.length === 0 || !isPayPalConfigured()) return;
    await renamePlans(db, tierIds, { live: environment === "live", renamePlan });
  } catch (cause) {
    console.error("[paypal] couldn't rename plans:", cause instanceof Error ? cause.message : cause);
  }
}
