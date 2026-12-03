"use server";

import type { ActionState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { unsubscribeCopy as copy } from "./copy";
import { parseToken } from "./load";
import { emailReasons, type EmailReason } from "./reasons";

/*
 * The buttons on the unsubscribe page (/unsubscribe/<token>). No sign-in: the person token in the link
 * (people.unsubscribe_token) is the proof, and both functions are granted to anon. Bind the token on
 * the server (`unsubscribe.bind(null, token)`) so the page never handles it as a form field.
 *
 * Both are safe to repeat: unsubscribing someone already unsubscribed keeps their first date and reason,
 * and resubscribing twice clears nothing more. Each returns the person's first name, or null for a token
 * that isn't anyone's.
 */

/** `data.brokenLink`: the token isn't anyone's, so the page shows "This link doesn't work". */
export type SubscriptionState = ActionState<{ brokenLink?: true }>;

const brokenLink: SubscriptionState = { status: "error", data: { brokenLink: true } };

/** The answer to "Mind telling us why…" is saved after the unsubscribe and never fails it. One-click sends none. */
export async function unsubscribe(token: string, reason?: EmailReason | null): Promise<SubscriptionState> {
  const result = await change("unsubscribe_by_token", token, copy.unsubscribeFailed);
  const t = parseToken(token);
  if (result.status === "success" && t && reason && emailReasons.includes(reason)) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.rpc("give_unsubscribe_reason", { p_token: t, p_reason: reason });
      if (error) console.error("give_unsubscribe_reason failed:", error.message);
    } catch (e) {
      console.error("give_unsubscribe_reason failed:", e);
    }
  }
  return result;
}

/** "Unsubscribe from emails" on the cancel page: only offered after "I get too many emails", so that is the answer saved. */
export async function unsubscribeInstead(token: string): Promise<SubscriptionState> {
  return unsubscribe(token, "too-many");
}

export async function resubscribe(token: string): Promise<SubscriptionState> {
  return change("resubscribe_by_token", token, copy.resubscribeFailed);
}

async function change(
  fn: "unsubscribe_by_token" | "resubscribe_by_token",
  token: string,
  failed: string,
): Promise<SubscriptionState> {
  const t = parseToken(token);
  if (!t) return brokenLink;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(fn, { p_token: t });
  if (error) {
    console.error(`${fn} failed:`, error.message);
    return { status: "error", message: failed };
  }
  return data === null ? brokenLink : { status: "success" };
}
