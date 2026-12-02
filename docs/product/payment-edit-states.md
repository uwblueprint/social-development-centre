# Editing a payment, state by state

One rule for People (a person's Activity and Payments tabs) and Payments (the transaction details sheet):

**An admin can change only what an admin recorded.** Cash, cheque and e-transfer payments were typed in by an admin, so an
admin can fix them. Everything that came through PayPal (a payment, a gift paid with it, a declined card, a
chargeback) is PayPal's record and can't be changed here, so SDC's numbers always match PayPal's statements.
SDC never refunds, so nothing here gives money back, and deleting a payment is never a refund.

The rule lives in one place, `src/features/payments/editRules.ts`, and both screens read it.

The backend is `record_manual_payment`, `update_payment` and `delete_payment`
(`supabase/migrations/20261202001700_manual_payments.sql`), called through `src/features/payments/manual.ts`. Manual
gifted memberships are not built yet: on real data Record payment doesn't offer "A gifted membership".

| State | What an admin can change | Why | Backend needed |
| --- | --- | --- | --- |
| Manual payment (cash, cheque or e-transfer) for their own membership | Amount, date, method (cash, cheque or e-transfer), tier, note. Delete | An admin typed it, so an admin can fix a typo | `update_payment`, `delete_payment`; `payments.method`, `tier_id`, `note`, `recorded_by` |
| Manual gifted membership (an admin picks "A gifted membership" when recording) | Amount, date, method, note. Delete. No tier: a gift goes into the pot, not a tier | Same as above | Same, plus `payments.gift` |
| PayPal payment | Nothing. The pencil is shown off, with "Paid through PayPal, so it can't be edited here" | PayPal holds the record; changing it here would make SDC's totals disagree with PayPal | None |
| Gift portion of a PayPal payment | Nothing. Activity shows it as its own line, "Gifted $25", right under the payment's "Paid $25" (PM, 1 Dec) | It's part of the same PayPal charge | `payments.kind = 'gift'` ([gifted memberships](../launch/backend-needed.md#gifted-memberships)) |
| Declined card | Nothing, and no pencil | It moved no money, so there's nothing to fix, and hiding it would hide a real problem | Declined rows in `payments` ([backend-needed.md](../launch/backend-needed.md#6-payments-adminpayments)) |
| PayPal retrying / payments stopped | Nothing, and no pencil. These are about the subscription, not a payment | Nothing was paid | `subscriptions.status`, `last_failed_at` read by `loadPerson` |
| Chargeback (their bank took a payment back) | Nothing, and no pencil. The payment it took back can't be edited either | The bank and PayPal decided it; SDC can't undo it | `listPayments` reads `kind = 'reversal'` (done) |
| Payment from before a tier change | Manual: as any manual payment. The Tier list still offers the tier it was for, even a deleted one. Changing it never moves their current tier unless it's their latest payment | A correction to an old payment isn't a tier change today | `update_payment` takes `p_tier_id`; deleted tiers stay in `tiers` |
| Not linked when it came in (matched later) | As its method allows: a PayPal payment stays read-only once matched | Matching says who paid, it doesn't change the payment | `payments.matched_by`, `matched_at` (not specified yet) |

**Each field, on a manual payment**

- Amount: any amount over 0. Picking a tier fills in that tier's yearly cost, which the admin can still change.
- Tier: changes which tier Payments counts it under. The tier of their newest manual payment (by date paid) becomes
  their tier, so an older payment entered late doesn't change it; with no manual payment left they go back to the tier
  they had before. While PayPal bills them their tier is PayPal's and the field is off.
- Date: today or earlier. A payment covers 12 months from the day it was paid: the membership's end date is the latest
  of 12 months after joining, 12 months after each manual payment, and PayPal's next billing date (owner, 2 Dec).
- Method: cash, cheque or e-transfer only. A payment can't be turned into a PayPal one, or the other way round.
- Note: free text, People only.
- Payments' details sheet edits the tier and the amount of a manual payment for their own membership, the two things
  Payments counts. Date, method, note, delete and a manual gift's amount are in the person's panel, one click away
  through the sheet's Person link.

**Deleting a manual payment recorded by mistake:** Delete payment in the edit dialog, then a confirmation ("Delete
the $25 payment?", their lifetime contribution goes down). No Undo on real data (owner, 2 Dec). It removes a mistake;
no money moves.
PayPal payments, declined cards and chargebacks can't be deleted.

**What Activity shows after an edit:** the row simply updates (a deleted payment's row goes away). There's no "edited"
line: Activity is what happened with the person, not admin bookkeeping. The toast says what changed and offers Undo,
and the backend keeps who changed what (`update_payment` writes an audit row) for anyone who needs to check later.
