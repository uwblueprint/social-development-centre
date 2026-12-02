# Payments page: what the design needs from the backend

The page is `/admin/payments` (`src/app/admin/payments/`). With `NEXT_PUBLIC_DEMO_DATA=1` it runs on demo data
and the State lab; otherwise `load.ts` reads Supabase and hides what the backend can't answer yet. It reads
`subscriptions`, `payments` and `paypal_events` ([payments.md](./payments.md)) and `tiers` ([tiers.md](./tiers.md)).

This is the design's full spec. What is wired today, and what the backend still owes, is in
[gaps/payments.md](../launch/gaps/payments.md).

Every amount on the page is what SDC keeps: payments minus PayPal's fees, net of any refunds and chargebacks (see "When things go wrong").

**How fees work.** Fees are never estimated from a rate. Each sale stores the exact fee PayPal charged (the webhook's `transaction_fee` → `payments.fee_cents`), so when PayPal changes its pricing, new payments pick it up automatically and old ones keep what was actually charged. No fee setting is needed. The 2.9% + $0.30 formula in `src/lib/demo/world.ts` is for demo data only.

## What the page is for

An insights page with two jobs:

1. **Hand off to finance.** Month-end and year-end reconciliation: a spreadsheet that ties out, with gross,
   PayPal fee, net and the PayPal ID on every transaction.
2. **Answer questions** from the board, funders or a member: "how much did we keep this year?", "how many
   people pay?", "did Maria pay in March?"

To-dos (failed or paused payments, unmatched money, unfinished PayPal approvals) are handled by
Notifications elsewhere in the product. This page has no "Needs attention" section and no action queue.
People quietly lapsing is rare, so the page shows it (Active members, the Transactions list) without
building around it.

## What's on the page

1. **Header.** The page title, one month-range menu (the last 12 months by default, from the first payment if
   that's later) and Download spreadsheet. Membership is one yearly payment, so 12 months holds one payment from
   everyone paying.
2. **Tabs.** Overview and Transactions. Both follow the one range in the header. Tiers moved to the Join page
   (`/admin/join-page`), where they publish with the page; old `?tab=tiers` links redirect there.
   - **Overview:** a dashboard of boxed cards meant to be screenshotted or exported into grant reports and board
     updates. Payments only (who joined or left belongs to People). Nothing on it has its own filter:
     the header range drives every card.
     - **Number cards**, equal cards in a row (one above the other on phones), all formatted the same way: a muted
       label, a large value and, where there is one, a change mark beside it.
       - **Raised:** what SDC kept after PayPal fees in the range. The label carries the range: "Raised in the last
         12 months", "Raised in October 2026", "Raised in Jan – Mar 2026", "Raised in total".
       - **Active members:** people whose subscription is active (or has a payment problem) at the end of the range.
       - **Gifted memberships:** money kept in the range for gifted memberships, in dollars (client meeting, 27 Nov).
         Gifts go into one pot that covers free memberships; a gift is never tied to a person. Demo data only: real
         data records no gifts yet ([gaps/gifted-memberships.md](../launch/gaps/gifted-memberships.md)).
       - Raised and Active members have a change mark (a filled triangle and the amount, with the full sentence in a
         tooltip). The mark is hidden when there is no previous period, no change, or the comparison isn't real: the
         previous period starts before the first payment (Raised), or the date is before the first person joined
         (Active members).
     - **Chart cards.** Each has a title, a muted line under it that says the takeaway and the period written out
       (so a screenshot describes itself), and a download button (icon, tooltip "Download spreadsheet") that saves
       exactly that chart's data, named like `potluck-earned-2026-11.csv`. An empty card keeps its height and says so
       in one line; while loading it shows a placeholder of the same height.
       - **Earned:** kept money per period, grouped so it never has more than about a dozen: one month = weeks,
         up to a year = months, up to three years = quarters, longer = years. The period still filling up says
         "so far". Clicking a column (or Enter on it) opens Transactions for that period.
       - **Earned by tier:** kept money in the range by the tier each payment was for, then "Gifted memberships".
         Not drawn on real data: payments have no tier yet.
       - **Raised by signup link:** money kept in the range by the signup link each payer joined through: the top
         links by amount, then "Other links", then "No link". Every payment in the range counts, so the bars add up
         to Raised. Spreadsheet columns: Signup link, Raised (CAD). Not drawn when there are no signup links.
     - Each chart keeps a visually hidden table of its data for screen readers; values that matter are printed (the
       takeaway line, the amounts beside the bars), never only in a tooltip.
   - **Transactions:** search by name or email, and Tier, Type, Status (linked to a person or not) and Paid by
     (PayPal, e-transfer, cash, cheque) filters, then Date, Name, Tier, Amount, 25 a page. A row opens the payment's
     details (paid, PayPal fee, kept, tier, email, PayPal ID). An unmatched payment opens Match. Tier and Paid by
     are demo data only until payments store them.
3. **Spreadsheet.** A dialog asks for the range (the page's current range, changeable inside) and shows the count.
   One row per transaction, oldest first, with no totals. Columns: Date, Time, Type, Status, Paid by, PayPal
   transaction ID, Name, Email, Tier, Gross, PayPal fee, Net, Currency, Signup link. Amounts are plain numbers.
   It's named `potluck-payments-<from>-to-<to>.csv`. From Transactions it holds the rows the list's search and
   filters find in the range, newest first like the list, and only the opened chart column's dates while the range
   is still the list's own.

## What loads when

Keep the first load small. Load everything else only when someone asks for it.

| When | What | Shape |
| --- | --- | --- |
| Page load (server) | The numbers for the chosen period, Raised and Active members with the same number for the period before (Overview is the open tab) | One RPC returning a few numbers. No row lists. |
| Overview charts shown or range changed | Kept per period in the range, by tier and by signup link (see below) | One RPC per chart per range (about a dozen rows each), cached in the browser |
| Transactions tab opened | Page 1 of payments in the period | Paged on the server, 25 rows. Each page is fetched when it's asked for. |
| Download spreadsheet clicked | Every payment in the period (from Transactions, the ones its search and filters find) | Built on the server when the button is clicked, never preloaded |
| Match opened | Likely payers for that payment, then the full people list if "Someone else" is chosen | Suggestions query first, then a searched list |

## Where the money comes from

Every amount comes from actual payments, never from a tier's cost:

- **Raised and Earned** are the sum of `amount − fee` for payments in the range (or bucket).
- **Each subscription has its own amount**, set when the person joins (the tier's cost that day). A cost change
  applies only to people who join after it, so people on one tier can pay different amounts.
- **Each payment keeps its `tier_id`** (the tier it paid for) and its amount, so renaming, repricing or deleting a
  tier never moves past money. A deleted tier keeps its members paying and its payments counted.
- **By-tier totals tie to Raised.** Payments not matched to anyone have no tier; Earned by tier shows them as their
  own line, so the bars still add up.

## What the charts need

Buckets are weeks, months, quarters or years in SDC's time zone.

- **Earned:** per bucket, the sum of `amount − fee` for payments paid in it.
- **Raised by signup link:** for the range, the sum of `amount − fee` grouped by the signup link of each payment's
  person (null person or null link = "No link").
- **Active members:** on the range's last day, counted from when each person started paying and, if they cancelled,
  when (so every person needs a start date and a cancel date, kept after they leave). People still waiting to
  approve in PayPal don't count.

## Already covered

- Active members come from `subscriptions`.
- Amounts, payer emails and unmatched payments (`person_id` is null) come from `payments`.
- Matching a payment uses `assign_payment()`.
- Each member's tier comes from `memberships.tier_id`. What they pay comes from their PayPal subscription's plan, not from `tiers.price_cad` (see "Tiers" below).

## Needed

- **PayPal fee on every payment.** `payments.fee_cents` exists but is nullable. The webhook should fill it
  from the sale's `transaction_fee`, because every number on the page depends on it.
- **Suggested payers for an unmatched payment** (used by Match). Rank people by a name in the payer's email and the same amount as they pay.
- **Each subscription's own amount.** `subscriptions.price_cad` (or read from the PayPal plan), set at join and never
  changed by a tier edit. Expected payments and Match use it.
- **Tier and amount on each payment.** `payments.tier_id` (the tier the subscription was on when it paid) next to
  the amount, so by-tier totals don't move when a tier is renamed, repriced or deleted. Matching a payment sets it
  from the person's tier; undoing the match clears it.
- **Tier history.** A row per cost change (`tier_id`, old cost, the date it stopped applying to new members), and
  renames, so the page can say who pays what and old reports keep the names they had.
- **Undo a match.** Matching is undone from the toast or with Ctrl+Z. `assign_payment()` needs a matching
  `unassign_payment()` that admins can call.
- **Signup link per person.** Which link each person joined through (for example `people.signup_link_id`, set when
  they join, kept if the link is later deleted), so Raised by signup link and the signup links page can add up
  what each link raised.
- **Gifted memberships.** Real data records no gifts yet; the full list is in
  [gaps/gifted-memberships.md](../launch/gaps/gifted-memberships.md). Gifting is a choice made at sign-up ("Gift a membership"), stored on the subscription (`gifts_membership`) together
  with the subscription's own contracted amount, stored at join and never changed when a tier's cost changes. Each
  monthly charge from that person is then twice their own amount and the page shows it as two rows with the same
  PayPal transaction id: their membership (with their tier), then "Gifted membership" bought by them (no tier). Split
  by the stored own amount, never by the tier's current cost, so a tier that doubles its price isn't mistaken for a
  gift. If the flag is missing, a charge of exactly 2 x the own amount counts as own + gift. That needs line items:
  `payments.kind` gains `gift`, or a `payment_items` table (charge id, kind, amount, fee share, person). The fee is
  split across the items in proportion to amount, to the cent, so they add up to the charge. A declined charge from a
  gifter is one Declined row for the whole charge. Gift rows have no tier and are never matched or unmatched; Earned by
  tier shows them as "Gifted memberships" so the bars still add up.
- **Declined cards as rows.** Today `BILLING.SUBSCRIPTION.PAYMENT.FAILED` only bumps `subscriptions.failed_attempts`
  and `last_failed_at`; no payment row is written, and the history is lost when a retry succeeds (the count resets to
  0). The page shows each declined attempt as a $0 transaction with the status Declined, linked to the person, so
  staff can contact them. Needs a row per attempt (for example `payments.kind = 'declined'`, `amount_cents = 0`,
  the amount PayPal tried in a separate column, the date, the subscription). Declined rows never count toward
  money, fees or payment counts. Also handle `PAYMENT.SALE.DENIED` the same way (ignored today). Check whether PayPal
  sends one `PAYMENT.FAILED` per retry: `docs/backend/payments.md` flags this as unverified.
- **Refunds and reversals.** The webhook stores them as negative `payments` rows. The page shows them (State lab
  `chargebacks`, see "When things go wrong") on the day the money went back, and nets them out of every total. A refund
  row needs a link to its sale (`refund_of` foreign key) and the sale's `tier_id`; today only the person and
  subscription are copied.
- **Payer email.** `payments.payer_email` exists but the webhook never writes it, so unmatched payments can't show
  who paid or suggest a match. Fill it from the sale.
- **Currency.** Rows store their currency; everything on the page assumes CAD. Non-CAD rows must be converted or
  flagged, never added to CAD totals.
- **Sandbox and live.** `payments` has no environment column, so sandbox and live rows would mix if they share a
  database. Add one, or use separate databases.
- **Tiers and PayPal plans are connected** since the join flow (`20261130000000_join.sql`): `tier_plans` holds one
  PayPal plan per tier, price and environment, and `subscriptions.tier_id` records the tier. Payments still have no
  tier of their own.
- **Reads for this page.** Today `load.ts` reads every payment, subscription and membership and works out the
  totals in the browser. That's fine at SDC's size. At scale it needs server reads: payments in a date range with
  person, tier, kind, fee and signup link; totals per period, by tier and by link; active members on a date.
- **Time zone.** Days and months are counted in SDC's time zone (America/Toronto).

## When things go wrong

Every state below comes from the payments backend as built (`subscriptions`, `payments` and `paypal_events`,
the webhook and `assign_payment()`). Each one is designed on demo data and opens from the State
lab (bottom left of `/admin/payments` with `NEXT_PUBLIC_DEMO_DATA=1`) or a link, `?lab=<id>` (several with commas)
with the view params below, e.g. `/admin/payments?tab=transactions&lab=transactions-failed`. The rules behind them are in `docs/design/state-lab.md`.

**Each part fails on its own.** The page loads in parts (the table above), and one part failing never takes the
others down, so each is its own request with its own error.

| Part | Lab state | What the page shows | What the backend must return |
| --- | --- | --- | --- |
| Page shell (header, tabs, the picker's first and last month) | `load-failed` | "Couldn't load payments", Try again, the support email | An error the route can catch |
| The numbers (one RPC) | `numbers-failed` | Each card keeps its label and height: "Couldn't load", Try again (any card retries them all) | An error, never zeros |
| Each chart (one RPC each) | `charts-failed` | "Couldn't load Earned" (and so on) in the chart's place, Try again on each card | An error per chart |
| Transactions (a page of rows) | `transactions-failed` | "Couldn't load payments" in the table's place; search and filters stay | An error from the paged query |
| Tiers (for Earned by tier and the Tier filter) | `tiers-failed` | "Couldn't load tiers" | An error from the tiers query |
| Spreadsheet | `download-failed` | The dialog stays open: "Couldn't make the spreadsheet. Try again in a moment" | An error, not an empty file |
| Match (`assign_payment`) | Save failed, Changed by someone else, `match-not-member` | The dialog stays open with the choice kept: "Couldn't match the payment…"; "Another admin matched this payment to Ben Khan" with Use their version / Keep my version; "Ben Khan isn't a member any more. Choose who else paid" | The three errors the RPC already raises, as distinct codes (`already_assigned` with who it went to, `not_member`, anything else) |
| Any write after the admin session ended | Session expired | A notice under the header; every write is locked with "You've been signed out. Sign in again in another tab to…" | The RPCs' `42501` ("Only admins can…") as a distinct code, so the page says "signed out", not "couldn't save" |

**Chargebacks** (`chargebacks`). The backend stores them as rows with `kind` `reversal` and a negative amount, on the
same person as the payment they undo. SDC never refunds, but a refund made in PayPal still arrives as `kind`
`refund`; the page shows it like a chargeback and never calls it a refund. These rows show with a minus amount,
every total nets them out (Raised, Earned, by tier, by signup link), and a period can go below zero on Earned. The backend needs to keep `tier_id` and the signup link on
these rows like on the payment, so by-tier and by-link totals stay right.

**PayPal's fee can arrive late** (`fees-missing`). `payments.fee_cents` is null when PayPal sends a sale without its
fee. Until it arrives, what SDC kept can't be worked out: Raised shows a dash with "PayPal hasn't sent the
fee for 3 payments yet", the charts of kept money say the same in their place, the payment's details say "Not in
from PayPal yet", and the spreadsheet leaves the fee and net cells empty. The RPCs must return `null` (with the count
of payments without a fee), never a total that quietly treats the fee as 0. Every other number on the page is the
same: `null` for unknown, never `NaN`, never a silent 0. 0 means a real zero.

**PayPal itself.** The numbers RPC also returns:

- `paypal_status`: `ok`, `behind` (webhook events in `paypal_events` with an `error`, or none received for longer
  than expected, while PayPal retries) or `not_set_up` (no PayPal keys, e.g. during handoff).
- `complete_through`: the last day the data is complete for. The page says "PayPal is behind. Payments after Nov 18
  aren't here yet" (`paypal-behind`) or "PayPal isn't set up, so payments after Nov 18 aren't here"
  (`paypal-not-set-up`), and every number and chart for a range that runs past that day says "Up to Nov 18", with
  change marks hidden so a short month never reads as a drop.

**Empty, three ways.** No payments ever (`empty`): "No payments yet", no picker or download. No payments in the chosen
months (`range-empty`): every part loads normally with zeros, charts say "No payments in Oct 2026", the picker stays.
Filtered to nothing (`?tab=transactions&q=…`): the list says what didn't match and offers Clear. Nothing special is
needed from the backend as long as an empty range returns empty rows and zeros, not an error. No tiers (`no-tiers`):
only Add tier shows.

**Partial records** (`partial-data`). `payer_email` is nullable: an unmatched payment with no email shows "No email
from PayPal". A person deleted after paying shows "Deleted person" (today `person_id` is set to null on delete, which
makes the payment look unmatched; keep the id, or return a deleted flag). A person with no name shows their email. A
payment with no tier shows "–" (table) or "No tier" (phone).

## View state in the URL

Every part of the view is a search param, so any view can be bookmarked or shared. Defaults are left out and
invalid values fall back to the default without a message. Written with `router.replace`; opening a payment's
details uses `router.push` so Back closes it.

| Param | Example | Meaning |
| --- | --- | --- |
| `range` | `2026-01..2026-03`, `2026-11`, `all` | The month range (default: the last 12 months) |
| `tab` | `transactions` | The open tab (default: overview). `tiers` redirects to `/admin/join-page` |
| `on` | `2026-11-08` (a week), `2026-03` (a month or quarter), `2025` | The chart column opened in Transactions |
| `q` | `chen` | Search text (Transactions) |
| `tier` | `friend,supporter` | Tier filter (Transactions) |
| `type` | `declined,chargeback` | What the row is: `membership`, `gifted`, `declined`, `chargeback` (Transactions) |
| `status` | `unmatched` | Whether the row is tied to a person: `matched`, `unmatched` (Transactions). Old links with `status=declined` or `status=gifted` open as that `type` |
| `method` | `cash,cheque` | Paid by: `online`, `etransfer`, `cash`, `cheque` (Transactions, demo data only) |
| `page` | `3` | Transactions page (1 is left out) |
| `payment` | a payment id | The open payment details |
| `lab` | `chargebacks,numbers-failed` | Demo data only: the State lab states that are on (see "When things go wrong") |

Changing the range clears `on`, `page` and `payment`. Changing the search or filters clears `page`. Leaving
Transactions clears `q`, `tier`, `type`, `status`, `method`, `page` and `payment`. For the real page the server reads the same
params, so the first load already has the right numbers and page of rows.

## Tiers

Tiers are edited on the Join page (`/admin/join-page`), not here: they publish with the page's content in one
`publish_join_page` call (`20261128000400_join_page.sql`), which applies `add_tier`, `update_tier` and
`archive_tier`. See [tiers.md](./tiers.md) and [gaps/join-page.md](../launch/gaps/join-page.md).

What this page still relies on:

- **A tier's cost (decided 23 Nov, PM).** A new cost applies only to people who join after the change. Existing
  memberships keep the cost they signed up at. The join flow does this: each tier and price gets its own PayPal plan
  in `tier_plans`, so a changed price makes a new plan and existing subscriptions stay on theirs.
- **What each member pays** isn't stored on the subscription yet (`subscriptions.price_cad`). Until it is, Match
  suggestions and expected payments use the tier's current price.
- **Undo a removed tier** needs `unarchive_tier(id)`, which doesn't exist.

## Not on this page

- **To-dos.** Failed or paused payments, unmatched money and unfinished PayPal approvals are Notifications.
- **People and their status.** These live in the People page.
- **Charitable tax receipts.** CRA generally doesn't allow receipts for memberships that come with benefits.
  Gifts might qualify, but only if SDC is a registered charity. Decide this with SDC first.

## Next steps

- **Image export for a chart card** (PNG or SVG for slides and reports). There is no image library in the repo yet;
  each card's download button saves a spreadsheet for now.
- **Event markers on Earned**, derived from signup links (a link's event date), so a spike can be read as "after the
  Fall community fair" without a separate events table.
