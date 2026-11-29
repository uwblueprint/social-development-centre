# Gifted memberships and unlinked payments: scope

Built 28 Nov: the checkbox on the design join page, behind `giftEnabled`. The backend checklist is [../backend/launch-gaps/gifted-memberships.md](../backend/launch-gaps/gifted-memberships.md).

Status: researched 28 Nov 2026 against `gaurav/admin-launch` with Icema's #91 merged. Nothing here is built.

Decided by the PM on 28 Nov:
- The gift is always double the tier price. A $5 tier becomes $10 a year, a $25 tier $50.
- It ships at handoff (Wed 2 Dec).

Still open: the questions at the end.

What exists today:
- **Join page front end.** Justin's design (`src/app/design/membership/JoinPage.tsx`) reads the published tiers from `get_join_page()` and shows the total in `OrderSummary` (`JoinPage.tsx:408`).
- **`/join` itself.** It's placeholder steps (`src/app/join/details/page.tsx`, `payment/page.tsx`).
- **Join backend.** There's none yet. `startJoin` and the tier plans are specified but not built (`docs/backend/BACKEND-NEEDED.md` section 8, item 2, and section 17, item 1).

PayPal facts below are marked **documented** (PayPal's developer docs), **unofficial** (community answers) or **unknown** (test in the sandbox before relying on them).

---

## Part 1. Payments not linked to a person

### How a payment ends up unlinked today

The webhook ties a payment to a person in one way: through our own `subscriptions` row. A sale names its subscription in `billing_agreement_id`, and the webhook looks up our row by that id. If there is a row with a person, the payment gets that person. Otherwise it's saved with `person_id` null (`src/features/payments/webhook.ts:182-199`). It never matches by email.

That leaves five ways a payment ends up unlinked:

1. **We have no row for the subscription when the sale arrives.** Possible reasons:
   - It was started outside our site.
   - Our insert after creating it at PayPal failed (`src/features/payments/actions.ts:107-116`).
   - #91's `settlePending` deleted a pending row (`actions.ts:233`). It cancels at PayPal only when PayPal says APPROVED (`actions.ts:223-231`), so an older PayPal tab can still be approved later and charge.
   - The sale arrived before `ACTIVATED`. PayPal doesn't promise any order (documented: no ordering guarantee).

   Nothing links these payments later.
2. **We have a row, but no person on it.** When `ACTIVATED` arrives for a subscription we don't have, the webhook makes a row. It takes the person from `custom_id` only when that is a **current member** (`webhook.ts:92`, `memberIdFrom` at `webhook.ts:261-266`). A second live subscription for the same person is also saved with no person (`webhook.ts:93-105`). Once a row has no person, every yearly renewal on it lands unlinked too.
3. **A refund or chargeback can't find its sale.** It looks up the sale only by `sale_id` (`webhook.ts:226-254`). If that's missing, or the refund arrives first, it gets no person.
4. **Any other PayPal sale on SDC's account.** `saleCompleted` doesn't require a subscription: every `PAYMENT.SALE.COMPLETED` is saved, unlinked when it isn't ours (`webhook.ts:182-199`). If SDC's PayPal account sells anything else (a donate button, event tickets), it shows up here. Plain "Send money" probably isn't a sale event (unknown).
5. **A hard-deleted person.** `person_id` is `on delete set null` (`supabase/migrations/20261124000100_payments.sql:16,48`). The page labels these "Deleted person", but in the data they look the same as unlinked payments.

**What doesn't cause it:** a payer email that differs from ours. Matching doesn't use email, and `payer_email` is never written (`payments.sql:58`). The 27 Nov meeting notes describe this case as "couldn't match by email", which isn't how it works.

### What the admin does today

They go to Payments → Transactions, filter by "Not linked to a person", and use Match. `matchPayment` (`src/app/admin/payments/actions.ts:34-46`) calls `assign_payment` (`payments.sql:107-124`). The rules:

- Admins only.
- The person must be a current member.
- The payment must still be unlinked.
- It sets `payments.person_id` and nothing else.

The function's comment shows Match was meant for one-off payments ("someone who paid SDC's PayPal directly"), not for subscriptions.

### What can go wrong

- **The renewal lands unlinked again next year.** Match links one payment, not the subscription.
- **Someone can pay and not be a member.** Matching doesn't make anyone a member, and Match only offers current members, so they can't be picked.
- **Admins guess.** There's no payer email to go on, and no Undo.
- **No tier.** A matched payment counts as "No tier".
- **Nobody is told.** `paymentUnmatched` has no trigger yet.

### The four proposed fixes, reviewed

The PM asked whether these add vulnerabilities or undo choices made for a reason. Findings, from the code:

**Two facts matter for all four.**
- **Our server is the only thing in our code that sets `custom_id`** (`src/features/payments/paypal.ts:128`). Nothing stops someone else from setting it. If anyone can create a subscription on SDC's plan with PayPal's buttons, they choose `custom_id` (unknown whether PayPal allows that without our secret; assume it does). So `custom_id` is a hint, never proof.
- **`deletePeople` cancels PayPal subscriptions by `person_id`** (`src/features/members/actions.ts:396-413`). Whoever a subscription is linked to can, by being deleted, cancel it. A wrong link isn't just a reporting error.

#### Fix 1. Match on our row first, then `custom_id` for any person

- **Why it's like this.** "Our row first" already exists (`webhook.ts:73-89`). The current-member rule (`webhook.ts:260`) has been there since the first payments commit, with no reason given. It does two useful things:
  - It never trusts a stranger's id.
  - It avoids a foreign-key error on an id that doesn't exist. That error would make the webhook fail on every retry, 25 times over 3 days (documented).

  It made sense when only signed-in members could start a subscription. It breaks the coming join flow, because the joiner isn't a member yet when `ACTIVATED` arrives.
- **Risks if loosened naively:**
  - A forged `custom_id` attaches a payer's subscription to someone else. It takes that person's one live subscription slot, and could even give them a membership.
  - A deleted person still matches, because there's no `people.deleted_at` yet.
  - A subscription from another SDC product gets linked.
- **Safe version.**
  - Keep our row first. That's the normal path: `startJoin` inserts the pending row with the person.
  - Use `custom_id` only when every one of these holds:
    - there is no row
    - the subscription's `plan_id` is one of our plans
    - the person exists and isn't deleted
    - they have no live subscription
  - That fallback only links money. It **never creates a membership** (only our own pending row does), and it should tell an admin.
  - If our row and `custom_id` disagree, keep our row and log it.
  - If inserting hits the unique key on `paypal_subscription_id` (the webhook and `startJoin` racing), read the row again instead of failing.
- **Verdict:** do it, with these guards. The plan check is the important one.

#### Fix 2. A sale for an unknown subscription: ask PayPal, create the row, keep the subscription id on the payment

- **Why it's like this.** It's an unfinished case, not a deliberate choice. It's already planned (`BACKEND-NEEDED.md` section 17, item 6).
- **Risks:**
  - Without a plan check, it sweeps other PayPal products into memberships.
  - It races with `ACTIVATED` on the same unique key.
  - It could revive a row we cancelled or deleted.
  - Relinking could overwrite an admin's Match.
- **Safe version.**
  - Do it only when the sale has `billing_agreement_id` and PayPal reports one of our plans.
  - Take the status from PayPal, never assume "active".
  - Apply Fix 1's `custom_id` rules.
  - Store `paypal_subscription_id` on the payment even when no row is made. That needs a new column.
  - Relink later only where `person_id is null`.
  - If PayPal can't be reached, fail the webhook so PayPal retries. Never save the payment unlinked.
  - Unknown plan: leave it unlinked and log it.
- **Verdict:** do it, with these guards.

#### Fix 3. Make Match link the subscription so renewals follow

- **Why it's like this.** Match was designed for one-off payments. Renewals were never decided.
- **Risks:**
  - A wrong guess now follows every renewal.
  - Deleting the wrongly matched person cancels the real payer's subscription (see the second fact above).
  - The one-live-per-person index makes Match fail when the person already pays.
  - There's still no Undo.
- **Safe version.**
  - In one transaction, lock the subscription.
  - Link it only if it has no person, isn't cancelled, and the person has no live subscription. Otherwise match the payment alone and say so.
  - Record that this Match linked the subscription, so Undo (`unassign_payment`) can reverse both.
  - In the dialog, confirm in words: "Their yearly renewals will be linked to Ben Khan too."
- **Verdict:** do it, but only together with Undo. Not before.

#### Fix 4. Store the payer's email

- **Why it's like this.** The column was created up front and the UI already reads it (`src/app/admin/payments/load.ts:52,152`). It was staged on purpose, for Match suggestions.
- **Risks:**
  - It's new personal data. Admins only, which is fine.
  - The tombstone spec doesn't clear it (`BACKEND-NEEDED.md:76`).
  - PayPal's email can belong to someone else, so it must never link anything automatically.
- **Safe version.**
  - Only suggest a person from it, never link automatically.
  - Write it only on unlinked payments, from `GET subscription`'s `subscriber.email_address`. The sale has no email (unofficial).
  - If that call fails, don't fail the webhook over it.
  - Clear it when a person is deleted, and agree a retention period.
- **Verdict:** do it, with these guards. It has the lowest value, so it's the first to drop if time runs out.

#### A fifth fix the review found, more important than 3 and 4

**Never leave a subscription at PayPal that we have no row for.**
- If our insert fails after creating the subscription (`actions.ts:107-116`), cancel it at PayPal straight away.
- When we replace a pending row, cancel the old one at PayPal whatever its status, not only APPROVED (`actions.ts:223-233`).
- When `ACTIVATED` arrives for a row we cancelled, cancel it at PayPal (`BACKEND-NEEDED.md` section 17, item 2).

This closes case 1 at the source. For the gift it matters more: it's how a $50 subscription would end up with nobody on it.

**Order:** the fifth fix, then 1 and 2 together, then 3 with Undo, then 4.

---

## Part 2. Tier changes and PayPal

**Question: if an admin changes a tier, do they also have to change something in PayPal?**

**Today: nothing is connected, and that's a gap rather than a safety feature.**
- There's one hard-coded PayPal plan (`src/features/payments/config.ts:19`, `PAYPAL_PLAN_ID_INDIVIDUAL`). The old member area reads its price from PayPal (`queries.ts:19-41`).
- Tiers have no plan id, and subscriptions have no tier (`payments.sql:18`).
- `update_tier` changes the price in place (`supabase/migrations/20261117000000_membership_tiers.sql:84-95`), and `publish_join_page` calls it (`20261128000400_join_page.sql:118-140`).

So an admin can publish $30 while PayPal would charge $25. Nobody can pay through the join page yet, so no one has been charged wrongly. But the moment `startJoin` is built, every tier edit needs a PayPal step.

**The PayPal fact that decides it (documented).** Changing a plan's price in PayPal (`update-pricing-schemes`) changes it **for everyone already on that plan**, after a 10-day notice email. That breaks "a new price applies to new members only". So a price change must create a **new** plan and leave the old one for existing members. Never use the change-price call.

| Admin action | What must happen in PayPal | Automatic or by hand | If skipped |
|---|---|---|---|
| Add a tier | Create its plan, plus a gift plan at 2x | Automatic through the Plans API, or made in PayPal's dashboard with the ids pasted in | People can't join on it, or are charged the wrong plan |
| Change a price | Create a new plan pair at the new price, and stop offering the old pair to new members. Existing members stay on their plan | As above | The join page and PayPal disagree on the amount |
| Rename | Rename both plans in PayPal (PATCH name is allowed, documented) | Automatic | PayPal's approval page and receipts show the old name |
| Delete (archive) | Deactivate both plans so no new subscriptions start. What deactivating does to existing members' billing is **unknown**: test in the sandbox before relying on it | Automatic | A stale link can still start a subscription on a deleted tier |
| Reorder | Nothing | n/a | n/a |
| Change one member's tier | Switch their plan with `revise`. It applies from the next yearly charge, and PayPal-balance payers must approve or nothing changes (documented). Today it's disabled for PayPal payers in Edit person, which is correct | Automatic, with payer approval | Our records change but PayPal charges the old amount |

**Recommendation: automatic, inside Publish.**
- Before saving, the server creates any plans the new tier list needs. If PayPal fails, Publish fails with "Couldn't reach PayPal. Nothing was published", and any plans already made stay unused.
- Doing it by hand means an admin has to remember a PayPal step on every price change, with nobody to call after 2 Dec.
- Store plans in `tier_plans` (tier, price, gift or not, PayPal plan id, active), as `BACKEND-NEEDED.md` section 15 has it. The older `tiers.paypal_plan_id` idea in `payments-connections.md:157,224` is out of date.
- The Join page editor should tell admins what happens. Today its only note is "A new cost applies to new members only. People on a removed tier keep it" (`src/features/join-page/JoinPageEditor.tsx:423`). Wording to be agreed.

---

## Part 3. "Support gifted memberships" on the join page

### Recommendation

**Use a second yearly PayPal plan for each tier at exactly double the price, chosen on the server from the tier and the gift flag.**

For handoff, ship the checkbox UI and the backend contract, **fenced** so it can never charge a single price while showing a double one.

Why a second plan, rather than quantity 2 or a custom price per subscription:
- **The amount is capped by PayPal.** PayPal only ever charges the price on the plan. With nobody to fix bugs after 2 Dec, a bug on our server can't charge some other amount.
- **Its behaviour is documented.** Switching plans with `revise` is documented. What PayPal's approval page shows for quantity or a custom price, and whether a custom price can be changed later, is not.
- **The argument for the alternatives** is fewer plans to keep in step on a price change. That cost goes away when plans are created automatically (Part 2).

### What ships at handoff, and the fence

The checkbox is safe only while the Pay button behind it can't charge the wrong amount.

- **Front end.** Add the checkbox and the gift line in the summary on Justin's join page. It ships behind a flag (`giftEnabled`) that is off on any real page until gift plans exist.
- **The contract for the backend engineer**, added to `BACKEND-NEEDED.md` sections 8 and 17:
  - `startJoin` takes `gift: boolean`.
  - If `gift` is true and the tier has no active gift plan at exactly 2x, refuse with an error. **Never fall back to the single plan.**
  - The thank-you page and welcome email read the amount from our stored subscription, not from the form.
- **Before the flag is turned on:**
  - gift plans exist for every offered tier
  - a check confirms each tier has both plans at exactly 1x and 2x
  - the webhook's amount check (below) is live

### The server decides the amount

- **The form sends** the tier id, `gift` and the join page's `published_at`. That last one is a staleness check only. It never sends an amount or a plan id.
- **`startJoin` decides:**
  - It refuses if `published_at` isn't the current one. The tier may have been repriced since the page loaded, so it reloads the page with the new price rather than charge an amount the person didn't see.
  - It picks the active plan for (tier, price, gift).
  - It saves the pending row with `tier_id`, `gifts_membership`, `price_cad` (their own share) and `expected_amount_cents`.
- **PayPal-Request-Id** must be one id per join attempt, made from the person, tier and gift choice. Today it's random on every call (`paypal.ts:139`), which doesn't stop a double submit. And it must not be reused after the person changes the checkbox, or PayPal replays the old subscription.
- **On every sale, check the amount against our row.**
  - The sale has no `plan_id` (`webhook.ts:166-172`). So compare `amount.total` and the currency with `expected_amount_cents` on our row, before writing anything.
  - On a mismatch: record the money as it came in, as one row, unsplit, and flag it.
  - There's no admin notification for this yet, and nobody can build one after 2 Dec, so for launch it shows under the existing "Not linked to a person" filter. Never guess a split.

### Data model: use the design Payments is already built on

The Payments page already expects gifts as their own rows:
- `PaymentKind` includes `gift` (`src/app/admin/payments/data.ts:65`)
- `splitFee` exists (`data.ts:187`)
- so does `giftedRaised` (`data.ts:595`)
- the planned backend is in `BACKEND-NEEDED.md` section 6, item 11, and `payments-connections.md:390`

So:
- **On `subscriptions`:** `gifts_membership`, `price_cad` and `expected_amount_cents`.
- **The sale becomes two `payments` rows** with the same PayPal transaction id: `payment` (own share, with their tier) and `gift` (no tier). The unique key moves to (`paypal_transaction_id`, `kind`). Both rows are written in one database call, so a retry can't leave half.
- **The fee splits in proportion,** to the cent, as `splitFee` already does.
- **Refunds and chargebacks split the same way.** `moneyBack` must find the sale by transaction id plus kind (`webhook.ts:230-239`).
- **Remove the front-end fallback** that treats a charge of exactly twice the price as a gift (`data.ts:128-135`). Use the stored flag only.
- **Tax receipts:** flag for SDC finance. Memberships with benefits generally can't be receipted. The gift share might be, only if SDC is a registered charity. Until finance answers, the copy avoids "donation" and "tax-deductible".

### Edge cases

- **Resubscribe before `cancel_at`** (#91): this reactivates the paused subscription with no PayPal page (`actions.ts:80-86`), so it keeps its old plan, gift included. The page must say what they'll pay ("You'll keep paying $50 a year, including your gift") instead of showing a fresh unticked choice.
- **Rejoin after `cancel_at`:** a new subscription, and the checkbox starts unticked.
- **Already a member on the join page:** a neutral message. Never say whether the email is known (`BACKEND-NEEDED.md` section 8).
- **Turning the gift on or off for a paying member:** cut from launch.
  - `revise` takes effect only from the next yearly charge.
  - PayPal-balance payers must approve it, or nothing changes.
  - For now: cancel and rejoin.
- **Tier repriced while gifters exist:** they keep their plan and amounts. The new pair is for new joiners only.
- **Tier deleted:** gifters keep paying on their plans. The pair is deactivated for new joiners.
- **Cash and e-transfer:** Record payment gets "Includes a gift" with the tier's amount (`record_manual_payment` already plans `p_gift`).
- **Chargeback:** PayPal reverses the whole charge, so both rows get a negative entry. What happens to the membership is SDC's call.
- **Abandoned checkout:** no money and no gift row. The fifth fix in Part 1 cancels the left-over subscription at PayPal.
- **Double click:**
  - the kit `SubmitButton` disables itself
  - the one-live-per-person index blocks a second row
  - the per-attempt request id stops PayPal acting twice
- **Rounding:** prices are whole dollars, so 2x is exact. Keep cents as integers.

### UX

The total already lives in one place: `OrderSummary`, in the right column (`JoinPage.tsx:408-432`, with `aria-live="polite"`). Extend it rather than add a second summary:

```
Member, 1 year          $25
Gifted memberships      $25
Total (CAD)             $50
Renews every year
```

- **The checkbox.** It sits under the tier select: kit `Checkbox` with its label inline, not inside `Field` (`docs/components/Field.md:7`). The label is "Support gifted memberships". Under it, a hint tied with `aria-describedby`: "Adds $25 a year, so you pay $50 a year". Before a tier is chosen, the hint reads "Doubles what you pay each year".
- **The info icon.** A separate icon `Button` with `aria-label="About gifted memberships"` and a kit `Tooltip`, which opens on keyboard focus and on tap (`docs/components/Tooltip.md:35`). It goes outside the label, so tapping it doesn't tick the box. Suggested text: "Your extra amount goes into a fund that pays for memberships for people who can't afford one."
- **The button** keeps its current form, "Pay $50 with PayPal" (`JoinPage.tsx:650`).
- **The summary box** gets a role (`role="status"`), because an `aria-label` on a plain `div` isn't reliable. Keep one live region, so a change is announced once.
- **No dark patterns:**
  - Unticked by default, including after going back from PayPal and when restored from `sessionStorage` (`checkout.ts`).
  - No pre-ticking and no guilt copy.
  - "Renews every year" sits beside the total.
- **At 360px** the amounts stay right-aligned and the labels wrap.

### Security

- **Amount tampering:** the browser chooses only a tier and yes or no. The server picks the plan, PayPal caps the amount, and the webhook checks it.
- **Signatures:** every webhook is verified with PayPal before anything is trusted (`src/app/api/webhooks/paypal/route.ts:29-37`).
  - PayPal's simulator events can't be verified this way (documented), so don't loosen verification to make them pass.
  - PayPal documents no replay protection beyond the signed time, so also reject events whose transmission time is far off.
- **Replays and idempotency:** events are skipped once processed (`route.ts:45-61`). Both gift rows are written in one call.
  - `PAYMENT.FAILED` still counts a replay twice (`BACKEND-NEEDED.md` section 17, item 10).
- **`custom_id` isn't proof:** see Part 1.
- **Least privilege:** use a dedicated PayPal app for Potluck, with separate sandbox and live credentials, kept server-side only. PayPal documents no way to limit an app to subscriptions only. Check the app's feature boxes in the dashboard and switch off what isn't used.
- **Logs without personal data:** today failures log PayPal's response body (`src/features/payments/actions.ts:374`, `webhook.ts:127`), which can contain names or emails. Log the status, PayPal's `debug_id` and our ids instead.
  - `paypal_events.payload` keeps payer details. It's readable with the secret key only, which is fine, but it needs a retention period.
- **Rate limits:** `startJoin` is public. Limit it per IP and per email.

### Rollout

- **Front end, at handoff (about 1 day):**
  - the checkbox, hint and tooltip
  - the gift line in `OrderSummary`
  - the button amount
  - all behind `giftEnabled`, off on real pages
- **Docs, at handoff:** this contract added to `BACKEND-NEEDED.md` sections 6, 8 and 17.
- **Backend, after handoff, by the backend engineer (about 3 to 5 days, on top of the join flow):**
  - plan pairs created on Publish
  - `startJoin` with `gift`
  - the subscription columns
  - the amount check
  - the two-row split
  - Record payment with a gift

**Sandbox testing.** Be careful with what PayPal doesn't document:
- There's no documented way to speed up a yearly renewal. Test renewals by replaying a recorded sale event, and test the first charge for real.
- Opening a dispute in the sandbox is undocumented. Try it, and fall back to a replayed reversal event.
- Check that PayPal's approval page and receipt show $50 and the plan name.
- Check what deactivating a plan does to someone already on it.
- Try tampering with the form, a double click, an abandoned checkout, and resubscribing before `cancel_at`.

### Open questions

For the PM:
1. Create PayPal plans automatically on Publish (recommended) or by hand?
2. The wording in the Join page editor about prices and PayPal.
3. The checkbox and tooltip copy.
4. On an amount mismatch, give the membership anyway, or hold it for an admin?

For SDC finance:
5. Is the gift money a separate fund, and does finance need a regular gift total?
6. Registered charity and receipts for the gift share?
7. Can cash payers give a gift? Can someone give a gift without a membership?
8. What happens to the membership after a chargeback?
9. Who has access to SDC's PayPal account, and does it sell anything other than memberships?
10. How long should PayPal event records (with payer details) be kept?

### Side notes

- `src/app/design/membership/checkout.ts:5-11` describes a one-time PayPal order. The backend uses yearly subscriptions.
- The 27 Nov meeting notes say an unlinked payment "couldn't match by email". Matching never uses email (Part 1).
