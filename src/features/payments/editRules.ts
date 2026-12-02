/*
 * Which payments an admin can edit, for People and Payments alike (docs/product/payment-edit-states.md): only the
 * ones an admin recorded (cash, cheque or e-transfer). Anything that came through PayPal is PayPal's record. Declined cards
 * and chargebacks are never editable and show no edit control at all.
 */

/** How it was paid: "online" is PayPal. A missing method is a PayPal payment too (every real row today). */
export type EditMethod = "online" | "cash" | "cheque" | "etransfer" | undefined;

/** What a payment row is, in both screens' words. */
export type EditKind = "payment" | "gift" | "declined" | "chargeback";

/** Why the Tier field is off for someone PayPal bills: their tier is PayPal's. */
export const PAYPAL_TIER_REASON = "Pays through PayPal, so their tier can't be changed here. To change it, they cancel and join again at the new tier.";

/** Why a PayPal payment's edit control is off. */
export const PAYPAL_LOCK = "Paid through PayPal, so it can't be edited here.";

/** Recorded by an admin, so an admin can fix it. */
export const isRecordedByAdmin = (method: EditMethod) => method === "cash" || method === "cheque" || method === "etransfer";

/**
 * "edit": an admin can change it. "locked": the control shows, turned off with PAYPAL_LOCK. "none": nothing to edit,
 * so no control (a declined card moved no money; a chargeback was the bank's decision).
 */
export function editRule(kind: EditKind, method: EditMethod): "edit" | "locked" | "none" {
  if (kind === "declined" || kind === "chargeback") return "none";
  return isRecordedByAdmin(method) ? "edit" : "locked";
}
