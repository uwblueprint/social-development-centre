# Launch seed: backend gaps

What the starter data ([launch/starter-data.md](../launch/starter-data.md),
`supabase/seed/launch_defaults.sql`) works around. None of these block launch; each says what the seed does instead.

## 1. No rule for a high-value gift

Conditions are tags and join dates only (`validate_conditions`, `automatic_email_matches`). Nothing can say "paid
$1,000 or more", and tiers aren't conditions yet either (backend-needed.md, section 5).

- **The seed instead:** a Leadership donor tag that an admin adds by hand. Adding it starts the leadership thank-you,
  which waits for review. The general thank-you skips anyone with the tag.
- **Limit:** if the tag is added more than a day after someone joins, they'll already have the general thank-you.
- **To build:** a condition on lifetime or single-payment amount, read from `payments`, or a tier condition.

## 2. No way to tell who renews through PayPal

The renewal reminder says the membership renews on its own. That's only true for someone with an active PayPal
subscription, and conditions can't see `subscriptions`.

- **The seed instead:** the email skips Paid cash and Ride for Refuge. Someone an admin adds without either tag would
  still get it, wrongly.
- **To build:** a condition "pays online" (an active subscription), or a trigger on the subscription itself.

## 3. The renewal reminder goes once

Every automatic email starts from one event, and there are no recurring emails (PM, 9 Nov 2026). The reminder starts
from joining, so it goes before the first renewal and never again.

- **To build:** a trigger a set time before `memberships.ends_at` (e.g. "30 days before renewal"). That would also
  time it exactly to the renewal date instead of 11 months after joining.

## 4. Replies don't reach SDC

Emails go out from sdcentre@uwblueprint.org (automatic-emails.md, Sending), and the Reply-to setting is demo only
(settings.md). A reply lands in an inbox SDC doesn't read.

- **The seed instead:** each email asks people to write to suhanya@waterlooregion.org.
- **To build:** the Reply-to setting, stored once for SDC like the footer, and used by the sender.

## 5. "Do not contact" is only as strong as each email's rules

The tag has no meaning to the sender. The seed puts it in every starter email's "Doesn't have tag", but an email
someone writes later won't have it unless they add it (the Automatic emails guide tells them to).

- **To build, if SDC wants it:** treat the tag like an unsubscribe in `email_candidate_state.emailable`, or add it to
  new emails' conditions by default.

## 6. The footer's member line on non-member emails

`nonMemberFooter` drops the member line from emails to people who aren't members. It matched only the default
wording, so the seed's wording ("You are receiving this email because you are an SDC member.") would have reached
referred friends and people who had just cancelled. Fixed in the same change: it now matches both wordings. A
footer reworded again in Settings keeps its own words, as before.
