# Unsubscribe and cancel membership

Two public pages behind the links in SDC's emails, both on the person's `people.unsubscribe_token` (the same token `/refer/<token>` uses). No sign-in: `signInPathFor` in `src/features/auth/portals.ts` lets `/unsubscribe/*` and `/cancel/*` through. Opening either page changes nothing, because email scanners open links. Every change is a button press.

Design screens: `src/app/design/unsubscribe/` and `src/app/design/cancel-membership/`. Flow: the "Unsub flow" FigJam board (https://www.figma.com/board/jvbGjJ6Wb3CZIOjTB6x81Z/Unsub-flow). Copy: "SDC Unsubscribe & Cancel Membership — Step Copy" (https://claude.ai/artifact/9oi6VCBrW5R1xkz3uA9DzV).

Every email's footer has Unsubscribe. Current members also get Refer and Cancel membership (`src/features/automatic-emails/render.ts`, when `can_refer`).

## `/unsubscribe/<token>`

- **Opening it** (`src/features/unsubscribe/load.ts`) reads `people.unsubscribed_at`, `memberships.ends_at`, `tiers.name` and the person's `active` row in `subscriptions` with the secret key, server-side. No RPC returns this yet (see `unsubscribe_page` below). Without `SUPABASE_SECRET_KEY`, or if the read fails, the page still works: it opens on "Unsubscribe from SDC emails" and leaves out the membership line.
- **Unsubscribe / Resubscribe** (`src/features/unsubscribe/actions.ts`): `unsubscribe_by_token(p_token uuid) returns text` and `resubscribe_by_token(p_token uuid) returns text`, both granted to anon (`20261021021813_member_directory.sql`). Null means the token is nobody's, and the page shows "This link doesn't work". Both are safe to repeat; the button also ignores a second click while the first is in flight.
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
- **Ending a membership** (`end_membership`) deletes the `memberships` row, writes `membership_cancellations` (joined date, tier, source `member` / `admin` / `paypal`, reason), adds a `cancelled` event to the timeline and, unless an admin did it, notifies admins (the "cancels" type) with the reason. People lists cancelled people under its Cancelled view.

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

1. **"Mind telling us why you are unsubscribing?"** The design (`/design/unsubscribe`) asks it; the real page hides it (`askReason`). Nothing stores the answer: `people.unsubscribe_reason` only takes `self | admin | complaint | imported`. To turn it on, build:
   - `people.unsubscribe_why text check (unsubscribe_why in ('too-many', 'not-relevant', 'done'))`, cleared by `resubscribe_by_token`. Alternatively, write it to the `unsubscribed` row in `member_events`.
   - `give_unsubscribe_reason(p_token uuid, p_reason text) returns boolean`: security definer, granted to anon. It sets the answer only while the person is unsubscribed and returns false for an unknown token or reason. Alternatively, add `p_reason text default null` to `unsubscribe_by_token`.
   - Show it on the person's panel in People.

   Then pass `askReason` in `src/app/unsubscribe/[token]/page.tsx` and send the answer from `unsubscribe` in `actions.ts`.
2. **The cancel flow's offers.** The design offers "unsubscribe from emails instead" for too many emails, and **switch to a lower tier** for too expensive. The real flow leaves both out. Switching needs `change_tier(token, tierId)`, taking effect at the next yearly renewal and undoable until then, which also means moving the PayPal subscription to the lower tier's plan.
3. **A confirmation email to the member who cancelled.** Owners and scope: [checklist.md](../launch/checklist.md).
4. **`unsubscribe_page(p_token uuid)`** (optional, a cleanup). It returns `(unsubscribed boolean, is_member boolean, tier_name text, renews_on date)` and is granted to anon, so the page stops needing the secret key to open.
5. **No pause.** Dropped after the 27 Nov client meeting: membership is one annual payment, so there is no pause or restart.
