# Join: backend

How someone becomes a member, signed out: they open `/join`, enter their name and email, pick a tier, pay through PayPal and land on `/join/thank-you`. Merged 1 Dec 2026 (#106, migration `20261130000000_join.sql`). The screens are Justin's (`src/app/design/membership/`); `/join` renders them with the real Pay. Not yet run against PayPal sandbox.

Three things send people to `/join`:
- **Signup links:** `/join?source=<slug>` ([signup-links.md](./signup-links.md)).
- **Referrals:** a friend's link is `/join?ref=<referral id>` ([referrals.md](./referrals.md)). The heading names the member who referred them; a member with no first name on file gets the usual heading and is still credited.
- **Rejoin** on the cancelled page. Rejoining is joining again: a new membership and a new payment.

## What the page shows

- **Heading, subheading and "Why join" benefits** come from the published Join page content (`get_join_page`, `20261128000400_join_page.sql`), edited at `/admin/join-page`. The subheading is shown exactly as written, price sentence included: nothing is added after it. Until something is published, the defaults in `src/features/join-page/model.ts` show.
- **Tiers** are the offered rows in `tiers`, in their stored order ([tiers.md](./tiers.md)).
- **A referral link** replaces the heading with one naming the referrer (`join_referrer`, first name only; an unknown id falls back to the normal heading).
- **The form** is first name, last name, email and a tier dropdown. It always starts empty, referral links included (Justin, 25 Nov). Browser autofill still offers saved details.

## How it works

1. **Pay with PayPal** calls `startJoin` (`src/features/join/actions.ts`). The browser sends the details and the tier's id, never an amount or a PayPal plan.
2. The server finds the tier's PayPal plan in `tier_plans`, or makes one in PayPal the first time a tier is picked at its current price (`createYearlyPlan`). A changed price gets a new plan, so people already paying keep their price.
3. It creates the PayPal subscription and saves it with `begin_join`: a `pending` row in `subscriptions` (no person yet) and who is joining in `join_requests`. Nothing is written to `people` here, so the public form can't add people.
4. They approve on paypal.com. PayPal's Cancel sends them back to `/join?paypal=cancelled` with their details kept (in the browser's session storage, not the URL).
5. PayPal sends them to `/join/thank-you?subscription_id=…`. The page asks PayPal whether it's active and, if so, runs `complete_join`. The webhook (`BILLING.SUBSCRIPTION.ACTIVATED`) runs the same thing. Whichever comes first acts; the other does nothing.
6. `complete_join` finds the person by email or adds them, makes them a member on the tier, links the subscription and any payment that arrived early, counts the signup link's join, and credits the referral. The `joined` event starts the join emails and the admin notification, as for anyone added by an admin.
7. A call for a join that's already complete does nothing, except link a payment of that subscription that was saved without a person (the sale webhook can write it just after the thank-you page completes the join).

## Rules

- **An email already in People is never refused.** A cancelled member rejoining, or a member who paid cash and now pays online, joins with the same email and keeps their history. Their name isn't changed by what was typed.
- **Someone who already pays can't start a second subscription:** `begin_join` refuses, the PayPal subscription just made is cancelled, and the page shows the general error (it never says the email is a member's).
- **Two joins started and both paid:** the second to go active is marked cancelled and cancelled in PayPal, so it never renews. Its first payment shows in Payments as not linked to a person, for an admin to sort out.
- **Five starts an hour per email address.**
- **Sandbox and live** plans are kept apart (`tier_plans.live`), so switching `PAYPAL_ENV` makes new plans.

## Gifted memberships

"Support gifted memberships" on `/join` adds a gift of exactly the tier's price: $25 becomes $50 a year. A gift is money into one pot for free memberships; it never belongs to a recipient and has no tier.

- **The switch.** `GIFTS_ENABLED`, read on the server only (`src/features/join/gifts.ts`). Unset means on; `0`, `false` or `off` turns gifts off without new code (redeploy or restart for Vercel to pick up the change). Off: the checkbox is gone and `startJoin` refuses a gift. Members who already gift keep paying double (their PayPal plan is theirs), and their charges are still split.
- **Ready.** The checkbox also needs `gifts_ready()`: true once `supabase/after-deploy/20261202002290_gift_keys.sql` has run. Until then it stays hidden and `begin_join` refuses a gift.
- **Plans.** A gift plan is a `tier_plans` row with `includes_gift`, charging exactly 2 × `price_cad` (`planChoice.ts`), made the first time it's picked. Its PayPal name is the tier's plan name. PayPal's `update-pricing-schemes` is never used.
- **Joining.** The browser sends the tier, the gift choice and the price it showed. `startJoin` refuses with "That membership isn’t available. Refresh the page and try again." when the price shown isn't the tier's price now, and with "Something went wrong. Try again." when gifts are off or not ready or PayPal's own record of the gift plan doesn't charge exactly twice the price yearly in CAD. It never falls back to the plain plan. "We couldn’t reach PayPal. Try again in a few minutes." when PayPal can't be reached. Nothing is charged in any of these: no subscription exists, or the one just made is cancelled before anyone approves it. `begin_join(…, p_gift)` saves `subscriptions.gifts_membership` and `expected_amount_cents`, worked out from the plan, and refuses a gift on a plain plan, a gift plan without the gift, or another tier's gift plan.
- **Thank-you page.** Shows the gift line and the amount from the stored subscription, never the URL.
- **Money.** `PAYMENT.SALE.COMPLETED` is compared with `expected_amount_cents` and CAD (`src/features/payments/money.ts`). Exactly that on a subscription that gifts: two rows with the same `paypal_transaction_id`, written by `record_gift_sale`: `payment` (half, with the tier) and `gift` (half, no tier), the fee split to the cent (the gift's fee is `round(fee / 2)`, theirs the rest). Anything else on a subscription that expects an amount: one row, unsplit, `payments.needs_review = true` (no screen shows the flag yet). A subscription with no expected amount (every one from before gifts) is recorded as it always was. A refund or chargeback of a split sale is split the same way (`record_gift_money_back`): a `refund`/`reversal` row and a negative `gift` row. A refund that arrives before its sale is one row, as before.
- **Membership.** The tier, end date and renewal work as for any join: gift rows never set a tier or move an end date. One "payment received" (or refund) notification per charge, for the whole charge.
- **Deploy order.** 1) apply `20261202002200_gift_plans.sql` and `20261202002210_gift_payments.sql` (safe with the old code running); 2) deploy the code; 3) run `supabase/after-deploy/20261202002290_gift_keys.sql`. Step 3 before step 2 breaks the old webhook's upserts.
- **No going back past step 3.** Once step 3 has run, a deploy from before gifted memberships can't record payments (its upserts need the keys step 3 drops; PayPal retries for about three days). Roll forward, not back. Step 3 can't be run twice: a second run stops at the first missing index and changes nothing.
- **Not built:** recording a gift with a manual payment (the dialog's "A gifted membership" stays hidden); keeping the gift when a member pays again from a payment update link (they get the plain plan); Automatic emails' "Gifted membership" audience (needs tier audiences first).

## Not built

- **The member's own invite link on the thank-you page.** There is no link a member can safely pass around (their `/refer/<token>` link also unsubscribes and cancels them), so that section is left out.
- **Membership end dates** aren't moved by payments yet ([backend-needed.md](../launch/backend-needed.md), section 15).
- **Event and social links.** The design has `?via=event` (event name in the banner, a "Pay at the SDC table" option, "Start the next sign-up" for a shared tablet) and `?via=social` (a shorter heading with the price up front). The real `/join` shows only the website and referral versions. An event link would need something that names the event, such as a label on its signup link.
- **Fields the first design had and the current one dropped:** municipality, a newsletter opt-in (express CASL consent with its own timestamp), and a donation separate from the fee. Address, phone and date of birth were left out on purpose. A donation of $20 or more would need a mailing address for a CRA tax receipt, and only if SDC is a registered charity.
- **Spam protection** on the free path: only the five-starts-an-hour limit exists. Every join goes through PayPal today, so there's no free path.

## Tests

`supabase/tests/join.test.sql` covers the database side; `supabase/tests/gifted_memberships.test.sql` and `tests/payments-money.unit.spec.ts` cover gifts and the old webhook against the new schema. The PayPal calls need sandbox keys to try: [payments.md](./payments.md), "Testing".
