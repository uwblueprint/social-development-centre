import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { PayPalTransaction } from "./paypal";
import { within } from "./planChoice";

/**
 * Fees PayPal never sent (payments.fee_cents is null). The daily run asks PayPal for a few of them
 * (docs/backend/payments.md, "Missing fees"). Kept apart from paypal.ts, which is server only, so the decisions can be
 * tested with stand-ins (tests/payments-fees.unit.spec.ts). Only a missing fee is ever written, never an amount or a date.
 */

type Db = SupabaseClient<Database>;

export type MissingFee = Database["public"]["Functions"]["payments_missing_fee"]["Returns"][number];

/** The most sales one run asks PayPal about. */
export const FEE_FILL_LIMIT = 10;
const LOOKUP_MS = 5_000;
/** The whole step's wall time. It doesn't start with less than this left before the run's deadline. */
export const FEE_FILL_BUDGET_MS = 20_000;
const DAY_MS = 86_400_000;

const cents = (money: { currency_code: string; value: string } | undefined, currency: string): number | null =>
  money && money.currency_code === currency && /^-?\d+(\.\d+)?$/.test(money.value) ? Math.round(Number(money.value) * 100) : null;

/**
 * PayPal's fee for this sale, in cents, or null unless PayPal's record is plainly this charge: the same transaction
 * id, completed, the same amount and currency, and a fee and a net amount that add up to it. Anything else is left
 * for a person to look at.
 */
export function feeFor(sale: MissingFee, transactions: PayPalTransaction[]): number | null {
  const found = transactions.filter((t) => t.id === sale.paypal_transaction_id);
  if (found.length !== 1 || found[0].status !== "COMPLETED") return null;
  const amount = found[0].amount_with_breakdown;
  const gross = cents(amount?.gross_amount, sale.currency);
  const fee = cents(amount?.fee_amount, sale.currency);
  const net = cents(amount?.net_amount, sale.currency);
  if (gross === null || fee === null || net === null) return null;
  const charged = Math.abs(fee);
  return gross === sale.amount_cents && gross - charged === net ? charged : null;
}

export interface FeeFillDeps {
  /** `timeoutMs`: how long the PayPal request may take. */
  listTransactions: (subscriptionId: string, from: Date, to: Date, timeoutMs: number) => Promise<PayPalTransaction[]>;
}

export interface FeeFill {
  /** Sales found without a fee, up to the limit. */
  missing: number;
  filled: number;
  error?: string;
}

/**
 * Asks PayPal for the fee of up to FEE_FILL_LIMIT sales that have none and stores each one PayPal confirms
 * (fill_payment_fee checks the amount again and never overwrites a fee). Never throws. Stops at the first PayPal or
 * database error, and after FEE_FILL_BUDGET_MS; it doesn't start with less than that left before `deadline` (a time
 * in ms). A sale PayPal failed on is marked as asked about, like one PayPal gave nothing for, so it goes to the back
 * of the queue and can't hold up the others day after day. What's left is tried on a later day.
 */
export async function fillMissingFees(db: Db, deps: FeeFillDeps, deadline: number): Promise<FeeFill> {
  const done: FeeFill = { missing: 0, filled: 0 };
  const unanswered: string[] = [];
  const stopAt = Date.now() + FEE_FILL_BUDGET_MS;
  if (stopAt > deadline) return done;
  try {
    const queue = await db.rpc("payments_missing_fee", { p_limit: FEE_FILL_LIMIT });
    if (queue.error) throw new Error(queue.error.message);
    const sales = (queue.data ?? []).slice(0, FEE_FILL_LIMIT);
    done.missing = sales.length;

    for (const sale of sales) {
      if (Date.now() + LOOKUP_MS > stopAt) break;
      const paidAt = new Date(sale.paid_at).getTime();
      let transactions: PayPalTransaction[];
      try {
        transactions = await within(
          LOOKUP_MS + 1_000,
          deps.listTransactions(sale.paypal_subscription_id, new Date(paidAt - DAY_MS), new Date(paidAt + DAY_MS), LOOKUP_MS),
        );
      } catch (cause) {
        unanswered.push(sale.paypal_transaction_id);
        // A subscription this PayPal account doesn't have (a sandbox one, say) mustn't hold up the rest.
        if ((cause as { status?: unknown })?.status !== 404) throw cause;
        continue;
      }
      const fee = feeFor(sale, transactions);
      if (fee === null) {
        unanswered.push(sale.paypal_transaction_id);
        continue;
      }
      const filled = await db.rpc("fill_payment_fee", {
        p_paypal_transaction_id: sale.paypal_transaction_id,
        p_gross_cents: sale.amount_cents,
        p_fee_cents: fee,
        p_currency: sale.currency,
      });
      if (filled.error) throw new Error(filled.error.message);
      if (filled.data && filled.data > 0) done.filled += 1;
      else unanswered.push(sale.paypal_transaction_id);
    }
  } catch (cause) {
    done.error = cause instanceof Error ? cause.message : String(cause);
    console.error("[paypal] filling missing fees stopped:", done.error);
  }
  if (unanswered.length > 0) {
    try {
      const marked = await db.rpc("mark_payment_fees_checked", { p_paypal_transaction_ids: unanswered });
      if (marked.error) console.error("[paypal] couldn't mark fees as checked:", marked.error.message);
    } catch (cause) {
      console.error("[paypal] couldn't mark fees as checked:", cause instanceof Error ? cause.message : cause);
    }
  }
  return done;
}
