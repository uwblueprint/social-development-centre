# PayPal: gifted memberships, tier plans and payments not linked to a person

This is the backend list for three connected pieces. The reasoning, the PayPal facts and the risks behind each rule are in [../../product/gifted-memberships-scope.md](../../product/gifted-memberships-scope.md). Each item says where it plugs in. Tick items off here as they land.

## What's built (frontend only)

- **Join page, `src/app/design/membership/JoinPage.tsx`:**
  - "Support gifted memberships" checkbox, with an info tooltip and a hint ("Adds $25 a year, so you pay $50 a year").
  - The gift line in the total.
  - Pay button reads "Pay $50 with PayPal".
- **Behind `giftEnabled`.** The design page turns it on (`src/app/design/membership/page.tsx`). Its Pay goes to a stand-in, so nothing is charged.
- **The stand-in and the welcome page** show the doubled amount (`paypal/PayPalStandIn.tsx`, `welcome/Welcome.tsx`).
- **Turning it on for real.** A real join page passes `giftEnabled` **only** when every item under "Before gifts go live" is done. Otherwise the page shows $50 while PayPal charges $25.
- **Payments page.** Already built for gift rows: `PaymentKind` has `gift` (`src/app/admin/payments/data.ts:65`), plus `splitFee` and `giftedRaised`. The Gifted memberships card and the Gifted filter are hidden until real gift rows exist (`payments.md` item 4).

Decided: the gift is always exactly double the tier price (a $5 tier becomes $10, $25 becomes $50).

## 1. Tier plans in PayPal (BLOCKER for the join flow)

Today, editing a tier changes nothing in PayPal. There's one hard-coded plan (`src/features/payments/config.ts:19`), and `update_tier` changes the price in place (`supabase/migrations/20261117000000_membership_tiers.sql:84-95`).

- [ ] **The `tier_plans` table** (`BACKEND-NEEDED.md` section 15). Columns:
  - `tier_id`
  - `price_cad`
  - `includes_gift boolean`
  - `paypal_plan_id`
  - `active`

  Constraints: one active row per (`tier_id`, `includes_gift`). The gift row's price is exactly 2 x `price_cad`.
- [ ] **Create plans on Publish, in `publishJoinPage`, before the database call.** For each new tier, or a tier whose price changed, create two yearly CAD plans: normal and gift. If PayPal fails, Publish fails ("Couldn't reach PayPal. Nothing was published"). Plans made before the failure stay unused.
- [ ] **Never use PayPal's `update-pricing-schemes`.** It changes the price for **everyone already on the plan** (after a 10-day email), which breaks "new members only". A new price always means a new plan pair. Mark the old pair `active = false` for new members.
- [ ] **Rename:** PATCH both plans' names in PayPal (name is patchable).
- [ ] **Delete (archive):** deactivate both plans in PayPal. **Test first in the sandbox:** what deactivating does to people already paying on that plan isn't documented.
- [ ] **A startup or admin check:** every offered tier has an active normal plan at 1x and a gift plan at 2x. Show "PayPal isn't set up for {tier}" in the editor if not.
- [ ] **The Join page editor's tier hint** (`src/features/join-page/JoinPageEditor.tsx:423`) should say what happens in PayPal. The PM will provide the wording.
- [ ] **A member's tier change** (PayPal payers): `revise` to the other plan. It applies from the next yearly charge, and PayPal-balance payers must approve it or nothing changes. LATER. Keep it disabled in Edit person until then, as it is today.

## 2. startJoin with the gift (BLOCKER for gifts)

This extends `startJoin` (`BACKEND-NEEDED.md` section 8, item 2).

- [ ] **The input:** `{ ..., tierId, gift: boolean, publishedAt }`. **Never an amount or a plan id from the browser.**
- [ ] **A stale price:** refuse when `publishedAt` isn't the current `join_page.published_at`. The page reloads with the new price.
- [ ] **Picking the plan:** pick the active plan for (tier, gift). If `gift` is true and there's no active gift plan at exactly 2x, **refuse. Never fall back to the normal plan.**
- [ ] **The pending subscription row** saves `tier_id`, `gifts_membership`, `price_cad` (their own share) and `expected_amount_cents` (own plus gift).
- [ ] **`PayPal-Request-Id`:** one id per join attempt, built from (person, tier, gift, attempt). Today it's random per call (`src/features/payments/paypal.ts:139`), so a double submit makes two subscriptions. A changed gift choice must get a new id.
- [ ] **The thank-you page and welcome email** read the tier, the gift and the amount from the stored subscription, never from the URL.
- [ ] **Already a member:** a neutral message. Never reveal that the email is known.
- [ ] **Resubscribe before `cancel_at`** (#91 `reactivate`, `src/features/payments/actions.ts:80-86`) keeps the old plan, gift included. The page must say what they'll pay instead of offering a fresh choice.
- [ ] **Rate-limit** per IP and per email.

## 3. Webhook: amount check and the gift split (BLOCKER for gifts)

- [ ] **Check the amount before writing anything.** On `PAYMENT.SALE.COMPLETED`, compare `amount.total` and the currency with `expected_amount_cents` and CAD on our subscription row. The sale carries no `plan_id`.
- [ ] **On a mismatch:** record the money as it came, as one row with no split, and set a flag (for example `needs_review`). Never guess a split. Until notifications have a trigger, it shows under the existing "Not linked to a person" filter. PM to decide: give the membership anyway, or hold it.
- [ ] **The split.** A gift sale becomes two `payments` rows with the same `paypal_transaction_id`: `payment` (own share, with the tier) and `gift` (no tier). Specifically:
  - The unique key moves to (`paypal_transaction_id`, `kind`).
  - The `kind` check gains `gift`.
  - The `payment_sign` check is rewritten (`BACKEND-NEEDED.md` section 6, bugs).
- [ ] **Write both rows in one RPC,** so a retry can't leave half a split.
- [ ] **The fee splits in proportion,** to the cent. The gift fee is round(fee x gift / total); the own fee is the rest. This is the same as `splitFee` in `data.ts`.
- [ ] **Refunds and chargebacks** split the same way. `moneyBack` (`src/features/payments/webhook.ts:226-254`) finds the original by transaction id and kind.
- [ ] **Remove the front-end guess** that treats a charge of exactly twice the price as a gift (`src/app/admin/payments/data.ts:128-135`) once `gifts_membership` is stored. Use the flag only.
- [ ] **`BILLING.SUBSCRIPTION.UPDATED`** (after a revise): update `paypal_plan_id`, `gifts_membership` and `expected_amount_cents` from the plan PayPal reports.

## 4. Manual payments with a gift (NEEDED soon)

- [ ] **`record_manual_payment(..., p_gift)`.** It's already in `BACKEND-NEEDED.md` section 2, item 2. When `p_gift` is true, it writes a `gift` row of the tier's amount next to the payment.
- [ ] **Waiting on SDC finance:** can someone give a gift without a membership? Can a cash gift be any amount?

## 5. Payments not linked to a person: safe fixes, in this order

Why each guard exists is in the scope doc, Part 1. **Don't loosen any rule without its guards.** Two reasons:
- `custom_id` can be set by whoever creates the subscription, so treat it as a hint.
- `deletePeople` cancels PayPal subscriptions by `person_id` (`src/features/members/actions.ts:396-413`), so a wrong link can cancel a real payer.

**5a. Never leave a subscription in PayPal that we have no row for (BLOCKER).**
- [ ] `createSubscription` succeeds but our insert fails (`actions.ts:107-116`): cancel it at PayPal straight away.
- [ ] Replacing a pending row (`settlePending`, `actions.ts:223-233`): cancel the old one at PayPal whatever its status, not only APPROVED.
- [ ] `ACTIVATED` arrives for a row we cancelled: cancel it at PayPal (`BACKEND-NEEDED.md` section 17, item 2).

**5b. Match on our row first, then `custom_id` with guards (BLOCKER once `startJoin` exists).** Joiners aren't members yet when `ACTIVATED` arrives, so `memberIdFrom`'s current-member rule (`webhook.ts:261-266`) won't link them.
- [ ] Our row first. If it and `custom_id` disagree, keep the row and log it.
- [ ] Fall back to `custom_id` only when every one of these holds:
  - there's no row
  - the subscription's `plan_id` is in `tier_plans`
  - the person exists and isn't deleted (`deleted_at`, once it exists)
  - the person has no live subscription
- [ ] That fallback links money only. It never creates a membership (only our own pending row does) and it notifies admins.
- [ ] On `23505` for `paypal_subscription_id` (the webhook and `startJoin` racing), read the row again instead of failing.

**5c. A sale for a subscription we don't know (NEEDED soon).**
- [ ] Only when the sale has `billing_agreement_id`: call `getSubscription`. If its `plan_id` is ours, create the row with PayPal's status and apply 5b's rules.
- [ ] Unknown plan: save the payment unlinked and log it. Don't create a row. This also keeps other PayPal sales on SDC's account out of memberships.
- [ ] Add `payments.paypal_subscription_id`, set it on every sale. When `ACTIVATED` links a row later, relink with `where paypal_subscription_id = $1 and person_id is null` only, so an admin's Match is never overwritten.
- [ ] If PayPal can't be reached, fail the webhook so PayPal retries (up to 25 times over 3 days). Never save the payment unlinked.

**5d. Match links the subscription too (NEEDED soon, only together with Undo).**
- [ ] In `assign_payment`, in one transaction: lock the subscription, and link it only if it has no person, isn't cancelled, and the person has no live subscription. Otherwise match the payment only and return a code saying so.
- [ ] Record what this Match linked. `unassign_payment` undoes both (`BACKEND-NEEDED.md` section 6, item 6).
- [ ] Frontend, once the backend exists: the Match dialog says "Their yearly renewals will be linked to {name} too".

**5e. Payer email (NEEDED soon, lowest value).**
- [ ] On unlinked payments only, store `subscriber.email_address` from `getSubscription`. The sale has no email. If that call fails, don't fail the webhook over it.
- [ ] Use it only to suggest a person in Match. Never link automatically on email.
- [ ] Clear `payments.payer_email` when a person is deleted, and agree a retention period with SDC.

## Before gifts go live (the `giftEnabled` gate)

- [ ] Items 1, 2 and 3, plus 5a and 5b, are done.
- [ ] Every offered tier has both plans in **live** PayPal, at exactly 1x and 2x, and the check in item 1 passes.
- [ ] Tested in the PayPal sandbox:
  - the approval page and receipt show the doubled amount and the plan name
  - a ticked and an unticked join
  - a tampered form
  - a double click
  - an abandoned checkout
  - resubscribing before `cancel_at`
  - a forged webhook (401)
  - a replayed webhook (nothing added twice)
- [ ] Renewals and chargebacks tested by replaying recorded events. PayPal documents no way to speed up a yearly renewal or open a dispute in the sandbox.
- [ ] SDC finance has answered the open questions in the scope doc: fund accounting, receipts, chargeback effect.

## Security and logging (do with the above)

- [ ] **Keep webhook verification as it is** (`src/app/api/webhooks/paypal/route.ts:29-37`). PayPal's simulator events can't pass it; don't loosen it to make them pass. Also reject events whose transmission time is far off: PayPal documents no other replay protection.
- [ ] **Make `PAYMENT.FAILED` idempotent** (`BACKEND-NEEDED.md` section 17, item 10).
- [ ] **Stop logging PayPal response bodies,** which can hold names and emails (`actions.ts:374`, `webhook.ts:127`). Log the status, PayPal's `debug_id` and our ids.
- [ ] **Set a retention period** for `paypal_events.payload`, which holds payer details.
- [ ] **A dedicated PayPal app for Potluck,** with separate sandbox and live credentials, server-side only. Untick unused features in PayPal's dashboard (PayPal has no subscriptions-only credential).
- [ ] **`PAYPAL_ENV`** must not default to sandbox in production (`config.ts`).
