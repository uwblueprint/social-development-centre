import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { PayPalPlan } from "./paypal";

type Db = SupabaseClient<Database>;

export interface PlanTier {
  id: string;
  name: string;
  price_cad: number;
}

export interface PlanDeps {
  live: boolean;
  createYearlyPlan: (input: { name: string; priceCad: number; requestId: string }) => Promise<string>;
}

/** What a year costs on the tier's plan: its price, or twice its price with a gifted membership. */
export const yearlyCharge = (tier: Pick<PlanTier, "price_cad">, gift: boolean) => (gift ? tier.price_cad * 2 : tier.price_cad);

/**
 * The tier's yearly plan at its current price (and gift choice), made in PayPal the first time someone picks it. One
 * plan per tier, price, environment and gift choice (tier_plans), so a changed price gets a new plan and people
 * already paying keep theirs. A gift plan charges exactly twice the price and has its own PayPal request id.
 */
export async function findOrMakePlan(db: Db, tier: PlanTier, gift: boolean, deps: PlanDeps): Promise<string> {
  const { live } = deps;
  const existing = await db
    .from("tier_plans")
    .select("paypal_plan_id")
    .match({ tier_id: tier.id, price_cad: tier.price_cad, live, includes_gift: gift })
    .maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return existing.data.paypal_plan_id;

  const paypal_plan_id = await deps.createYearlyPlan({
    name: `${tier.name} membership`,
    priceCad: yearlyCharge(tier, gift),
    requestId: gift ? `plan-${tier.id}-${tier.price_cad}-gift` : `plan-${tier.id}-${tier.price_cad}`,
  });
  const { error } = await db
    .from("tier_plans")
    .upsert(
      { tier_id: tier.id, price_cad: tier.price_cad, live, paypal_plan_id, includes_gift: gift },
      { onConflict: "tier_id,price_cad,live,includes_gift", ignoreDuplicates: true },
    );
  if (error) throw new Error(error.message);
  return paypal_plan_id;
}

/** PayPal's own record of a plan charges exactly `cents` CAD once a year, and nothing else. */
export function chargesExactly(plan: Pick<PayPalPlan, "status" | "billing_cycles">, cents: number): boolean {
  const cycles = plan.billing_cycles ?? [];
  const price = cycles[0]?.pricing_scheme?.fixed_price;
  return (
    plan.status === "ACTIVE" &&
    cycles.length === 1 &&
    cycles[0].tenure_type === "REGULAR" &&
    cycles[0].frequency.interval_unit === "YEAR" &&
    cycles[0].frequency.interval_count === 1 &&
    price?.currency_code === "CAD" &&
    Math.round(Number(price.value) * 100) === cents
  );
}
