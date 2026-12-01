# Unsubscribe and cancel membership: what the design needs from the backend

Design screens: `src/app/design/unsubscribe/` (the email flow) and `src/app/design/cancel-membership/` (its own
flow). Demo data is in `src/app/design/unsubscribe/data.ts`; its types are the contract the screens read. Flow: the "Unsub flow" FigJam board (https://www.figma.com/board/jvbGjJ6Wb3CZIOjTB6x81Z/Unsub-flow).
Copy: "SDC Unsubscribe & Cancel Membership — Step Copy" (https://claude.ai/artifact/9oi6VCBrW5R1xkz3uA9DzV).
Jesse's `origin/jesse/email-links` branch already has unsubscribe tokens (`openLink`, `unsubscribe`,
`resubscribe`, `giveUnsubscribeReason`); reuse those where they fit.

Items marked **new** aren't on Jesse's branch.

## The real page: `/unsubscribe/<token>` (live)

Every automatic email's Unsubscribe link opens it (`src/features/automatic-emails/render.ts`). CASL needs it to work, so it's public: `signInPathFor` in `src/features/auth/portals.ts` lets `/unsubscribe/*` through without a session.

- **Token:** `people.unsubscribe_token`, the same person token `/refer/<token>` uses.
- **Opening it** (`src/features/unsubscribe/load.ts`) reads `people.unsubscribed_at`, `memberships.ends_at`, `tiers.name` and the person's `active` row in `subscriptions` with the secret key, server-side, and changes nothing. No RPC returns this yet (see `unsubscribe_page` below). Without `SUPABASE_SECRET_KEY`, or if the read fails, the page still works: it opens on "Unsubscribe from SDC emails" and leaves out the membership line.
- **Unsubscribe / Resubscribe** (`src/features/unsubscribe/actions.ts`): `unsubscribe_by_token(p_token uuid) returns text` and `resubscribe_by_token(p_token uuid) returns text`, both granted to anon (`20261021021813_member_directory.sql`). Null means the token is nobody's, and the page shows "This link doesn't work". Both are safe to repeat; the button also ignores a second click while the first is in flight.
- **States:** an unknown token shows "This link doesn't work"; someone already unsubscribed opens on "You're unsubscribed from emails"; a failed call is a toast and the page stays where it was.
- **The membership line** says only what the record supports:
  - an active PayPal subscription with a renewal date in the future: "Your <tier> membership is still active and renews on <date>." The date is `subscriptions.next_billing_at`, else `memberships.ends_at`.
  - a member with no active subscription (added by hand, imported) or a date in the past: "Your <tier> membership is still active."
  - no tier (`memberships.tier_id` null): "Your membership is still active…"
  - not a member: no line.
- **One-click unsubscribe** (RFC 8058): `POST /unsubscribe/<token>/one-click` unsubscribes and answers 200. Nothing points at it yet. The sender (`src/features/automatic-emails/sender.ts`) sends only `List-Unsubscribe: <https://…/unsubscribe/<token>>`, which opens this page in a browser and works. For Gmail's and Yahoo's one-click button, change it to:
  ```
  List-Unsubscribe: <https://…/unsubscribe/<token>/one-click>
  List-Unsubscribe-Post: List-Unsubscribe=One-Click
  ```
  The footer link keeps pointing at the page.

### Hidden on the real page until the backend exists

The design (`/design/unsubscribe`) shows both on demo data.

1. **"Mind telling us why you are unsubscribing?"** Nothing stores the answer: `people.unsubscribe_reason` only takes `self | admin | complaint | imported`, and Jesse's `give_unsubscribe_reason` and `subscription_events.reason` don't exist on main. To turn it on, build:
   - `people.unsubscribe_why text check (unsubscribe_why in ('too-many', 'not-relevant', 'done'))`, cleared by `resubscribe_by_token`. Alternatively, write it to the `unsubscribed` row in `member_events`.
   - `give_unsubscribe_reason(p_token uuid, p_reason text) returns boolean`: security definer, granted to anon. It sets the answer only while the person is unsubscribed and returns false for an unknown token or reason. Alternatively, add `p_reason text default null` to `unsubscribe_by_token`.
   - Show it on the person's panel in People.

   Then pass `askReason` in `src/app/unsubscribe/[token]/page.tsx` and send the answer from `unsubscribe` in `actions.ts`.
2. **"Cancel membership"** on the unsubscribed page. There's no way to cancel by token: `end_paid_membership(p_subscription_id, p_cancelled_by)` is server-only and doesn't cancel at PayPal. Build:
   - `cancel_by_token(p_token uuid, p_reason text default null)`, a server action using the secret key. It must:
     - cancel the PayPal subscription (`POST /v1/billing/subscriptions/{id}/cancel`, treating "already cancelled" as success),
     - then call `end_paid_membership`, so benefits and voting end immediately (client decision, 27 Nov),
     - work for members without a subscription (just delete the membership),
     - be safe to repeat,
     - notify admins (`notifyAdmins`, the "cancels" type).
   - It returns `ActionState` and powers the cancel-membership flow (`/design/cancel-membership`), which needs a real route (for example `/cancel/<token>`).

   Then pass `cancelHref` to `UnsubscribeFlow` for members.
3. **`unsubscribe_page(p_token uuid)`** (optional, a cleanup). It returns `(unsubscribed boolean, is_member boolean, tier_name text, renews_on date)` and is granted to anon, so the page stops needing the secret key to open.

### Test it on sdc-dev

1. In the Supabase SQL editor, find a token: `select unsubscribe_token, email, unsubscribed_at from people where email = '<a test address>';`
2. Open `http://localhost:3000/unsubscribe/<unsubscribe_token>` with `.env.local` pointing at sdc-dev (`SUPABASE_SECRET_KEY` set). Don't sign in.
3. Press Unsubscribe. `people.unsubscribed_at` is set and `unsubscribe_reason = 'self'`. Reload: the page opens on "You're unsubscribed from emails".
4. Press Resubscribe: both columns clear and a toast confirms.
5. Change one character of the token: "This link doesn't work".
6. For the membership line, use a member, someone with a tier, and someone without a membership.
7. One-click: `curl -X POST http://localhost:3000/unsubscribe/<token>/one-click` returns 200 and unsubscribes them.

### Jesse's branch

Jesse's branch (`origin/jesse/email-links`, `bea43a2`) used `open_link`, `unsubscribe_by_link`, `resubscribe_by_link` and `give_unsubscribe_reason`. None of them exist on main. The live page uses the two `*_by_token` functions above.

## Opening the pages
- Both footer links carry the per-recipient token. No sign-in: the token says who it is.
- Footer link 1 opens the email page; footer link 2 ("Cancel membership") opens the cancel-membership
  flow. "Cancel membership" on the unsubscribed page opens the same flow.
- Opening a page never changes anything (email scanners open links). Every change is a button press.
- Each page needs: first name, email, member or not, subscribed or not, and for members the tier
  name, yearly price, renewal date (12 months after joining or the last renewal), member-since date and status
  (active / cancelled), and the list of tiers with prices (per year) (and what each includes, once SDC says).
- An unknown or broken token shows Jesse's "This link doesn't work" page.

## Unsubscribe page
- Whether the person is a member comes from their record via the token, never from the URL.
- "Mind telling us why you are unsubscribing?" (optional, one answer): too many emails / not relevant / no longer involved. Store the
  answer with the unsubscribe (Jesse's `subscription_events.reason`, via `giveUnsubscribeReason`).
- "Unsubscribe": Jesse's `unsubscribe(token)`. Legally required voting notices still send.
- After it, the page says what happened and what didn't ("You're unsubscribed from emails. Your <tier> membership is still active and renews on <date>."), so it needs the tier and renewal date from the token's record. Resubscribe is the main button; "Cancel membership" is a quiet link.
- Resubscribe: Jesse's `resubscribe(token)`.

## Cancel-membership flow
- "What's the main reason you're cancelling?" (optional, one answer): too many emails / too expensive / no longer
  involved. Store it with whatever they do next, including the cancellation.
- Too many emails: unsubscribes from emails only (same as the unsubscribe page's "Unsubscribe").
- **Switch to a lower tier (new):** `change_tier(token, tierId)`. Takes effect at the next yearly renewal; the
  current year stays at the current tier. Undoable until then (`change_tier` back to the current tier).
- **No pause.** Dropped after the 27 Nov client meeting: membership is one annual payment, so there is no pause or restart.
- **Cancel (new):** `cancel_membership(token, reason?)`. (The design dropped the copy doc's free-text note; add
  `note?` back if SDC keeps it.) Cancelling takes effect immediately: set the membership's end to now, cancel the
  PayPal subscription so it doesn't renew, and benefits and voting end at once. Fees are non-refundable, so the page has no refund line. The page does not mention a confirmation email; whether to send one is SDC's call.
  The confirm step's Confirm cancellation is a form with the kit `SubmitButton` (spinner while pending): make
  `cancel_membership` its server action, returning `ActionState`, and go to the cancelled page on success.
- The cancelled page shows the member-since month and the month they cancelled (today).

## When the flow ends (FigJam: "End")
- Update the member's panel in the admin portal: membership status, subscribed or not, the
  reason and the cancel note.
- **Admin alert (new):** tell SDC staff when someone cancels (and, to confirm with SDC, when someone switches tier).
