# Payments and tiers: how they connect to the rest of Potluck

Where payments and tiers touch the rest of the product, and every edge case, against the client decisions of 27 Nov ([client-meeting-2026-11-27.md](../client-meeting-2026-11-27.md)):

- Membership is one annual payment that auto-renews 12 months after joining. The renewal reminder goes out about a month before.
- No refunds. Cancelling takes effect immediately and stops the renewal.
- There's no upgrade flow. To move up a tier, someone cancels and joins again; that's rare and fine. People can drop down a tier.
- Rejoining restarts the 12 months, with no pro-rating.

Each item gives what's true today and what's left. The backend spec for everything left is in [backend-needed.md](../backend-needed.md); this file links to it rather than repeating it.

## The model it all hangs on

1. **A membership's term.** `memberships.ends_at` exists, defaulting to the join date plus 12 months (`20261028000000_membership_ends.sql`), but nothing moves it: not a join, not a renewal, not a manual payment (they don't exist yet). It must be the paid-through date. Spec: [backend-needed.md](../backend-needed.md), section 15, "memberships".
2. **A payment's tier and method.** `payments` has neither. Without them Earned by tier, the Tier column and filter, and the "Paid by" filter stay hidden in production, and manual payments can't exist. Spec: section 15, "payments".
3. **A subscription's tier and amount.** BUILT for joins (#106): `subscriptions.tier_id` is set by `begin_join`, and the amount is `tier_plans.price_cad` for the subscription's `paypal_plan_id`. A cancelled membership keeps its tier in `membership_cancellations.tier_id` (#104).

## Connections

### People

- **Today:** lifetime contribution and a payment list with every row marked "Online"; the Tier column, filter and panel header; cancelled people with their badge (#104). Record and edit payment are demo only. The panel header shows "Renews {date}" (an active PayPal subscription's next billing date, today or later) or "Ends {date}" (`ends_at`). No subscription status or signup link.
- **Left:** record payment with a Tier and a method; payment status (active, declined, stopped); a link from a payment to Payments' details (`/admin/payments?tab=transactions&payment=<id>`). Spec: section 2, items 2 and 16.
- **Priority:** before. Cash and e-transfer members are invisible on Payments without it.

### Automatic emails

- **Today:** triggers are join, referral, tag and a set date (#103). Variables have no tier, amount or renewal date (`src/features/email-editor/variables.ts`). Tier conditions are demo only.
- **Left:** a "before renewal" rule from `ends_at` (section 5, item 6); tier conditions, with "Gifted membership" as one more value (section 5, item 1); two audiences, online payers ("we'll renew for you") and manual payers ("time to renew, or switch to card"), from a built-in condition on payment method, not a tag admins keep in sync.
- **Priority:** after for the rule. Before for the workaround in the user guide: "11 months after joining", which works for the first year only.

### Notifications

- **Today:** `paymentDeclined`, `paymentsStopped`, `paymentUnmatched`, `refunds` and `paymentReceived` come from database triggers on `payments` and `subscriptions` (#102); `cancels` from `end_membership()` (#104). `pausesOrTierChanges` has no writer.
- **Left:** rename `pausesOrTierChanges` to `tierChanges` and write it on a downgrade (section 18). `paymentReceived` is once a year per person, so it's quiet enough to keep.

### Outbox

Renewal reminders land in the Outbox like any automatic email, once the "before renewal" rule exists. Nothing else: payment to-dos go to Notifications, not the Outbox.

### Signup links

- **Today:** a join through a link is counted on the server once someone pays, with the person (`signup_link_events.person_id`, #106). Payments' Raised by signup link is hidden in production (`load.ts` sets `sources: []`).
- **Left:** fill `sources` from those events (section 6, item 12). Every payment from a person counts toward the link they joined through, for life, renewals included. Rejoining through a new link moves future payments to the new link and leaves past ones where they were, which needs `payments.signup_link_id` copied at insert.

### Referrals

No money attribution: referrals are a personal invitation, and SDC said no perks. A friend's link is `/join?ref=<referral id>`, and `complete_join` credits the referrer even when the friend joins with another address (#106). A rejoin after a cancel doesn't make a second referral (`referred_id` is unique).

### Join

- **Today (#106):** `/join` shows the offered tiers in their order, starts a yearly PayPal subscription on the tier's plan, and makes them a member once PayPal confirms. A known email is never blocked: `complete_join` finds the person by email.
- **Left:** one sandbox run; `ends_at` from PayPal; a cash member who pays online is charged at once instead of from their current `ends_at` (PayPal `start_time`). Section 8, item 2.

### Cancel and unsubscribe

- **Today (#104):** cancelling ends the membership at once, from the cancel link (`/cancel/<token>`), from People, or in PayPal; PayPal is cancelled first, pending subscriptions included. The `memberships` row moves to `membership_cancellations`, so People keeps the person with a Cancelled badge, and the tier and history survive. Unsubscribe doesn't touch payments, which is correct.
- **Left:** the member's cancellation email ([checklist.md](../checklist.md)); "Switch to a lower tier" on the cancel page (section 12, item 5).

### Community survey

No link to tiers or payments; it checks membership only. Later: filter survey responses by tier.

### Command K

- **Today:** indexes people, automatic emails, pages and settings (`src/features/search/`). It doesn't index payments.
- **Left:** a person result that opens their payments; a payer email that isn't on file finding the payment that's not linked to a person (`/admin/payments?tab=transactions&q=<email>&status=unmatched`), once `payer_email` is written. After.

## Edge cases

### 1. Tier renamed, repriced or archived

- **Today:** tiers are edited on the Join page and published with `publish_join_page`. `update_tier` changes the row in place, so a new name shows everywhere and payments group by tier id. A new price gets a new PayPal plan the first time someone picks the tier at it (`tier_plans`), so existing subscribers keep their plan and price. Archiving hides the tier from new joins (`startJoin` refuses archived tiers); members keep it.
- **Left:** a rename doesn't rename the PayPal plan, and archiving doesn't deactivate it (section 8, item 2). Past payments carry no tier (section 6, item 2).

### 2. Downgrade mid-year

- **Today:** no tier change at all. `choose_tier` refuses once a tier is set; admins have no `set_member_tier` yet.
- **Should be:** a drop takes effect at the next renewal, with no refund: `POST /v1/billing/subscriptions/{id}/revise` to the lower tier's plan. The membership's tier changes at renewal. Admins get a "tier change" notification. Moving up is cancel and rejoin.
- **Priority:** after. The client decides whether it's at renewal or now (section 22, question 10).

### 3. Cancel then rejoin

- **Today:** a cancel moves the membership to `membership_cancellations`. Rejoining through `/join` (or Add person) reuses the person by email and makes a new membership; Activity shows "Cancelled membership" then the new join. Old payments stay on the person. Payments counts them as active again from the new subscription's first payment.
- **Left:** `ends_at` restarting from the new payment (model, item 1).

### 4. Cash payer later joins online with the same email

- **Today:** `complete_join` finds the person by email and keeps their membership, with the new tier. PayPal charges at once, and `ends_at` isn't moved.
- **Should be:** the first PayPal charge starts at their current `ends_at` (PayPal `start_time`), so they're not charged twice for overlapping months; `ends_at` then follows PayPal. It's the cash-to-card path in Suhanya's renewal plan. Section 8, item 2.

### 5. Manual payment with or without a tier

- **Today:** there's no `record_manual_payment`; the People dialog is demo only. On Payments' demo data, a payment recorded without a tier shows as "No tier", kept apart from "Not linked to a person" everywhere (Tier column, details sheet, spreadsheet, Earned by tier).
- **Should be:** Record payment asks for a tier, defaulting to the person's, so "No tier" mostly disappears. A manual payment counts in Raised with no PayPal fee, and its method (cash, cheque or e-transfer) shows in Transactions. Section 2, item 2.

### 6. Payment from a deleted person

- **Today:** Delete calls `remove_member`, which only drops the membership, so the person still loads by name and their payments stay linked. If a `people` row were ever hard-deleted, `payments.person_id` is `on delete set null`, so the payment would read "Not linked to a person". That's wrong: it was linked.
- **Should be:** `delete_people` tombstones the person and sets `people.deleted_at`; `person_id` stays set, and the FK becomes `on delete restrict`. Payments already shows "Deleted person". Section 2, item 1.

### 7. Payer email differs from the member email (not linked to a person)

- **Today:** a sale is linked through our subscription row, never by email. A sale whose subscription we don't know is saved with `person_id` null; `payer_email` is never written, so the row says "No email from PayPal". Admins link it with Match (`assign_payment`). There's no Undo.
- **Should be:** the webhook stores `payer_email`; Match suggests people; a linked payment takes the person's tier. Copy: "Not linked to a person" (filter, breakdown rows, spreadsheet) and "Not linked" (beside the email), never "Unmatched". The guarded fixes are in [gifted-memberships.md](./gifted-memberships.md), section 5.

### 8. Declined renewal

- **Today:** `PAYMENT.FAILED` sets `payment_problem` and notifies admins (`paymentDeclined`); after 2 failures it's suspended (`FAILED_ATTEMPTS_BEFORE_SUSPEND`, `paymentsStopped`). No declined row.
- **Should be:** a `payments` row with `kind = 'declined'` per attempt (section 6, item 10). The member keeps their membership until `ends_at` plus a short grace period (SDC to decide), then it ends; voting rights follow it (section 15). Retry copy says "yearly", not "monthly".

### 9. Auto-renew a month ahead

- **Today:** there's no rule, and `ends_at` isn't kept up to date, so nothing can schedule the reminder.
- **Should be:** `ends_at` right for everyone, then the "before renewal" rule sends the reminder 30 days before (SDC to confirm the number). Payments doesn't forecast renewals: it's insights, not a to-do list.

### 10. Gifted memberships (one pot)

A gift is money into one pot that funds free memberships; it never belongs to a recipient. Payments shows the pot in dollars, with a Gifted type filter; People shows a "Gifted membership" tag and "Gifted $25" in Activity; automatic emails can pick "Gifted membership" like a tier. All built on demo data only; real data records no gift. Spending the pot (who got a free membership) is out of scope. Spec: [gifted-memberships.md](./gifted-memberships.md).

## Done in the frontend (`src/app/admin/payments/`)

- **Not linked to a person vs no tier**, kept apart everywhere: `data.ts` (`unlinkedRaised`, `noTierRaised`, `NOT_LINKED`, `NO_TIER`, the rows in `tierEarnedRows` and `sourceRows`) and `parts.tsx` (the status, the filter, the Tier column, the details sheet and the spreadsheet).
- **Gifted memberships in dollars** (`Figures` in `parts.tsx`).
- **Annual:** demo data charges once a year; tier costs read "$X a year"; "Paying members" is "Active members"; the default range is the last 12 months.
- **Tier order:** Earned by tier lists tiers in their own order, then Gifted memberships, No tier, Not linked to a person.
- **Chart:** periods grouped to at most about a dozen (weeks, months, quarters, years); three layouts behind `?chart=a|b|c` (`SeriesChart.tsx`).
