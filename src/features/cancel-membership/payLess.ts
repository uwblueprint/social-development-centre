import "server-only";
import { getSubscription, isPayPalConfigured } from "@/features/payments/paypal";
import { NO_BACKEND } from "@/lib/demoData";
import { createSecretClient } from "@/lib/supabase/secret";

/** "Pay less instead" on the cancel page (docs/backend/unsubscribe.md). No PayPal id reaches the browser. */
export interface PayLessOffer {
  current: { name: string; price: string };
  lower: { id: string; name: string; price: string } | null;
  switched: { name: string; price: string } | null;
  renewsOn: string;
  daysLeft: number;
}

type Db = NonNullable<ReturnType<typeof createSecretClient>>;

interface StoredOffer {
  paypal_subscription_id: string;
  renews_at: string;
  current: { name: string; price_cad: number };
  lower: { tier_id: string; name: string; price_cad: number } | null;
  switched: { name: string; amount_cents: number } | null;
  pending_plan_id: string | null;
}

const PAYPAL_WAIT_MS = 5000;

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const longDate = new Intl.DateTimeFormat("en-CA", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Toronto" });
const dayParts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "numeric", day: "numeric", timeZone: "America/Toronto" });

function torontoDay(date: Date): number {
  const part = (type: string) => Number(dayParts.formatToParts(date).find((p) => p.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day"));
}

export function shownOffer(stored: StoredOffer, now = new Date()): PayLessOffer {
  const renews = new Date(stored.renews_at);
  return {
    current: { name: stored.current.name, price: money.format(stored.current.price_cad) },
    lower: stored.lower && { id: stored.lower.tier_id, name: stored.lower.name, price: money.format(stored.lower.price_cad) },
    switched: stored.switched && { name: stored.switched.name, price: money.format(stored.switched.amount_cents / 100) },
    renewsOn: longDate.format(renews),
    daysLeft: Math.max(Math.round((torontoDay(renews) - torontoDay(now)) / 86_400_000), 0),
  };
}

async function read(db: Db, token: string): Promise<StoredOffer | null> {
  const { data, error } = await db.rpc("pay_less_offer", { p_token: token });
  if (error) {
    console.error("pay_less_offer failed:", error.message);
    return null;
  }
  return (data as StoredOffer | null) ?? null;
}

/** They went to PayPal to approve a lower tier: PayPal's own record of the subscription's plan is the proof they did. */
async function confirmedByPayPal(db: Db, stored: StoredOffer): Promise<boolean> {
  if (!stored.pending_plan_id || !isPayPalConfigured()) return false;
  try {
    const subscription = await Promise.race([
      getSubscription(stored.paypal_subscription_id),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), PAYPAL_WAIT_MS)),
    ]);
    if (subscription?.plan_id !== stored.pending_plan_id) return false;
    const { data, error } = await db.rpc("confirm_tier_change", {
      p_paypal_subscription_id: stored.paypal_subscription_id,
      p_paypal_plan_id: stored.pending_plan_id,
    });
    if (error) console.error("confirm_tier_change failed:", error.message);
    return data === true;
  } catch (cause) {
    console.error("pay less: couldn't ask PayPal:", cause instanceof Error ? cause.message : cause);
    return false;
  }
}

export async function loadPayLess(token: string | null, demo?: string): Promise<PayLessOffer | null> {
  if (!token) return null;
  const db = createSecretClient();
  if (!db) return NO_BACKEND ? demoOffer(demo) : null;

  let stored = await read(db, token);
  if (stored && (await confirmedByPayPal(db, stored))) stored = await read(db, token);
  return stored && shownOffer(stored);
}

/** No backend (tests): `?demo=lowest` has no offer, `?demo=switched` has switched. */
function demoOffer(demo?: string): PayLessOffer | null {
  if (demo === "lowest") return null;
  const lower = { id: "00000000-0000-4000-8000-000000000025", name: "Supporter", price: "$25" };
  return {
    current: { name: "Sustainer", price: "$60" },
    lower: demo === "switched" ? null : lower,
    switched: demo === "switched" ? { name: lower.name, price: lower.price } : null,
    renewsOn: "April 15, 2027",
    daysLeft: 20,
  };
}
