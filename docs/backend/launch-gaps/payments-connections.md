# Payments and tiers: how they connect to the rest of Potluck

Payments today is an island. PayPal writes `subscriptions` and `payments`, admins edit `tiers`, and almost nothing else in the product reads or writes either. This file lists every place they must connect, and every edge case, against the 27 Nov client decisions ([client-meeting-2026-11-27-implications.md](../../product/client-meeting-2026-11-27-implications.md)):

- Membership is one annual payment that auto-renews 12 months after joining. The renewal reminder goes out about a month before.
- No refunds. Cancelling takes effect immediately and stops the renewal.
- There's no upgrade flow. To move up a tier, someone cancels and joins again; that's rare and fine. People can drop down a tier.
- Rejoining restarts the 12 months, with no pro-rating.

**Who builds it:**
- **Frontend:** UI on demo data, hidden in production until its backend exists.
- **Backend:** tables, RPCs and the webhook. The spec is given here or in the linked section file.

**Priority:**
- **Before:** before the Wed 2 Dec handoff.
- **After:** the backlog the backend engineer inherits.

Paths are relative to the repo root. Line numbers are as of 27 Nov.

## The model it all hangs on

Three facts are missing from the data. Most edge cases below come back to them.

1. **A membership's term.** `memberships.ends_at` exists, defaulting to the join date plus 12 months (`20261028000000_membership_ends.sql`), but nothing moves it:
   - The webhook never sets it from `subscriptions.next_billing_at`.
   - `end_paid_membership` never sets it to today.
   - Manual payments don't exist yet.

   **Spec:**
   - `ends_at` = the latest paid-through date.
   - PayPal: set it from `next_billing_at` on `ACTIVATED` and on every `PAYMENT.SALE.COMPLETED`.
   - Manual payment: max(`ends_at`, payment date) plus 12 months.
   - Cancel: today.
2. **A payment's tier and method.**
   - Add `payments.tier_id uuid references tiers(id)` (nullable; never cascade). Also add `payments.method text check (method in ('paypal','cash','etransfer','cheque','other')) default 'paypal'` and `payments.note text`.
   - The webhook copies `tier_id` from the subscription. `assign_payment` copies it from the member. Refunds and reversals copy it from the sale they undo.
   - Without this, Earned by tier, the Tier column and filter, and "earned" on tier cards stay hidden in production ([payments.md](./payments.md) "Needs backend" 1).
3. **A subscription's tier and amount.**
   - Add `subscriptions.tier_id` and `subscriptions.price_cad`, set when the subscription starts.
   - The tier then survives a cancel (`end_paid_membership` deletes the membership row, and its `tier_id` with it).
   - The amount is what PayPal actually charges, not the tier's current price.

## Connections

### People

**Today:**
- The person panel (`src/app/admin/people/real.ts:40-61`) shows lifetime contribution and a payment list with every row marked "Online".
- It shows no tier, no next payment, no subscription status, no `ends_at` and no signup link.
- Record and edit payment are demo only (`MemberDirectory.tsx:2950-2952`).
- The demo copy still reads "Memberships renew on their own, so there is no end date" (`src/app/design/member-directory/data.ts:89`).

**Should be:**
- Tier.
- "Renews {date}" (PayPal) or "Ends {date}" (manual or cancelled), from `ends_at`.
- Payment status: active, declined, stopped.
- Payment method on each row.
- Record payment with a Tier field.
- A payment links to Payments' details (`/admin/payments?tab=transactions&payment=<id>`).
- Payments already links each payer to `/admin/people?person=<id>`.

**Build:**
- Frontend (People lane): the fields and copy.
- Backend: `record_payment(p_person_id uuid, p_amount_cents int, p_paid_on date, p_method text, p_tier_id uuid, p_note text) returns uuid`. It sets the membership's tier to `p_tier_id` and moves `ends_at` (above). Also `update_payment` and `delete_payment` for manual rows only (spec in [people.md](./people.md)).

**Priority:** Before. Cash and e-transfer members are invisible on Payments without it.

### Automatic emails

**Today:**
- Triggers are join, referral and tag only (`20261111000000_automatic_emails.sql:64-66`).
- Variables have no tier, amount or renewal date (`src/features/email-editor/variables.ts:27-50`).

**Should be:**
- A date rule "N days before membership renews or ends", from `ends_at`.
- Two audiences: online payers ("we'll renew for you") and manual payers ("time to renew, or switch to card"). Use a built-in condition `payment method is PayPal / manual`, not a tag that admins must keep in sync.
- Variables: `tier_name`, `renewal_date`, `renewal_amount`.

**Build:**
- Backend: the rule kind `before_end`, with `offset_days`, evaluated daily against `memberships.ends_at`.
- Backend: the condition reads the live subscription.
- Frontend (Automatic emails lane): the rule picker.

**Priority:**
- After for the rule.
- Before for the workaround in the user guide: "11 months after joining", which works for the first year only.

### Notifications

**Today:**
- `paymentDeclined`, `paymentsStopped`, `paymentUnmatched`, `refunds`, `paymentReceived`, `cancels` and `pausesOrTierChanges` exist as types.
- Nothing creates them. `notifyAdmins` has no callers (`src/features/notifications/notify.ts`).

**Should be:** the webhook calls `notifyAdmins` on:
- `PAYMENT.FAILED` → declined
- `SUSPENDED` → stopped
- a sale saved with `person_id` null → not linked to a person
- `REFUNDED` / `REVERSED` → refunds
- cancel → cancels

Other changes:
- Drop "pauses": there's no pause any more. Rename the type to `tierChanges`, for a downgrade.
- `paymentReceived` is now once a year per person, so it's quiet enough to keep.

**Build:** Backend.

**Priority:** Before. The client saw email alerts and expects them.

### Outbox

**Today:** nothing for payments. Outbox shows automatic-email occurrences.

**Should be:** renewal reminders land in Outbox like any automatic email, once the "before renewal" rule exists. Nothing else: payment to-dos go to Notifications, not Outbox.

**Build:** Backend (follows the rule).

**Priority:** After.

### Signup links

**Today:**
- A person's signup link isn't stored. `record_signup_link_join` takes no person.
- Payments' Raised by signup link is hidden in production (`load.ts` sets `sources: []`).

**Should be:**
- `people.signup_link_id`, set on join from the visit and kept if the link is deleted (store the link name too, or soft-delete links).
- Payments groups money by the payer's link. A payment not linked to a person gets its own row, "Not linked to a person". That row is built: `data.ts` `sourceRows`.

**Build:**
- Backend: the column and the join RPC.
- Frontend: done.

**Priority:** After (join isn't live yet).

### Referrals

**Today:** `referrals` links referrer to referred by email at `membership_started`. It isn't used by Payments.

**Should be:**
- No money attribution: referrals are a personal invitation, and SDC said no perks.
- Payments doesn't need a referral breakdown. Referrals show on the person panel.
- One fix: a rejoin after a cancel shouldn't make a second referral. `referred_id` is unique already, so the second join reads "without a referral". That's correct.

**Build:** None.

### Join

**Today:** `/join` is placeholder steps. It creates no person, takes no payment and picks no tier.

**Should be:**
- Pick a tier from `list_offered_tiers`, in tier order.
- Start the PayPal subscription on that tier's yearly Plan.
- Create or update the person by email: never block a known email.
- If they're already a current member (a cash member renewing early), the payment extends `ends_at` instead of making a second membership.

**Build:** Backend:
- `tiers.paypal_plan_id` (one yearly Plan per tier).
- `startSubscription(tierId)` reads it.
- `custom_id` carries person and tier.

Frontend (join lane): the tier step.

**Priority:** Before, if join ships at handoff.

### Cancel and unsubscribe

**Today:**
- Member self-cancel is wired (`cancelMyMembership` → `end_paid_membership`): the subscription is cancelled and the membership row deleted.
- The token-based pages are design only (`src/app/design/cancel-membership`, `src/app/design/unsubscribe`).
- Unsubscribe doesn't touch payments, which is correct.

**Should be:**
- Cancel ends now: set `ends_at` to today, cancel at PayPal, no refund line.
- Keep the membership row with `cancelled_at`, instead of deleting it, so the tier and history survive. People's Cancelled filter needs this too.
- "Too expensive" offers "Switch to a lower tier" (see Downgrade below).

**Build:**
- Backend: `memberships.cancelled_at`, and change `end_paid_membership` to set it instead of deleting the row.
- Frontend: the design pages.

**Priority:** Before.

### Community survey

**Today:** no link to tiers or payments. It checks membership only.

**Should be:** nothing for handoff. Later: filter survey responses by tier.

**Build:** None.

**Priority:** After.

### Command K

**Today:** indexes people, automatic emails, pages and settings (`src/features/search/queries.ts:19-49`). It doesn't index payments or tiers.

**Should be:**
- "Payments" and "Tiers" as page targets (`/admin/payments`, `/admin/payments?tab=tiers`).
- A person result can open their payments.
- Searching a payer email that isn't on file finds the payment that's not linked to a person: `/admin/payments?tab=transactions&q=<email>&status=unmatched`.

**Build:**
- Frontend: the page targets.
- Backend: add `payments.payer_email` where `person_id` is null to the search index.

**Priority:**
- After for the payer-email search.
- Page targets are a small frontend task, any time.

## Edge cases

Each case gives today's behaviour, what it should be, who builds it, and when.

### 1. Tier renamed, repriced or archived

**Today:**
- `update_tier` changes the row in place, so the new name shows everywhere.
- A new price changes nothing at PayPal: Plans aren't connected to tiers (`src/features/payments/config.ts:19`, one `PAYPAL_PLAN_ID_INDIVIDUAL`).
- Archive hides the tier from new joins; members keep it.
- Past payments carry no tier.

**Should be:**
- Rename: name only. Payments group by tier id, so history follows the new name. Done in the design.
- Reprice: affects new joins only (the 23 Nov rule). Create a new yearly PayPal Plan at the new price and point `tiers.paypal_plan_id` at it. Existing subscriptions keep their old Plan and price.
- Archive: existing members renew at their price. The tier keeps its row on Payments while it has earned something. Done in the design.

**Build:**
- Backend: `tiers.paypal_plan_id`, and `update_tier` creates a Plan through the PayPal API on a price change. Or document that SDC creates it in PayPal; simpler for handoff.
- Frontend: done (Tiers tab note: "A new cost applies to new members only").

**Priority:**
- Before: one Plan per tier.
- After: automatic Plan creation on reprice.

### 2. Downgrade mid-year

**Today:** no tier change at all. `choose_tier` refuses once a tier is set.

**Should be:**
- A drop takes effect at the next renewal, with no refund: change the PayPal subscription's Plan (`POST /v1/billing/subscriptions/{id}/revise`) to the lower tier's Plan.
- The membership's tier changes at renewal.
- Admins get a "tier change" notification.
- Moving up is cancel and rejoin.

**Build:**
- Backend: `change_tier(p_person_id uuid, p_tier_id uuid)` (admin) and `change_my_tier(p_tier_id uuid)` (member token). It sets `memberships.pending_tier_id`, and the webhook applies it on the next sale.
- Frontend (cancel flow): the "Switch to a lower tier" path.

**Priority:** After. The client decides Monday whether it's at renewal or now.

### 3. Cancel then rejoin

**Today:**
- Cancel deletes the membership row.
- Rejoin, through admin Add, reuses the person by email and makes a new membership with a fresh `ends_at`.
- A cancelled person can't sign in to pay themselves.

**Should be:**
- Rejoin through `/join`: same person, new membership, the 12 months restart.
- The old payments stay on the person.
- Payments counts them as active again from the new first payment. `load.ts` already counts a re-subscriber from the newer subscription.

**Build:** Backend (join, `memberships.cancelled_at`).

**Priority:** Before, with join.

### 4. Cash payer later joins online with the same email

**Today:**
- Online join isn't built.
- A signed-in cash member can start a subscription. `ends_at` isn't moved, so their term ends on the cash date even though they've now paid by card.

**Should be:**
- Join matches the person by email.
- The PayPal subscription's first billing date is set to the current `ends_at` (PayPal `start_time`), so they're not charged twice for overlapping months.
- `ends_at` then follows PayPal.

**Build:** Backend (`startSubscription` passes `start_time = ends_at` when the person has a current manual membership).

**Priority:** Before. It's the cash-to-card path in Suhanya's renewal plan.

### 5. Manual payment with or without a tier

**Today:**
- There's no `record_payment`, and the People dialog is demo only.
- On Payments' demo data, a payment recorded without a tier shows as "No tier". It's kept apart from "Not linked to a person" everywhere:
  - the Tier column, the details sheet and the spreadsheet
  - Earned by tier
  - the Tiers tab footnotes

**Should be:**
- Record payment always asks for a tier, defaulting to the person's tier, so "No tier" mostly disappears.
- A manual payment counts in Raised. It has no PayPal fee.
- Its method shows in Transactions.

**Build:**
- Backend: `record_payment` (above) and `payments.method`.
- Frontend: Payments already handles a payment with no fee and no tier. People adds the Tier field.

**Priority:** Before.

### 6. Payment from a deleted person

**Today:**
- Delete calls `remove_member`, which only drops the membership.
- The person still loads by name, so their payments stay linked.
- If the `people` row were ever hard-deleted, `payments.person_id` is `on delete set null`, so the payment would read "Not linked to a person". That's wrong: it was linked.

**Should be:**
- `delete_people` anonymises the person and sets `people.deleted_at`. `person_id` stays set.
- Payments shows "Deleted person": no link, counted as linked, never offered for matching. That's built.

**Build:**
- Backend: `delete_people` ([people.md](./people.md)).
- Backend: change `payments.person_id` to `on delete restrict`, so a hard delete can't orphan money.

**Priority:** Before (People's launch blocker).

### 7. Payer email differs from the member email (not linked to a person)

**Today:**
- A sale whose subscription isn't found is saved with `person_id` null.
- `payer_email` is never written, so the row says "No email from PayPal".
- Admins link it with Match (`assign_payment`). There's no Undo.

**Should be:**
- The webhook stores `payer_email`.
- Match suggests people with a similar name or email.
- Once linked, the payment takes the person's tier.
- Optional: remember the extra email on the person (`people.alt_emails`), so their next renewal links itself.
- Copy, done in this change: "Not linked to a person" (filter, breakdown rows, spreadsheet) and "Not linked" (the status beside the email). It's never "Unmatched", which read as a sponsorship pot.

**Build:**
- Backend: `payer_email`, `unassign_payment`, and `tier_id` on assign.
- Frontend: done.

**Priority:**
- Before: `payer_email`.
- After: alternative emails.

### 8. Declined renewal

**Today:**
- `PAYMENT.FAILED` sets `payment_problem`. After 2 failures it suspends.
- No declined row, no member email and no admin notification.

**Should be:**
- One yearly charge, so a decline matters more. Keep PayPal's retries.
- Write a `payments` row with `kind = 'declined'` and amount 0, per attempt.
- Notify admins: declined, then stopped.
- The member keeps their membership until `ends_at` plus a short grace period (SDC to decide), then it ends. Voting rights follow it.
- Payments shows Declined rows and the type filter (built, demo only).
- Retry copy says "yearly", not "monthly".

**Build:** Backend:
- add `declined` to the `payments.kind` check
- the webhook writes the rows and calls `notifyAdmins`
- a daily job ends memberships past `ends_at` plus grace

**Priority:**
- Before: notifications.
- After: grace-period expiry.

### 9. Auto-renew a month ahead

**Today:** there's no rule, and `ends_at` isn't synced, so nothing can schedule the reminder.

**Should be:**
- `ends_at` is right for everyone (above).
- The "before renewal" rule sends the reminder 30 days before (SDC to confirm the number).
- The People panel shows "Renews {date}".
- Payments doesn't forecast renewals. Expected income was dropped: Payments is insights, not a to-do list.

**Build:** Backend (the `ends_at` sync, the rule).

**Priority:**
- Before: the `ends_at` sync.
- After: the rule. The workaround is "11 months after joining".

### 10. Gifted memberships (one pot)

**Today:** no gift data in the database. The Gifted memberships card is demo only, and since this change it shows a dollar amount: what SDC kept from gift rows in the range.

**Should be:**
- A gift is money into one pot that funds free memberships. It never belongs to a recipient.
- On the sign-up flag, the charge is split into two rows: own membership and gift.
- Payments shows the pot in dollars, with a Gifted type filter. Both are built.
- Spending the pot (who got a free membership) is out of scope.

**Build:** Backend: `subscriptions.gifts_membership boolean`, and the webhook splits the sale into a `payment` row and a `gift` row (same `paypal_transaction_id`, so the unique constraint moves to `(paypal_transaction_id, kind)`). Fee split in proportion; see `data.ts` `splitFee`.

**Priority:** After, unless join offers "Gift a membership" at handoff.

### 11. Signup-link and referral attribution of payments

**Today:** none stored. Raised by signup link is demo only.

**Should be:**
- Every payment from a person counts toward the link they joined through, for life. Renewals too, so a link's value grows over the years.
- Rejoining through a new link moves future payments to the new link and leaves past ones where they were. That needs `payments.signup_link_id`, copied at insert from the person, rather than a join at read time.
- Payments not linked to a person have their own row (built).
- Referrals aren't attributed to money (see Referrals).

**Build:** Backend: `people.signup_link_id`, plus `payments.signup_link_id` set by the webhook and `record_payment`.

**Priority:** After.

## Done in this change (frontend, `src/app/admin/payments/`)

- **Not linked to a person vs no tier**, kept apart everywhere:
  - `data.ts`: `unlinkedRaised`, `noTierRaised`, `NOT_LINKED`, `NO_TIER`, and the rows in `tierEarnedRows` and `sourceRows`.
  - `parts.tsx`: the status, the filter, the Tier column, the details sheet and the spreadsheet.
  - `Tiers.tsx`: two footnotes.
- **Gifted memberships in dollars** (`parts.tsx` `Figures`).
- **Annual:**
  - Demo data charges once a year.
  - Tier costs read "$X a year".
  - "Paying members" is now "Active members".
  - The default range is the last 12 months ("raised in the last 12 months").
  - The monthly helpers `expectedThisMonth` and `atRisk` are removed.
- **Tier order:** Earned by tier lists tiers in their own order, then Gifted memberships, No tier, Not linked to a person.
- **Chart:**
  - Periods grouped to at most about a dozen: weeks, months, quarters, years.
  - Three layouts behind `?chart=a|b|c` (`SeriesChart.tsx`).
