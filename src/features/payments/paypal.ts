import "server-only";
import { missingPayPalSettings, paypalApiBase, PAYPAL_BRAND_NAME } from "./config";

/**
 * The few PayPal REST calls membership payments need (Subscriptions v1, Webhooks v1). Server only:
 * it uses SDC's PayPal secret. No PayPal script ever runs in the browser.
 *
 * Field names follow PayPal's docs as of Nov 2026; PayPal's developer dashboard shows real payloads.
 */

export class PayPalError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: string,
  ) {
    super(message);
  }
}

let reported = "";

/** False, and logged once per server start, while any PayPal setting is missing: the webhook id and PAYPAL_ENV too. */
export function isPayPalConfigured(): boolean {
  const missing = missingPayPalSettings().join(", ");
  if (missing && missing !== reported) {
    reported = missing;
    console.error(`[paypal] PayPal is off until these are set: ${missing}. PAYPAL_ENV must be "sandbox" or "live".`);
  }
  return !missing;
}

let cachedToken: { value: string; expiresAt: number } | null = null;

/** An access token from the app's Client ID and Secret, reused until a minute before it expires. */
async function accessToken(timeoutMs?: number): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.value;
  const id = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!id || !secret) throw new Error("PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET must be set");

  const response = await fetch(`${paypalApiBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
    ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
  });
  if (!response.ok) throw new PayPalError("PayPal sign-in failed", response.status, await response.text());
  const body = (await response.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: body.access_token, expiresAt: Date.now() + (body.expires_in - 60) * 1000 };
  return body.access_token;
}

async function call<T>(
  method: "GET" | "POST" | "PATCH",
  path: string,
  body?: unknown,
  requestId?: string,
  revalidateSeconds?: number,
  timeoutMs?: number,
): Promise<T> {
  const response = await fetch(`${paypalApiBase()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await accessToken(timeoutMs)}`,
      "Content-Type": "application/json",
      // Makes a retried POST safe: PayPal returns the first result instead of acting twice.
      ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    ...(revalidateSeconds ? { next: { revalidate: revalidateSeconds } } : { cache: "no-store" as const }),
    ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
  });
  const text = await response.text();
  if (!response.ok) throw new PayPalError(`PayPal ${method} ${path} failed`, response.status, text);
  return (text ? JSON.parse(text) : undefined) as T;
}

// ---------- plans ----------

export interface PayPalPlan {
  id: string;
  name: string;
  status: "CREATED" | "ACTIVE" | "INACTIVE";
  billing_cycles: {
    tenure_type: "TRIAL" | "REGULAR";
    frequency: { interval_unit: "DAY" | "WEEK" | "MONTH" | "YEAR"; interval_count: number };
    pricing_scheme?: { fixed_price?: { value: string; currency_code: string } };
  }[];
}

/** A Plan's name and price, as set in PayPal. Cached for an hour: Plans rarely change. */
export function getPlan(id: string): Promise<PayPalPlan> {
  return call("GET", `/v1/billing/plans/${encodeURIComponent(id)}`, undefined, undefined, 3600);
}

/**
 * Gives a Plan this name, the one PayPal shows when someone approves or is charged. Reads it fresh first, so a Plan
 * that already has the name is left alone (false). Only `name` is changed: never the price or the billing cycle.
 */
export async function renamePlan(id: string, name: string, timeoutMs?: number): Promise<boolean> {
  const path = `/v1/billing/plans/${encodeURIComponent(id)}`;
  const plan = await call<PayPalPlan>("GET", path, undefined, undefined, undefined, timeoutMs);
  if (plan.name === name) return false;
  await call("PATCH", path, [{ op: "replace", path: "/name", value: name }], undefined, undefined, timeoutMs);
  return true;
}

const PRODUCT_ID = "SDC-MEMBERSHIP";

/**
 * Makes a yearly Plan at this price and returns its id. Plans hang off a product, made the first time.
 * `requestId` makes a retry or a second request at the same moment return the same Plan.
 */
export async function createYearlyPlan(input: { name: string; priceCad: number; requestId: string }): Promise<string> {
  try {
    await call("GET", `/v1/catalogs/products/${PRODUCT_ID}`);
  } catch (cause) {
    if (!(cause instanceof PayPalError && cause.status === 404)) throw cause;
    await call("POST", "/v1/catalogs/products", { id: PRODUCT_ID, name: "SDC membership", type: "SERVICE" }, PRODUCT_ID);
  }
  const plan = await call<{ id: string }>(
    "POST",
    "/v1/billing/plans",
    {
      product_id: PRODUCT_ID,
      name: input.name,
      status: "ACTIVE",
      billing_cycles: [
        {
          frequency: { interval_unit: "YEAR", interval_count: 1 },
          tenure_type: "REGULAR",
          sequence: 1,
          total_cycles: 0,
          pricing_scheme: { fixed_price: { value: String(input.priceCad), currency_code: "CAD" } },
        },
      ],
      payment_preferences: { auto_bill_outstanding: true, payment_failure_threshold: 1 },
    },
    input.requestId,
  );
  return plan.id;
}

// ---------- subscriptions ----------

export type PayPalSubscriptionStatus =
  | "APPROVAL_PENDING"
  | "APPROVED"
  | "ACTIVE"
  | "SUSPENDED"
  | "CANCELLED"
  | "EXPIRED";

export interface PayPalSubscription {
  id: string;
  status: PayPalSubscriptionStatus;
  plan_id: string;
  custom_id?: string;
  billing_info?: {
    next_billing_time?: string;
    failed_payments_count?: number;
  };
  links?: { href: string; rel: string; method?: string }[];
}

/**
 * Starts a subscription and returns PayPal's page where they approve it. `custom_id` is the member's
 * person id, set here on the server, so a payment can never be claimed by someone else. Someone joining
 * has no person id yet: our own pending row says who they are.
 */
export async function createSubscription(input: {
  planId: string;
  personId?: string;
  email: string;
  returnUrl: string;
  cancelUrl: string;
}): Promise<{ id: string; approveUrl: string }> {
  const subscription = await call<PayPalSubscription>(
    "POST",
    "/v1/billing/subscriptions",
    {
      plan_id: input.planId,
      custom_id: input.personId,
      subscriber: { email_address: input.email },
      application_context: {
        brand_name: PAYPAL_BRAND_NAME,
        locale: "en-CA",
        shipping_preference: "NO_SHIPPING",
        user_action: "SUBSCRIBE_NOW",
        return_url: input.returnUrl,
        cancel_url: input.cancelUrl,
      },
    },
    crypto.randomUUID(),
  );
  const approveUrl = subscription.links?.find((link) => link.rel === "approve")?.href;
  if (!approveUrl) throw new Error("PayPal didn't return an approval link");
  return { id: subscription.id, approveUrl };
}

export function getSubscription(id: string): Promise<PayPalSubscription> {
  return call("GET", `/v1/billing/subscriptions/${encodeURIComponent(id)}`);
}

/**
 * Asks PayPal to move a subscription to another plan from its next billing date. Returns the page where the payer
 * approves it. The same `requestId` again is the same request to PayPal, not a second one.
 */
export async function reviseSubscriptionPlan(input: {
  id: string;
  planId: string;
  requestId: string;
  returnUrl: string;
  cancelUrl: string;
}): Promise<string | null> {
  const revised = await call<Pick<PayPalSubscription, "links">>(
    "POST",
    `/v1/billing/subscriptions/${encodeURIComponent(input.id)}/revise`,
    {
      plan_id: input.planId,
      application_context: {
        brand_name: PAYPAL_BRAND_NAME,
        locale: "en-CA",
        shipping_preference: "NO_SHIPPING",
        return_url: input.returnUrl,
        cancel_url: input.cancelUrl,
      },
    },
    input.requestId,
  );
  return revised?.links?.find((link) => link.rel === "approve")?.href ?? null;
}

/** `reason` is kept on the subscription in PayPal, up to 128 characters. */
export async function cancelSubscription(id: string, reason: string): Promise<void> {
  await call("POST", `/v1/billing/subscriptions/${encodeURIComponent(id)}/cancel`, { reason: reason.slice(0, 128) });
}

/** Cancels it, or finds it already can't charge: 422 is cancelled (or can't be), 404 is one PayPal never kept. */
export async function stopSubscription(id: string, reason: string): Promise<void> {
  try {
    await cancelSubscription(id, reason);
  } catch (cause) {
    if (!(cause instanceof PayPalError && (cause.status === 422 || cause.status === 404))) throw cause;
  }
}

export async function suspendSubscription(id: string, reason: string): Promise<void> {
  await call("POST", `/v1/billing/subscriptions/${encodeURIComponent(id)}/suspend`, { reason: reason.slice(0, 128) });
}

export async function activateSubscription(id: string, reason: string): Promise<void> {
  await call("POST", `/v1/billing/subscriptions/${encodeURIComponent(id)}/activate`, { reason: reason.slice(0, 128) });
}

// ---------- transactions ----------

interface PayPalMoney {
  currency_code: string;
  value: string;
}

/** One charge on a subscription, as "List transactions for subscription" returns it. */
export interface PayPalTransaction {
  id: string;
  status?: "COMPLETED" | "DECLINED" | "PARTIALLY_REFUNDED" | "PENDING" | "REFUNDED" | "FAILED";
  amount_with_breakdown: { gross_amount: PayPalMoney; fee_amount?: PayPalMoney; net_amount?: PayPalMoney };
  time: string;
}

/** A subscription's charges between two times (both required by PayPal). Only the first page: keep the range short. */
export async function listSubscriptionTransactions(id: string, from: Date, to: Date, timeoutMs?: number): Promise<PayPalTransaction[]> {
  const range = new URLSearchParams({ start_time: from.toISOString(), end_time: to.toISOString() });
  const list = await call<{ transactions?: PayPalTransaction[] }>(
    "GET",
    `/v1/billing/subscriptions/${encodeURIComponent(id)}/transactions?${range}`,
    undefined,
    undefined,
    undefined,
    timeoutMs,
  );
  return list?.transactions ?? [];
}

// ---------- webhooks ----------

/**
 * Asks PayPal whether it really sent this webhook. Anyone can POST to our URL, so nothing is
 * trusted until this says SUCCESS.
 */
export async function verifyWebhook(headers: Headers, event: unknown): Promise<boolean> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) throw new Error("PAYPAL_WEBHOOK_ID must be set");
  const result = await call<{ verification_status: string }>("POST", "/v1/notifications/verify-webhook-signature", {
    auth_algo: headers.get("paypal-auth-algo"),
    cert_url: headers.get("paypal-cert-url"),
    transmission_id: headers.get("paypal-transmission-id"),
    transmission_sig: headers.get("paypal-transmission-sig"),
    transmission_time: headers.get("paypal-transmission-time"),
    webhook_id: webhookId,
    webhook_event: event,
  });
  return result.verification_status === "SUCCESS";
}
