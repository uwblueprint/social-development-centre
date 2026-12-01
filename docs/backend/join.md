# Join: backend

How someone becomes a member, signed out: they open `/join`, enter their name and email, pick a tier, pay through PayPal and land on `/join/thank-you`. Built 30 Nov 2026. The screens are Justin's (`src/app/design/membership/`); `/join` renders them with the real Pay.

Three things send people to `/join`:
- **Signup links:** `/join?source=<slug>` ([signup-links.md](./signup-links.md)).
- **Referrals:** a friend's link is `/join?ref=<referral id>` ([referrals.md](./referrals.md)). The heading names the member who referred them; a member with no first name on file gets the usual heading and is still credited.
- **Rejoin** on the cancelled page. Rejoining is joining again: a new membership and a new payment.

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

## Not built

- **Gifted memberships.** The checkbox stays off (`giftEnabled`): [launch-gaps/gifted-memberships.md](./launch-gaps/gifted-memberships.md).
- **The member's own invite link on the thank-you page.** There is no link a member can safely pass around (their `/refer/<token>` link also unsubscribes and cancels them), so that section is left out.
- **Membership end dates** aren't moved by payments yet (BACKEND-NEEDED.md, section 15).

## Tests

`supabase/tests/join.test.sql` covers the database side. The PayPal calls need sandbox keys to try: [payments.md](./payments.md), "Testing".
