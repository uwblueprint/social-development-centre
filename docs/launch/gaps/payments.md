# Payments (/admin/payments): launch gaps

The page is the design screen in `src/app/admin/payments/`. With `NEXT_PUBLIC_DEMO_DATA=1` it runs on demo data and
the State lab, as before. Otherwise `page.tsx` calls `requireAdmin()` and `loadPayments()` (`load.ts`), maps the
real rows into the design's `PaymentsData` and sets `data.live`. Everything the backend can't answer is hidden when
`data.live` is set. Tiers are edited on the Join page ([join-page.md](./join-page.md)); `/admin/payments?tab=tiers`
redirects there.

## Wired

**Reads** (`load.ts`, server, the admin's own Supabase session so RLS applies):

- `tiers`: id, name, price_cad, position, archived_at. Offered tiers by `position`, then deleted (archived) tiers.
- `payments`: every row, paged 1,000 at a time with `.range()`, oldest first. Amount = `amount_cents`, fee =
  `fee_cents`, day and time in America/Toronto, PayPal ID = `paypal_transaction_id`, kind payment / refund / reversal.
- `subscriptions` with `people!person_id(full_name, email)`, paged. Each person's live subscription wins, else the
  newest. Status, `created_at`, `cancelled_at`, `next_billing_at`. An old `cancelling` row counts as cancelled
  (nothing creates one since #104).
- `memberships` with `people!person_id(full_name, email)`, paged: who is a member (for Match) and their `tier_id`.
- `people` by id, in chunks of 200, only for payers who are neither members nor subscribers.

**What the page shows from them:**

- **Raised** (and its change): sum of `amount - fee` in the range, refunds and chargebacks netted out. A range that
  holds a sale with `fee_cents` null shows the design's dash: "PayPal hasn't sent the fee for N payments yet". Other
  ranges are unaffected, and the spreadsheets leave that fee and net cell empty. Until the webhook back-fills the fee
  (below), the dash stays for that sale's ranges.
- **Default range**: the last 12 months (from the first payment if that's later). Membership is one yearly payment, so
  "this month" would often be nearly empty; 12 months holds one payment from everyone paying. Left out of the URL.
- **Active members** (and its change): people whose chosen subscription is active or payment_problem today. For a
  past date: started paying (the subscription's first payment) on or before it and not cancelled by then.
- **Earned** chart, grouped so it never has more than about a dozen periods: one month = weeks (days 1–7, 8–14 …),
  up to a year = months, up to three years = quarters, longer or all time = years. Three layouts behind `?chart=a|b|c`
  (columns, the default; line; bar list) in `SeriesChart.tsx`, for the PM to choose. With its spreadsheet download.
- **Transactions**: search, Type (Membership, Refund, Chargeback) and Status (Linked to a person, Not linked to a
  person; `status=matched|unmatched` in the URL) filters, paging, the details sheet (paid, PayPal fee, earned, person
  link to `/admin/people?person=<id>`, email, real PayPal ID).
- **Match** an unmatched payment: `matchPayment` in `actions.ts` calls `assign_payment(p_payment_id, p_person_id)`.
  The list offers members only. Errors: "not a member" shows the design's "{name} isn't a member any more";
  "already assigned" refreshes the page and shows the failed note; 42501 shows the signed-out note.
- **Download spreadsheet**: built in the browser from the loaded rows, real time, PayPal ID and currency.
- **States**: `loading.tsx` skeleton. If payments or people fail, the whole page shows "Couldn't load payments" with
  Try again (`router.refresh()`). No payments at all: Overview and Transactions show "No payments yet", and the
  period and download are hidden. Empty range and filtered-to-nothing use the design's empty states.

## Backend fix

**The PayPal fee is never back-filled.** `saleCompleted` in `src/features/payments/webhook.ts` upserts with
`ignoreDuplicates: true`, so when PayPal sends the sale again with `transaction_fee`, the stored `fee_cents` stays
null. That sale's ranges show Raised as a dash for good. Fix: [backend-needed.md](../backend-needed.md), section 17,
item 4.

Fixed in #104: deleting or cancelling someone whose PayPal subscription is still `pending` now cancels it at PayPal,
and "already cancelled" (404, 422) counts as done.

## Needs backend

Each is hidden in production and still works on demo data. The backend spec for each is in
[backend-needed.md](../backend-needed.md), section 6.

1. **Tier on each payment** (`payments.tier_id`, set by the webhook from `subscriptions.tier_id`, which joins set
   since #106, and by `assign_payment` from the member's tier, copied onto refunds and reversals). Unlocks the Earned
   by tier card (`TierEarnedCard` in `Chart.tsx`, hidden by `showTiers` in `PaymentsPage.tsx`), the Transactions
   Tier column and Tier filter, and the Tier column in the spreadsheet (`data.live` checks in `parts.tsx`). Earned by
   tier lists the tiers in their own order, then Gifted memberships, No tier (linked to a person, no tier, e.g. a
   manual payment), Not linked to a person. To connect: set
   `tierId` in `load.ts` and drop the `data.live` checks.
2. **Signup link per person.** Unlocks Raised by signup link (`SourcesCard` in `Chart.tsx`, drawn when `data.sources`
   isn't empty) and the spreadsheet's Signup link column. Since #106 `complete_join` records the person on the
   link's `join` event (`signup_link_events.person_id`), and links can't be deleted, so it can be read from there. To
   connect: fill `sources` and each person's `sourceId` in `load.ts`.
3. **Gifted memberships.** Unlocks the Gifted memberships card (`Figures` in `parts.tsx`, a dollar amount: what SDC
   kept from gift rows in the range, since gifts go into one pot, not to a person) and the Gifted type filter. Spec:
   [gifted-memberships.md](./gifted-memberships.md).
4. **Declined cards as rows** (`payments.kind = 'declined'`, one row per failed attempt, from
   `BILLING.SUBSCRIPTION.PAYMENT.FAILED` and `PAYMENT.SALE.DENIED`). Unlocks the Declined type filter.
5. **`unassign_payment(p_payment_id uuid)`**, admins only, sets `person_id` back to null. Unlocks Undo (toast and
   Ctrl+Z) after Match. Today the match toast has no Undo.
6. **Payer email** (`payments.payer_email`). The webhook never writes it, so unmatched rows say "No email from
   PayPal", the Email row in the details sheet is left out, and Match offers no suggested payers (only "Who paid?").
7. **Each subscription's own amount.** Match suggestions use the member's tier price today. Since #106 a joiner's
   real price is `tier_plans.price_cad` for their subscription's `paypal_plan_id`.
8. **PayPal status and `complete_through`** (`paypal_status` ok / behind / not_set_up, from `paypal_events.error`
   and `isPayPalConfigured()`). Unlocks the "PayPal is behind" / "PayPal isn't set up" notices and "Up to Nov 18" on
   numbers (`PageNotices` in `states.tsx`). Hidden: the design's cutoff date is made up from today on demo data.
9. **Edit a manual payment's tier and amount** (details sheet). Demo data only today: `PaymentsPage.tsx` passes
   `onEdit` to `PaymentSheet` only when `data.live` is unset, so on real data the sheet stays read-only. A payment an
   admin recorded (cash, cheque or e-transfer) shows Tier and Amount fields; picking a tier fills in its yearly price,
   which the admin can still change; Save is optimistic and rolls back with a toast on failure. A PayPal payment
   shows both read-only: "Paid through PayPal, so it can't be edited here." Needs `payments.method` and
   `payments.tier_id` read into `Payment.method` and `Payment.tierId` in `load.ts`. Until `method` is read, every real
   row counts as PayPal, and Transactions' "Paid by" filter (`?method=`) and the spreadsheet's "Paid by" column are
   hidden on real data (`url.ts`, `parts.tsx`). Then `update_payment` (one signature for People and Payments:
   backend-needed.md, section 6, item 15) behind a server action `updatePayment` in
   `src/app/admin/payments/actions.ts`, and pass `onEdit` on real data too.
10. **Server-side totals.** The page loads every payment into the browser and computes totals there. That is fine
    for the first years (a few thousand people, one payment each a year), but past ~20,000 payments it needs the RPCs
    in `docs/backend/payments-insights.md` ("What loads when").

## Wiring to check

- **Currency.** Rows not in CAD are left out of the page (logged as `[payments] left out N payments not in CAD`).
  The plans the join flow makes are CAD, so there should be none. If there are, they need converting or their own
  totals.
- **Refund and chargeback fees.** The webhook stores no fee on refunds or reversals (`moneyBack` in `webhook.ts`), so
  the page counts their fee as 0: SDC loses the full refunded amount and PayPal's original fee isn't returned. A
  chargeback fee from PayPal isn't recorded anywhere.
- **Sandbox and live rows** share the `payments` table with no environment column; sandbox rows in a production
  database would count as real money.
- **A deleted person's payments** read "Deleted person": no link to People, no email, counted as Matched, never
  offered for Match, in the table, the details sheet and the spreadsheet. The page shows this for any payment whose
  `person_id` is set but whose person can't be loaded. Today Delete (`remove_member`) only drops the membership, so
  the person still loads under their name. Once `people.deleted_at` exists (`delete_people`, [people.md](./people.md)),
  `load.ts` should select it on its `people` reads (the joins on `subscriptions` and `memberships` and the by-id read)
  and leave those rows out of its name map. Never null `person_id` on delete: a null `person_id` reads "Not linked
  to a person".
- **When paying starts.** Active members counts from a subscription's first payment; a subscription cancelled before
  it ever paid never counts. Someone who cancelled and joined again is counted from the newer subscription only, so
  past-date counts can be slightly low for them.
- **Tier price "a year".** `tiers.price_cad` has no billing period; the design writes it as "$X a year" (annual
  membership, 27 Nov). The join flow's plans bill every 12 months.
- **Old tier code.** `src/features/tiers/actions.ts` and `src/features/tiers/TiersSection.tsx` aren't used now.
- `src/features/payments/queries.ts` `listMemberPayments` and `listUnmatchedPayments` are no longer used.

## Migrations this section needs

- `20261124000100_payments.sql` (`subscriptions`, `payments`, `paypal_events`, `assign_payment`).
- `20261117000000_membership_tiers.sql` (`tiers`, `memberships.tier_id`).

## Copy to confirm

- "Not linked to a person" (Status filter, Earned by tier row, Raised by signup link row, spreadsheet Name), "Not
  linked" (the short status beside a payer email) and "No tier" (Tier column, details sheet, spreadsheet).
- "Active members" (was "Paying members") and "raised in the last 12 months".
- Match, when another admin matched the payment first: shows the design's failed note, "Couldn't match the payment.
  Your changes are still here", then refreshes. The design's own version ("Another admin matched this payment to
  {name}" with Use their version / Keep my version) needs the other person's name back from `assign_payment`, and
  "Keep my version" needs `unassign_payment`.
- Match dialog with no payer email: the description is just the date ("Nov 14, 2026") instead of "From {email} on
  {date}".
- The match toast "Matched $25 to {name}" has no Undo in production.
- Editing a manual payment (demo data only): fields "Tier", "Amount"; "Paid by" row ("Cash", "Cheque",
  "E-transfer"); buttons "Cancel", "Save changes"; the PayPal reason "Paid through PayPal, so it can't be edited
  here."; toasts "Changed payment to {tier}, {amount}" (Undo: "Changed payment back to {tier}, {amount}") and
  "Couldn't save the payment. Try again"; the amount error is People's "Enter an amount, for example 25".
