# Unsubscribe and cancel membership: what the design needs from the backend

Design screens: `src/app/design/unsubscribe/` (the email flow) and `src/app/design/cancel-membership/` (its own
flow). Demo data is in `src/app/design/unsubscribe/data.ts`; its types are the contract the screens read. Flow: the "Unsub flow" FigJam board (https://www.figma.com/board/jvbGjJ6Wb3CZIOjTB6x81Z/Unsub-flow).
Copy: "SDC Unsubscribe & Cancel Membership — Step Copy" (https://claude.ai/artifact/9oi6VCBrW5R1xkz3uA9DzV).
Jesse's `origin/jesse/email-links` branch already has unsubscribe tokens (`openLink`, `unsubscribe`,
`resubscribe`, `giveUnsubscribeReason`); reuse those where they fit.

Items marked **new** aren't on Jesse's branch.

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
