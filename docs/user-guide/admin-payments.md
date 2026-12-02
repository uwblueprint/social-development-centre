# Payments

**Payments** shows the money SDC raises from memberships through PayPal. Use it to report to the board or finance, and to link payments that came in without a match to a person. Select **Payments** in the sidebar to open it.

![The Payments overview: money raised, active members and a chart of what was earned each month](img/admin-payments/overview.png)

:::dev
- **Screen:** `src/app/admin/payments/PaymentsPage.tsx` (cards and tables in `parts.tsx`, chart `Chart.tsx`, filters `filters.tsx`); loads in `src/app/admin/payments/load.ts`
- **Data:** `src/features/payments/queries.ts` (tables `payments`, `subscriptions`, `memberships`, `people`); totals computed in the browser (`src/app/admin/payments/data.ts`)
- **How payments arrive:** PayPal webhook `src/app/api/webhooks/paypal/route.ts` → `handleEvent` in `src/features/payments/webhook.ts`; every event logged once in `paypal_events`
- **URL state:** `?tab=transactions`, period, filters and page (`src/app/admin/payments/url.ts`)
- **More:** `docs/backend/payments.md`, `docs/backend/payments-insights.md`, `docs/launch/backend-needed.md`
:::

## See how much SDC raised

The **Overview** tab shows, for the period you pick:

- **Raised**: money in, after PayPal's fees and minus any money taken back.
- **Active members**: people with a membership right now.
- **Earned**: a bar for each month.

The small green or red number beside a total shows the change from the period before.

To change the period, select the dates at the top right and pick a month, a year or your own dates.

![The period picker at the top of Payments](img/admin-payments/see-how-much-sdc-raised.png)

If **Raised** shows a dash, PayPal hasn't sent the fee for some payments yet. Hover over it to see how many.

:::dev
- **Raised** = sum of `payments.amount_cents − fee_cents` across `kind` `payment`, `refund` and `reversal` (refunds and chargebacks are negative), CAD only (non-CAD is skipped and logged)
- **Default period:** last 12 months (membership is yearly, so a single month is often empty)
- **Known:** a fee that arrives in a later webhook doesn't fill in the dash yet
:::

## Find a payment

1. Select the **Transactions** tab.
2. Search for a name, or use the **Type** and **Status** filters.
3. Select a payment to see the person who made it.

![The Transactions tab, listing each payment](img/admin-payments/find-a-payment.png)

:::dev
- **Screen:** transactions table in `src/app/admin/payments/parts.tsx`; selecting a linked row opens the person (`/admin/people?person=<id>`)
- **Hidden in production:** Tier and Paid by filters, Declined rows (`docs/launch/backend-needed.md`)
:::

## Link a payment to a person

Sometimes a payment comes in from an email address that isn't in Potluck. It's marked **Not linked**, and the bell tells you about it.

1. On the **Transactions** tab, select the payment marked **Not linked**.
2. Under **Who paid?**, pick the person.
3. Select **Match payment**.

The payment now counts toward that person's lifetime contribution.

![The Match payment window, asking who paid](img/admin-payments/link-a-payment-to-a-person.png)

:::dev
- **Screen:** `MatchDialog` in `src/app/admin/payments/parts.tsx`
- **Action:** `assignPayment` in `src/app/admin/payments/actions.ts` → RPC `assign_payment`
- **Errors:** another admin matched it first ("Another admin matched this payment to …"); the person stopped being a member ("… isn't a member any more")
:::

## Download a spreadsheet

Select **Download spreadsheet** at the top right. You get every payment in the period (and filters) you picked, ready for Excel or Google Sheets. Money taken back shows as a negative amount.

:::dev
- **In the browser:** CSV from the loaded rows with PayPal IDs; same escaping as People (`src/app/admin/people/csv.ts`)
:::

## Common questions

**Why doesn't a payment show up right away?**
PayPal tells Potluck about payments, sometimes a few minutes late. It will appear on its own.

**Someone paid by cash or e-transfer. Where does that go?**
Recording cash and e-transfer payments isn't available yet. Add the person in [People](./admin-people.md#add-a-person) so they're on the list.

**What happens to a deleted person's payments?**
They stay here, listed as from a deleted person, because the money really came in.

**Can I refund someone?**
SDC doesn't give refunds. If a payment is taken back by the payer's bank (a chargeback), it shows here as money back and the bell tells you.

## Related guides

- [Join page](./admin-join-page.md)
- [People](./admin-people.md)
- [Choose your email alerts](./admin-settings.md#choose-your-email-alerts)
