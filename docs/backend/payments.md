# Membership payments (PayPal)

People pay for their membership with a yearly PayPal subscription, started from the public join page
(`/join`, [join.md](./join.md)). PayPal charges them automatically each year and tells our server about every
payment, failure and cancellation through webhooks. Admins see it all on **Payments** (`/admin/payments`,
[payments-insights.md](./payments-insights.md)).

Decisions (19 Nov 2026): subscriptions only, no one-time payments. Two failed payment attempts suspend
the subscription. **Updated 29 Nov 2026:** cancelling ends the subscription and the membership at once.
Rejoining is a new subscription and a new membership. SDC never refunds.

Cash, cheque and e-transfer are recorded by an admin in People, as separate methods. That's demo data only:
`payments` has no `method` column yet ([gaps/payments-connections.md](../launch/gaps/payments-connections.md)).

## How it works

1. **Pay with PayPal** on `/join` calls `startJoin` (`src/features/join/actions.ts`). The server creates the
   subscription in PayPal on the tier's plan and saves it as `pending` with `begin_join`. No PayPal script runs
   in the browser.
2. They approve on paypal.com. PayPal sends them back to `/join/thank-you`, which asks PayPal for the
   subscription's status and runs `complete_join` once PayPal says it's active.
3. PayPal's webhooks (`/api/webhooks/paypal`) record every payment and status change. `BILLING.SUBSCRIPTION.ACTIVATED`
   on a `pending` subscription runs the same `complete_join`. Only a verified webhook writes a payment.

| Status | Set by | Meaning |
| --- | --- | --- |
| `pending` | `begin_join` | Gone to PayPal; nothing paid yet |
| `active` | `complete_join` (thank-you page or `BILLING.SUBSCRIPTION.ACTIVATED`), or a completed payment | Paying |
| `payment_problem` | first `BILLING.SUBSCRIPTION.PAYMENT.FAILED` | PayPal is retrying |
| `suspended` | second failed attempt (we suspend it in PayPal), or `BILLING.SUBSCRIPTION.SUSPENDED` | Payments stopped |
| `cancelling` | legacy (27 to 29 Nov 2026): paused in PayPal until `cancel_at`. Nothing sets it any more | |
| `cancelled` | any cancel, or `BILLING.SUBSCRIPTION.CANCELLED` / `EXPIRED` | No longer a member |

### Cancelling

A cancel from the member's email link (`/cancel/<token>`, `cancelByToken`), from an admin in People
(`cancelMemberships` in `src/features/members/actions.ts`, which calls `cancelMemberSubscription`) or from PayPal
itself all end the same way: the subscription is cancelled in PayPal for good, then `end_paid_membership`
marks it `cancelled` and ends the membership (`end_membership`), which records it in
`membership_cancellations`, adds "Cancelled membership" to their timeline and, unless an admin did it,
notifies admins. Only the first call acts, so a late PayPal event can't end a membership they have since
restarted. If a subscription we cancelled goes live in PayPal afterwards, the webhook cancels it there.

### Paying less

"Pay less instead" on the cancel page moves a subscription to the next tier down with PayPal's revise call, approved by the payer on paypal.com. The tier changes here when PayPal first charges the lower amount: [unsubscribe.md](./unsubscribe.md), "Pay less instead".

### Paying twice

Someone who already pays can't start a second subscription, and if two joins for one person both go active,
the second is cancelled in PayPal. See [join.md](./join.md), "Rules". The unique index (one live subscription
per person) stops two saves at once.

### Failed payments

PayPal retries a failed charge every 5 days, twice. We count each failed attempt ourselves
(`FAILED_ATTEMPTS_BEFORE_SUSPEND` in `config.ts`) because PayPal's own threshold counts whole billing
cycles. **Verify in the sandbox that PayPal sends `PAYMENT.FAILED` for each retry**, not only the first;
if it doesn't, suspension happens at PayPal's own threshold instead.

### Fixing a failed payment: the update link

Members don't sign in, and PayPal keeps their card, so they fix a failed payment in PayPal. When a member's
subscription is `payment_problem` or `suspended`, their Payments tab in **People** shows a warning with
**Copy link**. The admin sends them that link: `/update-payment/<token>`.

- **The token** is the subscription's own `update_token` (`20261202000450_payment_update_links.sql`), not
  the person's `unsubscribe_token`, which also opens the cancel and unsubscribe pages. A new subscription
  gets a new token, so an old link stops showing anything to fix.
- **The page** (`src/app/update-payment/[token]`, `UpdatePayment.tsx`) needs no sign-in (`portals.ts`) and
  changes nothing when opened. It says what went wrong and links to PayPal's automatic payments
  (`paypalManagePaymentsUrl()`), where they change the card for SDC. PayPal then retries on its own.
- **Paused after two failures:** PayPal stops retrying, so the page also has **Resume membership**
  (`resumeByToken`), which reactivates the subscription in PayPal once they've updated the card.
- **Other states:** "up to date" (active), "nothing to update" (cancelled), "this link doesn't work" (no
  such token).

- **Pay again (no PayPal account):** someone who paid as a guest has no PayPal account to change the card in.
  The page offers **Pay again with PayPal** with the memberships on the join page (theirs chosen first).
  `payAgainByToken` marks the failing subscription cancelled here first (so PayPal's `CANCELLED` webhook
  doesn't end the membership), cancels it in PayPal, then starts a new yearly subscription through the join
  flow (`begin_join`). When PayPal confirms, `complete_join` matches them by email and puts the new
  subscription on their **existing** membership: same person, same join date, no join emails. A new year
  starts the day they pay. If they back out on PayPal, they return to the link, which now offers the
  memberships again (they're a member with no subscription). Each tier's yearly plan comes from `planFor`
  (`plans.ts`), shared with the join page.

Not built yet: emailing this link automatically when the webhook sees a failed payment.

### Missing fees

A sale's webhook normally carries PayPal's fee. When it doesn't, `payments.fee_cents` stays null (Payments can't show
what SDC kept for that range) unless PayPal sends the same sale again. The daily run (`/api/automatic-emails/run`)
fills these in last, with whatever time is left: `fillMissingFees` (`src/features/payments/fees.ts`).

- **Which sales:** `payments_missing_fee` (`20261203000200_payment_fee_fill.sql`): PayPal sales of a subscription with
  no fee, never-asked first, at most 10 a run. A sale with no subscription can't be looked up.
- **Where the fee comes from:** PayPal's "List transactions for subscription", for a day either side of the sale. The
  fee is used only when PayPal lists that transaction id as completed, for the same amount and currency, with a fee
  and a net amount that add up. Refunded or pending sales are left alone.
- **What is written:** `fill_payment_fee` sets `fee_cents` where it is null, after checking the amount again; a gift
  sale's fee is split as `record_gift_sale` splits it. Amounts, dates, people and tiers are never touched, and a fee
  already stored is never changed. Sales PayPal gave nothing for get `fee_checked_at` and go to the back of the queue.
- **Failing:** any PayPal or database error stops the step and is logged; the run's emails are already sent and its
  answer only gains a `fees` field. The sale PayPal failed on is marked as asked about too, so it goes to the back of
  the queue instead of blocking the others every day. It does nothing while PayPal isn't configured.
- **Time:** each PayPal request gets 5 seconds and the whole step 20; it doesn't start with less than 20 seconds left
  before the run's deadline.

## Code

| Where | What |
| --- | --- |
| `supabase/migrations/20261124000100_payments.sql` | `subscriptions`, `payments`, `paypal_events`; `end_paid_membership()`, `assign_payment()`; row-level security |
| `supabase/migrations/20261130000000_join.sql` | `tier_plans`, `subscriptions.tier_id`, `join_requests`; `begin_join()`, `complete_join()` |
| `src/features/payments/config.ts` | The failure limit, PayPal environment and URLs |
| `src/features/payments/copy.ts` | Every string members and admins see |
| `src/features/payments/paypal.ts` | PayPal REST calls (server only), including `createYearlyPlan` and `createSubscription` |
| `src/features/payments/webhook.ts` | What each webhook event does |
| `src/app/api/webhooks/paypal/route.ts` | Verifies, de-duplicates and dispatches webhooks; exempt from sign-in in `portals.ts` |
| `src/features/join/` | `startJoin`, `completeJoin` and the signup link click |
| `src/app/join/thank-you` | Return page from PayPal |
| `src/features/payments/actions.ts` | `cancelByToken` (the cancel link), `cancelMemberSubscription` (an admin, from People) |
| `src/app/admin/payments/actions.ts` | `matchPayment` (Match on Payments, `assign_payment`) |
| `supabase/migrations/20261127000000_payments_cancel_at_period_end.sql` | `cancelling`, `cancel_at`; superseded by the next row |
| `supabase/migrations/20261129000000_cancel_membership.sql` | Cancelling ends the membership: `end_membership`, `membership_cancellations` |
| `src/app/admin/payments` | Admin → Payments |

Writes to the payment tables only happen on the server with the secret key. Admins read everything. `paypal_events` keeps
every webhook (de-duplicated by PayPal's event id) with its error, if processing failed.

Not included yet: a nightly sync from PayPal's Transaction Search API (catches payments made outside
our button) and member reminder emails on a failed payment.

**Left over from the members' area.** Members don't sign in any more, so nothing reaches these:
`startSubscription`, `cancelMyMembership` and `resumeMyMembership` (`actions.ts`), `MembershipCard.tsx`
(`src/app/page.tsx`), `/membership/thanks`, and `PLANS` with `PAYPAL_PLAN_ID_INDIVIDUAL` (`config.ts`).

## Before launch

Launch status, the PayPal fixes still owed and the go-live steps with SDC are in
[checklist.md](../launch/checklist.md) and [backend-needed.md](../launch/backend-needed.md), section 17. Two
things to check against real sandbox events:

- PayPal sends `BILLING.SUBSCRIPTION.PAYMENT.FAILED` for each retry, not only the first.
- The "update payment method" link (`paypalManagePaymentsUrl()` in `config.ts`) opens the right PayPal page.

The join flow (#106) has never run against PayPal sandbox: `createYearlyPlan`, `createSubscription` and the
webhook are only typechecked. Do one sandbox join before live keys.

## Environment variables

| Name | Value |
| --- | --- |
| `PAYPAL_ENV` | `sandbox` or `live`. Required: there is no default |
| `PAYPAL_CLIENT_ID` | developer.paypal.com → Apps & Credentials → your app |
| `PAYPAL_CLIENT_SECRET` | Same place. Sensitive: server only, never in the repo |
| `PAYPAL_WEBHOOK_ID` | The app's webhook → Webhook ID |

All four are required. While any is missing (or `PAYPAL_ENV` is anything else), `isPayPalConfigured()` is false: joining
and paying show the "not set up" error, no PayPal call is made, the webhook answers 503 without verifying or recording
anything (PayPal retries for about three days), and the server log names what's missing.

`SUPABASE_SECRET_KEY` must also be set: the webhook and actions write with it.

## Sandbox setup

1. Sign in at developer.paypal.com with a personal PayPal account. *Sandbox → Accounts* has a sandbox
   Business account (plays SDC) and a sandbox Personal account (plays a member).
2. *Apps & Credentials* (Sandbox on) → **Create App**. Copy the Client ID and Secret into `.env.local`.
3. Nothing to create in PayPal: the join page makes a Product and a yearly Plan per tier the first time
   someone picks it ([join.md](./join.md)).
4. Expose your dev server (e.g. `ngrok http 3000`). In the app, **Add Webhook** with
   `https://<your-tunnel>/api/webhooks/paypal` and tick the events in `HANDLED_EVENTS`
   (`src/features/payments/webhook.ts`). Copy the Webhook ID into `PAYPAL_WEBHOOK_ID`.
5. Run the migration on your Supabase project and restart `pnpm dev`.

## Testing

1. Open `/join`, fill in the form, click **Pay with PayPal** and approve with the sandbox Personal
   account. You should land on the thank-you page, and see the person in Admin → People on their tier
   and a row on Admin → Payments.
2. PayPal's dashboard → *Webhooks events* shows each event PayPal sent and what our route answered.
   `paypal_events` has the same events with any processing error.
3. Cancel from People or the email link (`/cancel/<token>`): they should leave People's list and show under
   the Cancelled view, and PayPal should show the subscription cancelled.
4. Paying twice: join again with the same email while the first subscription is active. The page should
   show the general error and PayPal should have no second live subscription.
5. Failed payments: in the sandbox, make the buyer's funding fail (e.g. a sandbox card set to decline)
   and wait for the next billing date, or use PayPal's webhook simulator to send
   `BILLING.SUBSCRIPTION.PAYMENT.FAILED`. Simulator events may fail signature verification; a real
   sandbox subscription is the true end-to-end test.
6. Chargebacks and refunds: SDC never refunds, but a refund made in PayPal still arrives. Refund a sandbox
   payment from the Business account; a negative row should appear.

Without a tunnel, steps 1 and 3 still work locally (the thank-you page asks PayPal directly), but no
payments are recorded.

## Going live

1. SDC's PayPal Business account must be verified. Someone from SDC signs in to developer.paypal.com
   with it, switches to **Live**, and creates an app (no application or review).
2. In that Live app, add the webhook pointing at the production URL with the same events.
3. Nothing to create in PayPal: with `PAYPAL_ENV=live`, the first live join per tier makes its live plan
   (`tier_plans.live`).
4. In Vercel production, set `PAYPAL_ENV=live` and the live Client ID, Secret and Webhook ID.
5. Join once with a small real payment, check it on Admin → Payments, then cancel it from People.
