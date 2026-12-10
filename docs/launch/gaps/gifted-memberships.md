# PayPal: gifted memberships, tier plans and payments not linked to a person

This is the backend list for three connected pieces. The reasoning, the PayPal facts and the risks behind each rule are in [gifted-memberships-scope.md](../gifted-memberships-scope.md). Each item says where it plugs in. Tick items off here as they land.

## What's built

- **Join page, `src/app/design/membership/JoinPage.tsx`** (the real `/join` uses it):
  - "Support gifted memberships" checkbox, with an info tooltip and a hint ("Adds $25 a year, so you pay $50 a year").
  - The gift line in the total.
  - Pay button reads "Pay $50 with PayPal".
- **Behind `giftEnabled`.** Only the design page turns it on (`src/app/design/membership/page.tsx`), and its Pay goes to a stand-in, so nothing is charged. `/join` leaves it off: #106 kept gifts off on purpose.
- **The stand-in and the welcome page** show the doubled amount (`paypal/PayPalStandIn.tsx`, `welcome/Welcome.tsx`).
- **Turning it on for real.** `/join` passes `giftEnabled` **only** when every item under "Before gifts go live" is done. Otherwise the page shows $50 while PayPal charges $25.
- **Payments page.** Already built for gift rows: `PaymentKind` has `gift` (`src/app/admin/payments/data.ts`), plus `splitFee` and `giftedRaised`. The Gifted memberships card and the Gifted filter are hidden until real gift rows exist ([payments.md](./payments.md), item 3).
- **People and Automatic emails** (demo data): section 0.
- **Tier plans and joining** (#106): one yearly plan per tier and price, made the first time it's picked (`planFor` in `src/features/join/actions.ts`, table `tier_plans`), and `startJoin` / `complete_join`. Spec: [docs/backend/join.md](../../backend/join.md).

Decided: the gift is always exactly double the tier price (a $5 tier becomes $10, $25 becomes $50).

## 0. "Gifted membership" in People and Automatic emails (NEEDED once gifts go live)

The PM asked (1 Dec) for gifted membership to behave like a tier: a grey "Gifted membership" tag beside the person's tier, a "Gifted $25" line in their Activity, and "Gifted membership" as one more choice wherever an automatic email's tiers are picked.

**Real data records no gift today.** Checked:
- `subscriptions` has `tier_id` (`20261130000000_join.sql`), no gift flag.
- `tier_plans` has no `includes_gift`.
- `join_requests` has no gift column, and `begin_join` takes no gift argument.
- `payments.kind` allows `payment`, `refund` and `reversal` only (`20261124000100_payments.sql:50`).
- `src/features/join/` and `src/features/payments/` never read or write a gift.

So everything below is built on demo data only, and on real data it's hidden, never guessed:
- The tag and the Tier filter's "Gifted membership" option come from gift rows in a person's payments (`hasGiftedMembership`, `src/app/admin/people/data.ts`), and real payments have none (`toPayment` in `src/app/admin/people/real.ts`).
- The automatic email tier lists, "Gifted membership" included, are on real data (`20261208000100_automatic_email_tiers.sql`).

What the frontend reads, and what has to exist for it to work on real data:

- [ ] **Where the gift is recorded.** `begin_join` takes `p_gift boolean` (from `startJoin`, item 2) and saves it as `subscriptions.gifts_membership boolean not null default false`, beside `tier_id`. `complete_join` doesn't need to change: the flag is already on the row it activates. It must never be set from anything but the plan PayPal charges (item 2's plan choice), and `BILLING.SUBSCRIPTION.UPDATED` keeps it in step (item 3).
- [ ] **What counts as "has a gifted membership".** At least one `payments` row with `kind = 'gift'`, `amount_cents > 0`, and `person_id` set to them. That row is written by the webhook's split (item 3), so it only exists once PayPal says the money arrived. A pending subscription, an approved but uncharged one, and a declined charge all leave no gift row, so none of them shows the tag. Don't read `subscriptions.gifts_membership` for this: it's set before anyone has paid.
- [ ] **People list (`listDirectory`, `src/features/members/queries.ts`).** `listPayments` must return `kind = 'gift'` rows too. `PersonPayment.kind` gains `"gift"` (`src/features/members/types.ts`), and `toPayment` in `real.ts` maps it to `gift: true`, keeping the row's `paypal_transaction_id` as `chargeId` so People can pair the gift with its payment. With that, the tag, the Tier column ("Supporter · Gifted membership") and the Tier filter (`?tier=Gifted%20membership`) work without other changes. Then drop the `DEMO_DATA` check on the filter option in `tierValues` (`MemberDirectory.tsx`).
- [ ] **A person's Activity and Payments tab (`loadPerson`).** The same gift rows, with `chargeId`. A charge with a gift shows as "Paid $25" for their own membership, then "Gifted $25" right under it on the same day (`paymentRows` in `MemberSheet.tsx`). Both lines are PayPal's, so neither can be edited.
- [x] **Automatic emails (`docs/launch/gaps/automatic-emails.md`, "Send by tier").** Do the tier work there first. Then "Gifted membership" is one more value in the conditions' `tiers` and `not_tiers` arrays: store it as the string `"gifted"` (not a uuid), and let `validate_conditions` accept it next to tier ids. In `automatic_email_matches`, a person is "on" `"gifted"` when they have a gift row as above:

  ```sql
  exists (select 1 from public.payments g
          where g.person_id = p_person_id and g.kind = 'gift' and g.amount_cents > 0)
  ```

  `tiers` matches when their `memberships.tier_id` is in it **or** it holds `"gifted"` and that `exists` is true. `not_tiers` leaves them out on either. Someone who gifts stays on their own tier, so "Supporter" and "Gifted membership" can both match the same person. In `_real.ts`, map `"gifted"` to the name "Gifted membership" and back (`src/features/tiers/gifted.ts` has both).
- [x] **"Why this email" in the Outbox (`src/features/outbox/queries.ts`).** Pass the rule's tiers (names, "Gifted membership" included) and, per person, their tier name and whether they have a gift row. `whyLines` already words it: "Pays for a gifted membership".
- [ ] **Chargebacks.** A chargeback on a gift charge adds a negative row; it doesn't remove the gift row. PM to decide whether the tag should go once the whole gift is taken back. Today the tag stays.

## 1. Gift plans in PayPal (BLOCKER for gifts)

Built in #106: `tier_plans (tier_id, price_cad, live, paypal_plan_id)`, primary key (`tier_id`, `price_cad`, `live`). `planFor` makes a yearly CAD plan the first time a tier is picked at its current price, and keeps it. A new price gets a new plan; people already paying keep theirs. Nothing is made on Publish.

- [ ] **A gift plan per tier and price.** Add `includes_gift boolean not null default false` to `tier_plans` and to its key. `planFor(tier, gift)` makes the gift plan at exactly 2 x `price_cad` the first time it's needed, with its own `requestId`.
- [ ] **Never use PayPal's `update-pricing-schemes`.** It changes the price for **everyone already on the plan** (after a 10-day email), which breaks "new members only". A new price always means a new plan, which `planFor` already does.
- [ ] **Rename:** PATCH the plans' names in PayPal (name is patchable). Today a rename leaves the old name on PayPal's approval page and receipts.
- [ ] **Delete (archive):** deactivate the tier's plans in PayPal. `startJoin` already refuses archived tiers. **Test first in the sandbox:** what deactivating does to people already paying on that plan isn't documented.
- [ ] **The Join page editor's tier hint** (`TIERS.hint` in `src/features/join-page/JoinPageEditor.tsx`: "Yearly amounts in dollars. A new cost applies to new members only. People on a removed tier keep it") could say what happens in PayPal. The PM will provide the wording.
- [ ] **A member's tier change** (PayPal payers): `revise` to the other plan. It applies from the next yearly charge, and PayPal-balance payers must approve it or nothing changes. LATER. Keep it disabled in Edit person until then, as it is today.

## 2. startJoin with the gift (BLOCKER for gifts)

This extends `startJoin` (`src/features/join/actions.ts`), which takes the tier id from the browser, never an amount or a plan id.

- [ ] **The input:** add `gift: boolean`.
- [ ] **A stale price:** the price is read from the tier on the server when they press Pay, so a reprice after the page loaded charges the new price. Refuse when the join page's `published_at` has changed since the page loaded, and reload the page with the new price.
- [ ] **Picking the plan:** the plan for (tier, price, gift). If `gift` is true and there's no gift plan at exactly 2x, **refuse. Never fall back to the normal plan.**
- [ ] **The pending subscription row:** `begin_join` takes `p_gift` and saves `gifts_membership` and `expected_amount_cents` (own plus gift) beside `tier_id`.
- [ ] **`PayPal-Request-Id`:** one id per join attempt, built from (email, tier, gift, attempt). Today `createSubscription` (`src/features/payments/paypal.ts`) sends a random one per call, so a double submit makes two PayPal subscriptions (`begin_join` refuses the second, and `startJoin` then cancels it). A changed gift choice must get a new id.
- [ ] **The thank-you page and welcome email** read the tier, the gift and the amount from the stored subscription, never from the URL.
- [x] **Already a member:** `begin_join` refuses an address that already pays, and the page shows the generic error. It never says the email is known.
- [ ] **Rate-limit per IP.** Per address is built: `begin_join` refuses a sixth join in an hour.

## 3. Webhook: amount check and the gift split (BLOCKER for gifts)

- [ ] **Check the amount before writing anything.** On `PAYMENT.SALE.COMPLETED`, compare `amount.total` and the currency with `expected_amount_cents` and CAD on our subscription row. The sale carries no `plan_id`.
- [ ] **On a mismatch:** record the money as it came, as one row with no split, and set a flag (for example `needs_review`). Never guess a split. Until notifications have a trigger, it shows under the existing "Not linked to a person" filter. PM to decide: give the membership anyway, or hold it.
- [ ] **The split.** A gift sale becomes two `payments` rows with the same `paypal_transaction_id`: `payment` (own share, with the tier) and `gift` (no tier). Specifically:
  - The unique key moves to (`paypal_transaction_id`, `kind`).
  - The `kind` check gains `gift`.
  - The `payment_sign` check is rewritten (`backend-needed.md` section 6, bugs).
- [ ] **Write both rows in one RPC,** so a retry can't leave half a split.
- [ ] **The fee splits in proportion,** to the cent. The gift fee is round(fee x gift / total); the own fee is the rest. This is the same as `splitFee` in `data.ts`.
- [ ] **Refunds and chargebacks** split the same way. `moneyBack` (`src/features/payments/webhook.ts`) finds the original by transaction id and kind.
- [ ] **Remove the front-end guess** that treats a charge of exactly twice the price as a gift (`chargeAmounts` in `src/app/admin/payments/data.ts`) once `gifts_membership` is stored. Use the flag only.
- [ ] **`BILLING.SUBSCRIPTION.UPDATED`** (after a revise): update `paypal_plan_id`, `gifts_membership` and `expected_amount_cents` from the plan PayPal reports.

## 4. Manual payments with a gift (NEEDED soon)

- [ ] **`record_manual_payment(..., p_gift)`.** It's already in [backend-needed.md](../backend-needed.md), section 2, item 2. When `p_gift` is true, it writes a `gift` row of the tier's amount next to the payment.
- [ ] **Waiting on SDC finance:** can someone give a gift without a membership? Can a cash gift be any amount?

## 5. Payments not linked to a person: safe fixes, in this order

Why each guard exists is in the scope doc, Part 1. **Don't loosen any rule without its guards.** Two reasons:
- `custom_id` can be set by whoever creates the subscription, so treat it as a hint.
- `deletePeople` and `cancelMemberships` cancel PayPal subscriptions by `person_id` (`src/features/members/actions.ts`), so a wrong link can cancel a real payer.

**5a. Never leave a subscription in PayPal that we have no row for (BLOCKER).**
- [x] `createSubscription` succeeds but our save fails: `startJoin` cancels it at PayPal straight away (#106).
- [x] `ACTIVATED` arrives for a row we cancelled: cancelled at PayPal (`subscriptionActivated`, #104).
- [ ] Replacing a pending row in the old member area (`settlePending`, `src/features/payments/actions.ts`) cancels the old one at PayPal only when PayPal says APPROVED. Goes away when the old member area is retired ([backend-needed.md](../backend-needed.md), section 12, item 4).

**5b. Match on our row first, then `custom_id` with guards.** Joiners are linked through our own pending row (`join_requests`, `complete_join`, #106), so this is only for subscriptions we have no row for. `memberIdFrom` (`webhook.ts`) trusts `custom_id` only when it names a current member; `startJoin` sets no `custom_id`.
- [x] Our row first.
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
- [ ] Record what this Match linked. `unassign_payment` undoes both (`backend-needed.md` section 6, item 6).
- [ ] Frontend, once the backend exists: the Match dialog says "Their yearly renewals will be linked to {name} too".

**5e. Payer email (NEEDED soon, lowest value).**
- [ ] On unlinked payments only, store `subscriber.email_address` from `getSubscription`. The sale has no email. If that call fails, don't fail the webhook over it.
- [ ] Use it only to suggest a person in Match. Never link automatically on email.
- [ ] Clear `payments.payer_email` when a person is deleted, and agree a retention period with SDC.

## Before gifts go live (the `giftEnabled` gate)

- [ ] Items 1, 2 and 3, plus 5a, are done.
- [ ] Every offered tier's gift plan is made at exactly 2x in **live** PayPal.
- [ ] Tested in the PayPal sandbox:
  - the approval page and receipt show the doubled amount and the plan name
  - a ticked and an unticked join
  - a tampered form
  - a double click
  - an abandoned checkout
  - a forged webhook (401)
  - a replayed webhook (nothing added twice)
- [ ] Renewals and chargebacks tested by replaying recorded events. PayPal documents no way to speed up a yearly renewal or open a dispute in the sandbox.
- [ ] SDC finance has answered the open questions in the scope doc: fund accounting, receipts, chargeback effect.

## Security and logging (do with the above)

- [ ] **Keep webhook verification as it is** (`src/app/api/webhooks/paypal/route.ts`). PayPal's simulator events can't pass it; don't loosen it to make them pass. Also reject events whose transmission time is far off: PayPal documents no other replay protection.
- [ ] **Make `PAYMENT.FAILED` idempotent** ([backend-needed.md](../backend-needed.md), section 17, item 10).
- [ ] **Stop logging PayPal response bodies,** which can hold names and emails (`paypalFailed` in `src/features/payments/actions.ts`, and `webhook.ts`). Log the status, PayPal's `debug_id` and our ids.
- [ ] **Set a retention period** for `paypal_events.payload`, which holds payer details.
- [ ] **A dedicated PayPal app for Potluck,** with separate sandbox and live credentials, server-side only. Untick unused features in PayPal's dashboard (PayPal has no subscriptions-only credential).
- [ ] **`PAYPAL_ENV`** must not default to sandbox in production (`paypalEnvironment` in `config.ts`).
