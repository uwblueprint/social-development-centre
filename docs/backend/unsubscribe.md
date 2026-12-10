# Unsubscribe and cancel membership

Two public pages behind the links in SDC's emails, both on the person's `people.unsubscribe_token` (the same token `/refer/<token>` uses). No sign-in: `signInPathFor` in `src/features/auth/portals.ts` lets `/unsubscribe/*` and `/cancel/*` through. Opening either page changes nothing, because email scanners open links. Every change is a button press.

Design screens: `src/app/design/unsubscribe/` and `src/app/design/cancel-membership/`. Flow: the "Unsub flow" FigJam board (https://www.figma.com/board/jvbGjJ6Wb3CZIOjTB6x81Z/Unsub-flow). Copy: "SDC Unsubscribe & Cancel Membership — Step Copy" (https://claude.ai/artifact/9oi6VCBrW5R1xkz3uA9DzV).

Every email's footer has Unsubscribe. Current members also get Refer and Cancel membership (`src/features/automatic-emails/render.ts`, when `can_refer`).

## `/unsubscribe/<token>`

- **Opening it** (`src/features/unsubscribe/load.ts`) reads `people.unsubscribed_at`, `memberships.ends_at`, `tiers.name` and the person's `active` row in `subscriptions` with the secret key, server-side. No RPC returns this yet (see `unsubscribe_page` below). Without `SUPABASE_SECRET_KEY`, or if the read fails, the page still works: it opens on "Unsubscribe from SDC emails" and leaves out the membership line.
- **Unsubscribe / Resubscribe** (`src/features/unsubscribe/actions.ts`): `unsubscribe_by_token(p_token uuid) returns text` and `resubscribe_by_token(p_token uuid) returns text`, both granted to anon (`20261021021813_member_directory.sql`). Null means the token is nobody's, and the page shows "This link doesn't work". Both are safe to repeat; the button also ignores a second click while the first is in flight.
- **"Mind telling us why you are unsubscribing?"** (optional, one answer: `too-many`, `not-relevant`, `done` from `src/features/unsubscribe/reasons.ts`). After `unsubscribe_by_token` succeeds, `unsubscribe` calls `give_unsubscribe_reason(p_token uuid, p_reason text) returns boolean` (anon, `20261202002300_unsubscribe_why.sql`), which sets `people.unsubscribe_why`. It saves only a member's own unsubscribe (`unsubscribe_reason = 'self'`), only the first answer, and returns false for an unknown token or answer. A failure is logged and never undoes or hides the unsubscribe. One-click and admin unsubscribes store no answer. Anything that clears `unsubscribed_at` (resubscribing, `delete_people`) clears it through the `unsubscribe_why_cleared` trigger.
- **States:** an unknown token shows "This link doesn't work"; someone already unsubscribed opens on "You're unsubscribed from emails"; a failed call is a toast and the page stays where it was.
- **The membership line** says only what the record supports:
  - an active PayPal subscription with a renewal date in the future: "Your <tier> membership is still active and renews on <date>." The date is `subscriptions.next_billing_at`, else `memberships.ends_at`.
  - a member with no active subscription (added by hand, imported) or a date in the past: "Your <tier> membership is still active."
  - no tier (`memberships.tier_id` null): "Your membership is still active…"
  - not a member: no line.
- **Cancel membership** shows on the unsubscribed page for members and opens `/cancel/<token>`.
- **One-click unsubscribe** (RFC 8058): `POST /unsubscribe/<token>/one-click` unsubscribes and answers 200; a GET does nothing (405), so link scanners can't trigger it. Every email with an unsubscribe link (automatic emails, cancellation emails, referral invites with their invite token) carries, from `unsubscribeHeaders` in `src/features/automatic-emails/sender.ts`:
  ```
  List-Unsubscribe: <https://…/unsubscribe/<token>/one-click>
  List-Unsubscribe-Post: List-Unsubscribe=One-Click
  ```
  The footer link keeps pointing at the page.

## `/cancel/<token>`

Built in #104 (`20261129000000_cancel_membership.sql`). Cancelling ends the membership at once (client, 27 Nov; confirmed 29 Nov). Rejoining is joining again at `/join`: a new membership and a new payment.

- **The flow** (`src/features/cancel-membership/CancelFlow.tsx`): "What's the main reason you're cancelling?" (optional: too many emails, too expensive, no longer involved), then Confirm cancellation, then the cancelled page. Keep membership leaves without changing anything. Fees aren't refunded, so the page has no refund line.
- **Opening it** (`src/features/cancel-membership/load.ts`) reads the person's membership and their latest row in `membership_cancellations`, for the member-since and cancelled months. A token that's nobody's, or someone who was never a member, gets "This link doesn't work". Someone who already cancelled opens on the cancelled page.
- **Confirm cancellation** calls `cancelByToken` (`src/features/payments/actions.ts`). It cancels any live PayPal subscription (pending ones too) through `end_paid_membership`, then calls `cancel_by_token(p_token, p_reason)` (service role) for members with no subscription. Safe to repeat.
- **Pay less instead** (the "too expensive" answer, `20261210000100_pay_less.sql`, `payLess.ts`, `actions.ts`): see below.
- **Ending a membership** (`end_membership`) deletes the `memberships` row, writes `membership_cancellations` (joined date, tier, source `member` / `admin` / `paypal`, reason), adds a `cancelled` event to the timeline and, unless an admin did it, notifies admins (the "cancels" type) with the reason. People lists cancelled people under its Cancelled view.

### Pay less instead

A member who answers "It's too expensive right now" is offered the next tier down beside their current plan. Choosing it never cancels anything: it moves their one PayPal subscription to the lower tier's plan, so they can't be charged twice, and no end date is touched. Migrations `20261210000100_pay_less.sql` and `20261210000110_pay_less_requests.sql`.

- **Who is offered it** (`pay_less_offer(p_token)`, service role): a member whose subscription is `active`, doesn't pay for a gifted membership, is on a plan in `tier_plans`, and is charged next more than two days from now, when an offered tier costs less than what they pay now (the plan's price, not the tier's price today). The offer is the closest cheaper tier, by price then order. Everyone else (lowest tier, cash or e-transfer, gifting, a failing payment, already cancelled) goes straight to Confirm cancellation as before. The offer never goes away because of an earlier try: they can always try again or cancel.
- **Opening `/cancel/<token>` writes nothing and never calls PayPal.**
- **Confirm plan change** (`switchTierByToken`): checks the tier is still the one offered, finds or makes its yearly plan (`planFor`), checks with PayPal that the plan charges exactly that price, saves the request (`request_tier_change`, one row per subscription in `tier_change_requests`), then asks PayPal to revise the subscription (`POST /v1/billing/subscriptions/{id}/revise`) and sends them to PayPal to approve. A failure anywhere is a toast and nothing changes.
  - **Limit:** five starts an hour per subscription; the sixth gets "Something went wrong. Try again." and PayPal isn't called.
  - **Idempotency:** the revise carries `PayPal-Request-Id: revise-<request id>`. The same change started again within the hour keeps its id and return token, so it is one PayPal request.
  - **PayPal never gets the person's token.** Its return and cancel links are `/cancel/plan/<return token>`, the request's own token, good for that page only. The browser tab remembers its cancel page in session storage to get back to it.
- **Back from PayPal** (`/cancel/plan/<return token>`, `PlanReturn.tsx`, `loadPlanReturn`): read only. It says "You've switched to <tier>" only when they arrived on the return link and PayPal has the subscription active on the plan they asked for. Anything else shows "PayPal hasn't confirmed your plan change…" with Go back to their cancel page (or, in another browser, "Open Cancel membership from your latest SDC email."). PayPal's Cancel (`?paypal=cancelled`) goes straight back to the offer and never says switched. PayPal is only asked for a day after the request, and never for an expired request or a subscription that isn't active.
- **The tier changes at the renewal**: the sale webhook calls `apply_tier_change(subscription, amount, currency)` before recording the sale. A sale for exactly the requested amount in CAD moves `subscriptions.tier_id`, `paypal_plan_id` and `expected_amount_cents` and `memberships.tier_id`, adds a `tier_chosen` timeline event, and deletes the request; the payment is recorded on the new tier. Any other sale, a repeat, a sale after a cancel or for an expired request changes nothing. So the tier follows what PayPal actually charged, whether or not they came back to the page.
- **A request's lifetime**: until 14 days after the charge it was made for (PayPal's retries of a failed charge end by then), and never more than 400 days. It can't be shorter: an approved change waits for the next yearly charge.
- **Manual tiers**: someone PayPal bills keeps PayPal's tier (`20261202001700`). The change clears `tier_set_by_manual` and `tier_before_manual`, so nothing later puts back a tier a manual payment had set.
- **Until the renewal** People still shows the old tier; the request row is the only record. There is no undo on the page.
- **Deploy order**: both migrations first (safe under the old code), then the code.
- **Not run against PayPal**: the revise call, its idempotency header, its approval page and what PayPal reports afterwards are from PayPal's docs only. Do one sandbox switch before relying on it ([payments.md](./payments.md), "Testing").
- **Tests**: `supabase/tests/pay_less.test.sql`, `tests/pay-less.unit.spec.ts`, `tests/cancel-pay-less.spec.ts` (demo data: run `pnpm dev` without Supabase keys; `?demo=lowest` on `/cancel/<any uuid>`, `?demo=switched` on `/cancel/plan/<any uuid>`).

## Test it on sdc-dev

1. In the Supabase SQL editor, find a token: `select unsubscribe_token, email, unsubscribed_at from people where email = '<a test address>';`
2. Open `http://localhost:3000/unsubscribe/<unsubscribe_token>` with `.env.local` pointing at sdc-dev (`SUPABASE_SECRET_KEY` set). Don't sign in.
3. Press Unsubscribe. `people.unsubscribed_at` is set and `unsubscribe_reason = 'self'`. Reload: the page opens on "You're unsubscribed from emails".
4. Press Resubscribe: both columns clear and a toast confirms.
5. Change one character of the token: "This link doesn't work".
6. For the membership line, use a member, someone with a tier, and someone without a membership.
7. One-click: `curl -X POST http://localhost:3000/unsubscribe/<token>/one-click` returns 200 and unsubscribes them.
8. Cancel: open `/cancel/<token>` for a member, pick a reason and confirm. The `memberships` row is gone, `membership_cancellations` has the reason, and the person shows under People's Cancelled view. `supabase/tests/cancel_membership.test.sql` covers the database side.

## Not built

1. **Showing the unsubscribe answer in People.** The answer is stored (`people.unsubscribe_why`, see above), but the panel has no design or copy for it yet.
2. **Left from the cancel flow's lower-tier offer**: an undo after switching, the "Keep your plan" step and each tier's benefits (the design has them), an offer for members who pay for a gifted membership, and telling admins or the member by email when a tier changes.
3. **A confirmation email to the member who cancelled.** Owners and scope: [checklist.md](../launch/checklist.md).
4. **`unsubscribe_page(p_token uuid)`** (optional, a cleanup). It returns `(unsubscribed boolean, is_member boolean, tier_name text, renews_on date)` and is granted to anon, so the page stops needing the secret key to open.
5. **No pause.** Dropped after the 27 Nov client meeting: membership is one annual payment, so there is no pause or restart.
