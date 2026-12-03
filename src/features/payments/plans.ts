import "server-only";
import { createSecretClient } from "@/lib/supabase/secret";
import { paypalEnvironment } from "./config";
import { createYearlyPlan } from "./paypal";
import { findOrMakePlan, type PlanTier } from "./planChoice";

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
