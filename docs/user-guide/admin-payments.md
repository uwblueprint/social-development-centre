# Payments

**Payments** shows the money SDC raises from memberships through PayPal. Use it to report to the board or finance, and to link payments that came in without a match to a person. Select **Payments** in the sidebar to open it.

![The Payments overview: money raised, active members and a chart of what was earned each month](img/admin-payments/overview.png "The Overview tab shows the last 12 months.")

Membership is yearly: each member pays once a year, PayPal renews it automatically, and cancelling ends it right away with no refund. Only online (PayPal) payments show here; cash and e-transfer payments can't be recorded yet.

:::dev
- **Screen:** `src/app/admin/payments/PaymentsPage.tsx` (cards and tables `parts.tsx`, chart `Chart.tsx`); loads in `load.ts`
- **Data:** `src/features/payments/queries.ts` (tables `payments`, `subscriptions`, `memberships`, `people`); totals in the browser (`src/app/admin/payments/data.ts`)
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
2. Search for a name, or use the **Type** and **Status** filters.
3. Select a payment to open the person who made it.

![The Transactions tab, listing each payment](img/admin-payments/find-a-payment.png "Transactions lists every payment, newest first.")

## Link a payment to a person
<!-- search: not linked, unmatched, match payment, unknown payer, different email, paypal email -->

A payment is marked **Not linked** when PayPal's email address isn't one in Potluck, usually because the person paid with a different email. The bell tells you when this happens.

1. On **Transactions**, select the payment marked **Not linked**.
2. Under **Who paid?**, pick the person.
3. Select **Match payment**.

It now counts toward their lifetime contribution.

![The Match payment window, asking who paid](img/admin-payments/link-a-payment-to-a-person.png "Match a payment to the person who made it.")

:::dev
- **Action:** `assignPayment` in `src/app/admin/payments/actions.ts` → RPC `assign_payment`
:::

## Download a spreadsheet
<!-- search: export, download, csv, excel, finance report, spreadsheet -->

Select **Download spreadsheet** at the top right for every payment in the period and filters you picked, with PayPal IDs. Money taken back shows as a negative amount.

## Troubleshooting

### Raised shows a dash
<!-- search: dash, raised missing, no total, fee missing -->

PayPal hasn't sent the fee for some payments yet, so Potluck can't work out the total after fees. Hover over the dash to see how many payments it's waiting on.

### I don't see earnings by tier, by signup link, or gifted memberships
<!-- search: missing chart, by tier, by signup link, gifted, where is the chart, charts missing -->

Potluck doesn't record yet which tier a payment was for, which signup link someone came from, or whether part of a payment was a gift. Those charts stay hidden until it does. **Raised**, **Active members** and **Earned** work for online payments.

### A payment I expected isn't here
<!-- search: payment missing, didn't show, paid but not showing, paypal delay -->

- **Paid online a few minutes ago:** PayPal can take a few minutes to tell Potluck. Reload later.
- **Paid by cash or e-transfer:** these aren't recorded in Potluck yet.
- **Check the period:** the payment may be outside the dates picked at the top right.
- **Check for Not linked:** it may be here but not linked to the person.

### "Couldn't match the payment" or "Another admin matched this payment"
<!-- search: couldn't match, already matched, conflict -->

Another admin matched it while you were choosing. The page refreshes; check who they picked.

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
