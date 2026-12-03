# Payments

**Payments** shows the money SDC raises from memberships: payments made online through PayPal, and the cash, cheque and e-transfer payments you record. Use it to report to the board or finance, and to link payments that came in without a match to a person. Select **Payments** in the sidebar to open it.

![The Payments overview: money raised, active members and a chart of what was earned each month](img/admin-payments/overview.png "The Overview tab shows the last 12 months.")

Membership is yearly: each member pays once a year, PayPal renews it automatically, and cancelling ends it right away with no refund. Online (PayPal) payments show here by themselves. Cash, cheque and e-transfer payments show once you [record them](#record-a-cash-cheque-or-e-transfer-payment).

:::dev
- **Screen:** `src/app/admin/payments/PaymentsPage.tsx` (cards and tables `parts.tsx`, chart `Chart.tsx`); loads in `load.ts`
- **Data:** `src/app/admin/payments/load.ts` (tables `payments`, `subscriptions`, `memberships`, `people`, `tiers`); totals in the browser (`src/app/admin/payments/data.ts`)
- **How payments arrive:** PayPal webhook `src/app/api/webhooks/paypal/route.ts` → `handleEvent` in `src/features/payments/webhook.ts`; each event logged once in `paypal_events`
- **URL state:** `?tab=transactions`, period, filters and page (`src/app/admin/payments/url.ts`)
- **More:** `docs/backend/payments.md`, `docs/launch/backend-needed.md`
:::

## See how much SDC raised
<!-- search: raised, revenue, total, report, board report, finance, how much money, active members, chart -->

The **Overview** tab shows, for the period you pick:

| Part | What it means |
|---|---|
| **Raised** | This is the money in, after PayPal's fees and minus any money taken back. |
| **Active members** | This counts the people with a membership right now. |
| **Gifted memberships** | This is the part of the money raised that people paid for gifted memberships. |
| **Earned** | Each bar is one month. Renewal months are bigger, because everyone pays once a year. |
| Green or red number | This is the change from the period before. |

To change the period, select the dates at the top right and pick a month, a year or your own dates. It starts on the last 12 months, so quiet months don't look empty.

![The period picker at the top of Payments](img/admin-payments/see-how-much-sdc-raised.png "Pick the period at the top right.")

:::dev
- **Raised** = sum of `amount_cents − fee_cents` across `kind` `payment`, `refund`, `reversal` (refunds and chargebacks are negative), CAD only
:::

## Find a payment
<!-- search: find payment, transactions, search payment, paypal id, who paid -->

1. Select the **Transactions** tab.
2. Search for a name or email, or use the **Tier**, **Type**, **Status** and **Paid by** filters. **Paid by** has **Online**, **E-transfer**, **Cash** and **Cheque**.
3. Select a payment to see its details and the person who made it.

![The Transactions tab, listing each payment](img/admin-payments/find-a-payment.png "Transactions lists every payment, newest first.")

## Record a cash, cheque or e-transfer payment
<!-- search: record payment, cash, cheque, check, e-transfer, etransfer, paid in person, offline payment, manual payment -->

Use this when a member pays SDC directly instead of through PayPal. You record it in the person's panel in **People**.

1. In **People**, select the person's name to open their panel.
2. Select the **Payments** tab, then **Record payment**.
3. Fill in the **Amount** and the **Date** they paid (today or earlier).
4. Pick the **Tier** it pays for, and under **Method** pick **E-transfer**, **Cash** or **Cheque**. Add a **Note** if you like.
5. Select **Record payment**.

The payment shows in their **Activity** and **Payments** tabs as **Paid** with the amount, adds to their lifetime contribution, and shows here on **Payments**. It covers 12 months from the date they paid. The tier on their newest recorded payment becomes their tier, unless they pay through PayPal.

**If something goes wrong**

- **There's no Record payment button:** their membership is cancelled. You can only record a payment for a current member.
- **Tier is greyed out:** "Pays through PayPal, so their tier can't be changed here. To change it, they cancel and join again at the new tier."
- **"Enter an amount, for example 25":** the amount must be more than 0.
- **"Choose today or an earlier date":** a payment can't be dated in the future.

:::dev
- **Screen:** `PaymentDialog` in `src/app/admin/people/dialogs.tsx`, opened from `src/app/admin/people/MemberSheet.tsx`
- **Action:** `recordManualPayment` in `src/features/payments/manual.ts` → RPC `record_manual_payment` (`supabase/migrations/20261202001730_manual_payment_base.sql`)
- **Rules:** members only; the membership's end date is at least 12 months after each manual payment (`recompute_membership_end`); someone PayPal bills keeps PayPal's tier
- **Hidden in production:** "A gifted membership" under This pays for, and the Tier and First payment fields on Add person
- **More:** `docs/product/payment-edit-states.md`
:::

## Change or delete a payment you recorded
<!-- search: edit payment, fix payment, wrong amount, delete payment, remove payment, typo, recorded by mistake -->

You can change or delete cash, cheque and e-transfer payments. PayPal payments can't be changed: their pencil is greyed out and says "Paid through PayPal, so it can't be edited here."

> **Heads up:** Deleting a payment can't be undone. It removes a mistake from Potluck. It isn't a refund, and no money moves.

1. Open the person's panel in **People** and find the payment under **Activity** or **Payments**.
2. Select **Edit payment** (the pencil) beside it.
3. Change the **Amount**, **Date**, **Tier**, **Method** or **Note**, then select **Save changes**.

To delete it instead, select **Delete payment** in the same window, then **Delete payment** again to confirm. Their lifetime contribution goes down by that amount.

You can also change a recorded payment's **Tier** and **Amount** from here: on **Transactions**, select the payment, change them and select **Save changes**.

:::dev
- **Actions:** `updateManualPayment`, `updateManualPaymentTierAndAmount` and `deleteManualPayment` in `src/features/payments/manual.ts` → RPCs `update_payment`, `delete_payment`
- **Which payments can be edited:** `editRule` in `src/features/payments/editRules.ts`
:::

## Link a payment to a person
<!-- search: not linked, unmatched, match payment, unknown payer, different email, paypal email -->

A payment is marked **Not linked** when PayPal's email address isn't one in Potluck, usually because the person paid with a different email. The bell tells you when this happens.

1. On **Transactions**, select the payment marked **Not linked**.
2. Under **Who paid?**, pick the person.
3. Select **Match payment**.

It now counts toward their lifetime contribution.

![The Match payment window, asking who paid](img/admin-payments/link-a-payment-to-a-person.png "Match a payment to the person who made it.")

:::dev
- **Action:** `matchPayment` in `src/app/admin/payments/actions.ts` → RPC `assign_payment`
:::

## Download a spreadsheet
<!-- search: export, download, csv, excel, finance report, spreadsheet -->

Select **Download spreadsheet** at the top right for every payment in the period and filters you picked, with PayPal IDs. Money taken back shows as a negative amount.

## Troubleshooting

### Raised shows a dash
<!-- search: dash, raised missing, no total, fee missing -->

PayPal hasn't sent the fee for some payments yet, so Potluck can't work out the total after fees. Hover over the dash to see how many payments it's waiting on.

### A payment I expected isn't here
<!-- search: payment missing, didn't show, paid but not showing, paypal delay -->

- **Paid online a few minutes ago:** PayPal can take a few minutes to tell Potluck. Reload later.
- **Paid by cash, cheque or e-transfer:** it shows once an admin [records it](#record-a-cash-cheque-or-e-transfer-payment).
- **Check the period:** the payment may be outside the dates picked at the top right.
- **Check for Not linked:** it may be here but not linked to the person.

### "Couldn't match the payment"
<!-- search: couldn't match, already matched, conflict -->

Another admin matched it while you were choosing. The page refreshes; check who they picked.

### "{name} isn't a member any more"
<!-- search: not a member, cancelled, can't match -->

You can only match a payment to a current member. Choose who else paid.

### Someone wants a refund
<!-- search: refund, money back, chargeback, dispute -->

Membership fees aren't refundable. If someone's bank takes a payment back (a chargeback), it shows here as money back, the bell tells you, and their Activity shows **Chargeback**.

### A deleted person's payments are still here
<!-- search: deleted person payments, deleted person -->

That's expected. Payments stay and show as coming from a deleted person, because the money really came in.

## Related guides

:::related
- [Join page](./admin-join-page.md) — Set the tiers and prices people pay.
- [Help a cash member start paying online](./admin-common-jobs.md#help-a-cash-member-start-paying-online) — This explains how to move someone from cash to PayPal.
- [Choose your email alerts](./admin-settings.md#choose-your-email-alerts) — Get emailed about declined cards and unmatched payments.
:::
