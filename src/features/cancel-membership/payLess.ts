import "server-only";
import { getSubscription, isPayPalConfigured } from "@/features/payments/paypal";
import { NO_BACKEND } from "@/lib/demoData";
import { createSecretClient } from "@/lib/supabase/secret";

/** "Pay less instead" on the cancel page (docs/backend/unsubscribe.md). No PayPal id reaches the browser. */
export interface PayLessOffer {
  current: { name: string; price: string };
  lower: { id: string; name: string; price: string };
  renewsOn: string;
  daysLeft: number;
}

/** What PayPal's return link shows. "switched" only when they came back on that link and PayPal has the subscription on the plan they asked for. */
export type PlanReturn =
  | { status: "unknown" }
  | { status: "unconfirmed" }
  | { status: "switched"; tier: string; price: string; renewsOn: string };

interface StoredOffer {
  renews_at: string;
  current: { name: string; price_cad: number };
  lower: { tier_id: string; name: string; price_cad: number };
}

interface StoredReturn {
  paypal_subscription_id: string;
  paypal_plan_id: string;
  tier_name: string;
  amount_cents: number;
  renews_at: string;
  checkable: boolean;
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
    lower: { id: stored.lower.tier_id, name: stored.lower.name, price: money.format(stored.lower.price_cad) },
    renewsOn: longDate.format(renews),
    daysLeft: Math.max(Math.round((torontoDay(renews) - torontoDay(now)) / 86_400_000), 0),
  };
}

/** Reads only: opening the cancel page writes nothing and never calls PayPal. */
export async function loadPayLess(token: string | null, demo?: string): Promise<PayLessOffer | null> {
  if (!token) return null;
  const db = createSecretClient();
  if (!db) return NO_BACKEND && demo !== "lowest" ? DEMO_OFFER : null;
  const { data, error } = await db.rpc("pay_less_offer", { p_token: token });
  if (error) {
    console.error("pay_less_offer failed:", error.message);
    return null;
  }
  return data ? shownOffer(data as unknown as StoredOffer) : null;
}

/** Reads only, here and at PayPal. PayPal isn't asked once the request is a day old, expired, or its subscription isn't active. */
export async function loadPlanReturn(returnToken: string | null, demo?: string): Promise<PlanReturn> {
  if (!returnToken) return { status: "unknown" };
  const db = createSecretClient();
  if (!db) {
    if (!NO_BACKEND) return { status: "unconfirmed" };
    return demo === "switched"
      ? { status: "switched", tier: DEMO_OFFER.lower.name, price: DEMO_OFFER.lower.price, renewsOn: DEMO_OFFER.renewsOn }
      : { status: "unconfirmed" };
  }
  const { data, error } = await db.rpc("tier_change_return", { p_return_token: returnToken });
  if (error) {
    console.error("tier_change_return failed:", error.message);
    return { status: "unconfirmed" };
  }
  const stored = data as unknown as StoredReturn | null;
  if (!stored) return { status: "unknown" };
  if (!stored.checkable || !isPayPalConfigured()) return { status: "unconfirmed" };
  try {
    const subscription = await Promise.race([
      getSubscription(stored.paypal_subscription_id),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), PAYPAL_WAIT_MS)),
    ]);
    if (subscription?.status !== "ACTIVE" || subscription.plan_id !== stored.paypal_plan_id) return { status: "unconfirmed" };
  } catch (cause) {
    console.error("pay less: couldn't ask PayPal:", cause instanceof Error ? cause.message : cause);
    return { status: "unconfirmed" };
  }
  return {
    status: "switched",
    tier: stored.tier_name,
    price: money.format(stored.amount_cents / 100),
    renewsOn: longDate.format(new Date(stored.renews_at)),
  };
}

const DEMO_OFFER: PayLessOffer = {
  current: { name: "Sustainer", price: "$60" },
  lower: { id: "00000000-0000-4000-8000-000000000025", name: "Supporter", price: "$25" },
  renewsOn: "April 15, 2027",
  daysLeft: 20,
};
