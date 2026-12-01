# Payments (/admin/payments): launch gaps

The page is the design screen in `src/app/admin/payments/`. With `NEXT_PUBLIC_DEMO_DATA=1` it runs on demo data and
the State lab, as before. Otherwise `page.tsx` calls `requireAdmin()` and `loadPayments()` (`load.ts`), maps the
real rows into the design's `PaymentsData` and sets `data.live`. Everything the backend can't answer is hidden when
`data.live` is set.

## Wired

**Reads** (`load.ts`, server, the admin's own Supabase session so RLS applies):

- `tiers`: id, name, price_cad, position, archived_at. Offered tiers by `position`, then deleted (archived) tiers.
- `payments`: every row, paged 1,000 at a time with `.range()`, oldest first. Amount = `amount_cents`, fee =
  `fee_cents`, day and time in America/Toronto, PayPal ID = `paypal_transaction_id`, kind payment / refund / reversal.
- `subscriptions` with `people!person_id(full_name, email)`, paged. Each person's live subscription wins, else the
  newest. Status, `created_at`, `cancelled_at`, `next_billing_at`.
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
- **Transactions**: search, Type (Membership, Refund, Chargeback) and Status (Linked to a person, Not linked to a person; `status=matched|unmatched` in the URL) filters, paging,
  the details sheet (paid, PayPal fee, earned, person link to `/admin/people?person=<id>`, email, real PayPal ID).
- **Match** an unmatched payment: `matchPayment` in `actions.ts` calls `assign_payment(p_payment_id, p_person_id)`.
  The list offers members only. Errors: "not a member" shows the design's "{name} isn't a member any more";
  "already assigned" refreshes the page and shows the failed note; 42501 shows the signed-out note.
- **Download spreadsheet**: built in the browser from the loaded rows, real time, PayPal ID and currency.
- **Tiers tab**: list, Add (`add_tier`), Edit (`update_tier`), Delete (`archive_tier`), drag/keyboard reorder
  (`reorder_tiers`), through `addTierAction`, `updateTierAction`, `archiveTierAction`, `reorderTiersAction` in
  `actions.ts`. `name_taken` shows on the Name field and `not_found` shows "Someone deleted {tier} while you were
  editing". Delete and reorder update the screen first. A failed delete puts the tier back with a toast; a failed
  reorder shows a toast and reloads the saved order (`router.refresh()`), so a later reorder that did save is kept.
  "N paying" per tier shows when the range runs to today.
- **States**: `loading.tsx` skeleton. If payments or people fail, the whole page shows "Couldn't load payments" with
  Try again (`router.refresh()`). If tiers fail, only the Tiers tab shows "Couldn't load tiers" with Try again. No
  payments at all: Overview and Transactions show "No payments yet", the period and download are hidden, and the
  Tiers tab still works (admins set up the seeded tiers before anyone pays). Empty range and filtered-to-nothing use the design's empty states.

## Backend fixes, most urgent first

These are bugs in the backend, not missing features. The page can't work around them.

1. **Deleting a person with a `pending` subscription leaves PayPal billing them.** `cancelMemberSubscription` in
   `src/features/payments/actions.ts` (around line 163) skips the PayPal cancel when the subscription is `pending`
   and `end_paid_membership` marks it cancelled locally. If the person then approves in PayPal, `ACTIVATED` is
   ignored for a cancelled row (`webhook.ts` `subscriptionActivated`, around line 79), so PayPal keeps charging a
   deleted person. Fix: cancel at PayPal for `pending` too, and treat PayPal's "already cancelled" answers (404 and
   422) as success, so a retry after a partial failure (PayPal cancelled, local save failed) isn't stuck.
2. **The PayPal fee is never back-filled.** `saleCompleted` in `src/features/payments/webhook.ts` (around line 176)
   upserts with `ignoreDuplicates: true`, so when PayPal sends the sale again with `transaction_fee`, the stored
   `fee_cents` stays null. That sale's ranges show Raised as a dash for good. Fix: on conflict, set `fee_cents` when
   it is null and the new event has one (an update after the insert, or a real upsert on that column only).

## Needs backend

Each is hidden in production and still works on demo data.

1. **Tier on each payment** (`payments.tier_id`, set by the webhook from the subscription's tier and by
   `assign_payment` from the member's tier, copied onto refunds and reversals). Unlocks the Earned by tier card
   (`Chart.tsx` `TierEarnedCard`, hidden in `PaymentsPage.tsx` `Overview`), the Transactions Tier column and Tier
   filter (`parts.tsx` `Transactions`), the Tier column in the spreadsheet (`parts.tsx` `spreadsheet`), "$N earned"
   on each tier card and the two "not in a tier" lines (`Tiers.tsx`): "$N earned from payments recorded without a
   tier" (linked to a person, no tier: today a manual payment) and "$N earned from payments not linked to a person
   yet" (payer email not on file). Earned by tier lists the tiers in their own order, then Gifted memberships, No tier,
   Not linked to a person. To connect: set `tierId` in `load.ts` and drop the
   `data.live` checks.
2. **Paying members by tier on a past date.** `end_paid_membership` deletes the membership, so a cancelled member's
   tier is lost. Needs the tier kept on the subscription (`subscriptions.tier_id`). Until then "N paying" on a tier
   card shows only for a range that runs to today (`Tiers.tsx` `showPaying`).
3. **Signup link per person** (`people.signup_link_id` or similar, kept if the link is deleted). Unlocks Raised by
   signup link (`Chart.tsx` `SourcesCard`, drawn when `data.sources` isn't empty) and the spreadsheet's Signup link
   column. `signup_link_events` (kind `join`, `person_id`) could be used, but it cascades away when a link is deleted,
   so totals would move. To connect: fill `sources` and each person's `sourceId` in `load.ts`.
4. **Gifted memberships** (`subscriptions.gifts_membership` plus line items, see `payments-insights.md`). Unlocks the
   Gifted memberships card (`parts.tsx` `Figures`, a dollar amount: what SDC kept from gift rows in the range, since
   gifts go into one pot, not to a person) and the Gifted type filter.
5. **Declined cards as rows** (`payments.kind = 'declined'`, one row per failed attempt, from
   `BILLING.SUBSCRIPTION.PAYMENT.FAILED` and `PAYMENT.SALE.DENIED`). Unlocks the Declined type filter.
6. **`unassign_payment(p_payment_id uuid)`**, admins only, sets `person_id` back to null. Unlocks Undo (toast and
   Ctrl+Z) after Match. Today the match toast has no Undo.
7. **`unarchive_tier(p_tier_id uuid)`**, admins only, clears `archived_at` and keeps `position`. Unlocks Undo after
   Delete, Restore in a deleted tier's menu and "Restore and save" in Edit. Deleted tiers have no menu in production.
8. **Edit a deleted tier.** `update_tier` only updates tiers still offered (`archived_at is null`), so Edit is hidden
   on deleted tiers.
9. **Payer email** (`payments.payer_email`). The webhook never writes it, so unmatched rows say "No email from
   PayPal", the Email row in the details sheet is left out, and Match offers no suggested payers (only "Who paid?").
   Fill it from the sale (`payer.payer_info.email` or the subscription's subscriber email).
10. **Each subscription's own amount** (`subscriptions.price_cad`). Match suggestions and Expected use the member's
    tier price today, which is not what PayPal charges (tiers and PayPal plans aren't connected).
11. **PayPal status and `complete_through`** (`paypal_status` ok / behind / not_set_up, from `paypal_events.error`
    and `isPayPalConfigured()`). Unlocks the "PayPal is behind" / "PayPal isn't set up" notices and "Up to Nov 18" on
    numbers (`states.tsx` `PageNotices`). Hidden: the design's cutoff date is made up from today on demo data.
12. **Edit a manual payment's tier and amount** (details sheet). Demo data only today: `PaymentsPage.tsx` passes
    `onEdit` to `PaymentSheet` only when `data.live` is unset, so on real data the sheet stays read-only. A payment an
    admin recorded (cash, cheque or e-transfer) shows Tier and Amount fields; picking a tier fills in its yearly price, which
    the admin can still change; Save is optimistic and rolls back with a toast on failure. A PayPal payment shows both
    read-only: "Paid through PayPal, so it can't be edited here." Needs:
    - `payments.method` (`online` / `cash` / `cheque` / `etransfer`) and `payments.tier_id`, read into `Payment.method` and
      `Payment.tierId` in `load.ts`. Until `method` is read, every real row counts as PayPal (they all have a
      `paypal_transaction_id`). Transactions' "Paid by" filter (`?method=`) and the spreadsheet's "Paid by" column
      are hidden on real data until then (`url.ts`, `spreadsheet` in `parts.tsx`).
    - `update_payment(p_payment_id uuid, p_tier_id uuid, p_amount_cents integer, p_paid_on date, p_method text)
      returns text`: `'updated' | 'not_found' | 'not_manual' | 'invalid'`. Admins only (`is_admin()`, security definer,
      42501 otherwise). Refuses a PayPal payment (`method = 'online'` or `paypal_transaction_id is not null`) with
      `'not_manual'`. `p_amount_cents > 0`; `p_tier_id` may be null (no tier) and must be a tier that exists;
      `p_paid_on` not after today (America/Toronto); `p_method` is `cash`, `cheque` or `etransfer`. Writes an activity row
      (`member_events` kind `payment_edited`, or an audit row) with the admin, the payment and the old and new tier
      and amount. This replaces the `update_payment` in [people.md](./people.md) (same RPC, which also took `p_note`;
      keep `p_note` optional if People's Edit payment needs it).
    - To connect: a server action `updatePayment` in `src/app/admin/payments/actions.ts`, then pass `onEdit` on real
      data too, calling it after the optimistic update and rolling back when it doesn't answer `'updated'`.
13. **Server-side totals.** The page loads every payment into the browser and computes totals there. That is fine
    for the first years (a few thousand people, one payment each a year), but past ~20,000 payments it needs the RPCs in
    `payments-insights.md` ("What loads when"): numbers per range, totals per bucket, paged transactions, and a
    spreadsheet built on the server.

## Wiring to check

- **Currency.** Rows not in CAD are left out of the page (logged as `[payments] left out N payments not in CAD`).
  The only PayPal plan is CAD, so there should be none. If there are, they need converting or their own totals.
- **Refund and chargeback fees.** The webhook stores no fee on refunds or reversals (`webhook.ts` `moneyBack`, around
  line 230), so the page counts their fee as 0: SDC loses the full refunded amount and PayPal's original fee isn't
  returned. A chargeback fee from PayPal isn't recorded anywhere.
- **Sandbox and live rows** share the `payments` table with no environment column; sandbox rows in a production
  database would count as real money.
- **A deleted person's payments** read "Deleted person": no link to People, no email, counted as Matched, never
  offered for Match, in the table, the details sheet and the spreadsheet. The page shows this for any payment whose
  `person_id` is set but whose person can't be loaded. Payments stay when a person is deleted, because they happened.
  Today Delete (`remove_member`) only drops the membership, so the person still loads under their name. People's
  launch blocker `delete_people` (people.md, "Needs backend") anonymises the `people` row and sets
  `people.deleted_at`, keeping `payments.person_id` set (never null on delete: a null `person_id` reads
  "Not linked to a person"). Once that column exists, `load.ts` should select `deleted_at` on its `people` reads (the joins on
  `subscriptions` and `memberships` and the by-id read) and leave those rows out of its name map, so they read
  "Deleted person".
- **When paying starts.** Paying members counts from a subscription's first payment; a subscription cancelled before
  it ever paid never counts. Someone who cancelled and subscribed again is counted from the newer subscription only,
  so past-date counts can be slightly low for them.
- **Tier price "a year".** `tiers.price_cad` has no billing period; the design writes it as "$X a year" (annual
  membership, 27 Nov). The PayPal Plan for each tier must bill every 12 months to match.
- **Old tier actions.** `src/features/tiers/actions.ts` revalidates `/admin/settings`, not `/admin/payments`; this page
  uses its own actions in `src/app/admin/payments/actions.ts`. `src/features/tiers/TiersSection.tsx` isn't imported
  anywhere now.
- `src/features/payments/queries.ts` `listMemberPayments` and `listUnmatchedPayments` are no longer used (the old
  built page, `src/features/payments/PaymentsPage.tsx`, was deleted). `paidThisYearCents` in `listMemberPayments`
  (around line 140) adds payments in any currency and is gross, not net.

## Migrations this section needs

- `20261124000100_payments.sql` (`subscriptions`, `payments`, `paypal_events`, `assign_payment`).
- `20261117000000_membership_tiers.sql` (`tiers`, `memberships.tier_id`, tier RPCs).
- None of the migrations missing from sdc-dev (tag colors, split automatic email, admin notifications, referral
  names) are used here.

## Copy to confirm

- "Not linked to a person" (Status filter, Earned by tier row, Raised by signup link row, spreadsheet Name), "Not
  linked" (the short status beside a payer email) and "No tier" (Tier column, details sheet, spreadsheet).
- Tiers tab footnotes: "$N earned from payments recorded without a tier" and "$N earned from payments not linked to
  a person yet".
- "Active members" (was "Paying members") and "raised in the last 12 months".

- Match, when another admin matched the payment first: shows the design's failed note, "Couldn't match the payment.
  Your changes are still here", then refreshes. The design's own version ("Another admin matched this payment to
  {name}" with Use their version / Keep my version) needs the other person's name back from `assign_payment`, and
  "Keep my version" needs `unassign_payment`.
- Match dialog with no payer email: the description is just the date ("Nov 14, 2026") instead of "From {email} on
  {date}".
- Reorder that fails to save: toast "Couldn't save the changes" (no design string for this).
- The match toast "Matched $25 to {name}" and the delete toast "Deleted {tier}" have no Undo in production.
- Editing a manual payment (demo data only): fields "Tier", "Amount"; "Paid by" row (People's "Cash",
  "Cheque", "E-transfer"); buttons "Cancel", "Save changes"; the PayPal reason "Paid through PayPal, so it can't be edited
  here."; toasts "Changed payment to {tier}, {amount}" (Undo: "Changed payment back to {tier}, {amount}") and
  "Couldn't save the payment. Try again"; the amount error is People's "Enter an amount, for example 25".
