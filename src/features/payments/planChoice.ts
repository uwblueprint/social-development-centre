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

/** The tier's name as its PayPal plans carry it. */
export const planName = (tier: Pick<PlanTier, "name">) => `${tier.name} membership`;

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
    name: planName(tier),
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

export interface RenameDeps {
  live: boolean;
  renamePlan: (planId: string, name: string) => Promise<boolean>;
}

const MAX_PLANS_RENAMED = 40;

/**
 * After a tier is renamed: gives its PayPal plans in this environment (every price, with and without a gift) the
 * tier's name as saved. Never throws. A plan PayPal won't rename is logged and keeps its old name; the tier's own
 * rename has already happened and is never undone.
 */
export async function renamePlans(db: Db, tierIds: string[], deps: RenameDeps): Promise<{ renamed: number; failed: number }> {
  const done = { renamed: 0, failed: 0 };
  if (tierIds.length === 0) return done;
  try {
    const tiers = await db.from("tiers").select("id, name").in("id", tierIds);
    if (tiers.error) throw new Error(tiers.error.message);
    const plans = await db
      .from("tier_plans")
      .select("tier_id, paypal_plan_id")
      .in("tier_id", tierIds)
      .eq("live", deps.live)
      .order("paypal_plan_id")
      .limit(MAX_PLANS_RENAMED);
    if (plans.error) throw new Error(plans.error.message);
    const names = new Map(tiers.data.map((tier) => [tier.id, planName(tier)]));
    for (const plan of plans.data) {
      const name = names.get(plan.tier_id);
      if (!name) continue;
      try {
        if (await deps.renamePlan(plan.paypal_plan_id, name)) done.renamed += 1;
      } catch (cause) {
        done.failed += 1;
        const paypal = cause as { status?: unknown; body?: unknown; message?: unknown };
        console.error(`[paypal] couldn't rename plan ${plan.paypal_plan_id}:`, paypal?.status ?? "", paypal?.body ?? paypal?.message ?? cause);
      }
    }
  } catch (cause) {
    console.error("[paypal] couldn't rename plans:", cause instanceof Error ? cause.message : cause);
  }
  return done;
}
