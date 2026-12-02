import "server-only";
import { createSecretClient } from "@/lib/supabase/secret";
import { paypalEnvironment } from "./config";
import { createYearlyPlan } from "./paypal";

type Db = NonNullable<ReturnType<typeof createSecretClient>>;

/**
 * The tier's yearly PayPal plan at its current price, made in PayPal the first time someone picks it. One plan
 * per tier and price (tier_plans), so a changed price gets a new plan and people already paying keep theirs.
 * Used by the join page and the payment update link's "pay again".
 */
export async function planFor(db: Db, tier: { id: string; name: string; price_cad: number }): Promise<string> {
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
