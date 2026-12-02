# Referrals: backend

A member refers a friend from an email. The page is `/refer/<token>` (`src/app/refer/[token]/`), built from `src/features/referrals/`; `/design/referrals` shows the same component on demo data. Copy is placeholder (`src/features/referrals/copy.ts`) until Gaurav signs it off. Database: `supabase/migrations/20261120000000_referrals.sql`.

## Flow
1. Every member email's footer has a **Refer a friend** link: `/refer/<token>`, where `token` is the member's person token, `people.unsubscribe_token` (the same one the Unsubscribe link uses). No sign-in: the token is the proof. The footer adds it to every email to a current member, with words admins choose ([settings.md](./settings.md#email-footer)).
2. The page calls `referral_page(token)`: the referrer's first name, or no row (shown as "This link doesn't work") when the token isn't a current member's.
3. The member enters the friend's name and email and picks **Email them for me** or **I'll send it myself**. Server action `referFriend` (`src/features/referrals/actions.ts`) → `refer_friend(token, name, email, send_email)`.
4. The friend's link is `/join?ref=<referral id>`: the join page, which names the member in its heading. Joining through it credits the referral, at whatever address the friend joins with ([join.md](./join.md)).
5. **Complete when the friend becomes a member.** The `membership_started` trigger (last replaced in `20261130000000_join.sql`) links, in order: the referral whose link they joined through (`join_requests.referral_id`, whatever address they paid with), else the one they used on the intake form (latest submission with their address), else the earliest open referral of their address. It records `referral_joined` for the referrer. The automatic emails engine sends the referrer's thank-you from that event (trigger `referral_joins`). Nothing else emails the referrer.

## `refer_friend` results
| status | When | Page shows |
|---|---|---|
| `unknown_link` | Token isn't a current member's | This link doesn't work |
| `invalid_name` | Empty, over 80 characters, or contains `< > / \ : @`, control characters or invisible formatting characters (e.g. right-to-left overrides) | Field error |
| `invalid_email` | Not one plain address (no separators or quotes; domain of letters, digits, dots, hyphens), or over 254 characters | Field error |
| `own_email` | The referrer's own address | Field error |
| `limit` | Ten new referrals in the last 24 hours | Form error |
| `emailed` | Member chose email, for a new referral or one they had only copied the link for | "Thanks for inviting {name}" |
| `message` | Member chose to send it, or a repeat referral (`referred_on` set): any repeat except the first ask for an email | The message with the friend's link |

## Rules
- **Never reveals anything about the friend.** Already a member, unsubscribed, bounced or suppressed: the same `emailed` answer, and `invite_requested_at` stays empty, so nothing is sent.
- **At most one referral email per friend address, ever, whoever refers them** (CASL's refer-a-friend exemption, to confirm with SDC; and no group of members can bombard one address). Enforced by the unique index `referrals_one_invite_per_address`. A second member referring the same friend still gets their own referral (and credit if the friend joins through their link), just no second email. A repeat referral by the same member returns the same referral and link.
- **Copy link, then Send invite** (`20261202000400_refer_invite_after_link`): the referral Copy link made is asked to email the friend under the same rules as a new one (same lock, same test, `emailed` either way), and doesn't count toward the daily limit. `referrals.invite_asked_at` records that the member asked, whether or not the email could go; once it's set, every later ask answers `message`, so asking twice can't show who can't be emailed. That includes a request withdrawn later: the same member isn't asked again, another member's referral can be. Referrals made before this migration don't record whether the member copied or sent, so all of them count as asked: a Send invite for one answers `message` and sends nothing.
- **SDC's email to the friend never includes the name the member typed** ("Hi," not "Hi Sam,"), so the name can't carry a link into an email from SDC. The member's own copied message does include it.
- **Ten new referrals per referrer per day.** Repeats don't count. Serialized per referrer, so parallel requests can't pass it.
- **Credit:** the link they used, else the earliest referral of their address. One referral per person, ever (rejoining doesn't credit twice). Two people joining at once through one forwarded link: the first takes it.

## Member emails
- **Footer:** done (#99): **Refer a friend** → `/refer/<unsubscribe_token>`, after Unsubscribe.
- **Don't configure a "Member refers someone" (`refers`) email** for SDC: the decision is to email the referrer only when their friend joins.

## Invite emails
- **Sent right away.** When `refer_friend` answers `emailed`, the `referFriend` action sends what's due once the response has gone (`sendReferralInvites`, `src/features/referrals/invites.ts`). The daily run (`/api/automatic-emails/run`) sends any that failed, five at a time.
- **Claimed, then marked sent.** `claim_referral_invites(p_limit)` (service role) keeps other runs off an invite for 15 minutes; `mark_referral_invite_sent(referral_id)` records it once it has gone. One that failed, or whose run died, is claimed again after that, behind any not tried yet. If a run dies, or the database can't record it, after the email left, that invite can go twice.
- **Withdrawn** (`withdraw_referral_invites`: `invite_requested_at` cleared, so a later referral can ask again) when the friend can no longer be emailed (joined, unsubscribed, bounced or suppressed since) or the invite has waited three days without going. The member isn't told. `claim_referral_invites` and `refer_friend` both run it; one being sent right now is left alone.
- **The referrer's name** is left out ("An SDC member invited you") when it's empty or could read as a link or hide characters (a dot followed by a letter, `< > / \ : @`, control or invisible characters): the join form doesn't check names, and this email goes out under SDC's name. "J.R. Smith" is caught by the same rule.
- **The email** (`renderInvite`) uses the design's words (`/design/referrals/email`): it greets with "Hi there," (never the typed name), names the referrer in full and links to `/join?ref=<referrals.id>`.
- **Its footer** is the Settings footer as admins wrote it, so SDC's name and mailing address are always there, with three changes: the default sentence "You're getting this because you're an SDC member." is removed, the refer and cancel links drop out, and a last line says why the friend got it. If admins reword the member sentence, their wording stays in the invite.
- **The friend's unsubscribe link** is `/unsubscribe/<referrals.invite_token>`, the same page members use. A friend who has joined since is unsubscribed or resubscribed as that person. Otherwise `unsubscribe_by_token` puts the address on the suppression list (no member's referral emails it again, and they start unsubscribed if they join) and `resubscribe_by_token` takes it off; an address deleted at its owner's request stays on: the page shows it as unsubscribed, and Resubscribe answers "This link doesn't work". If the referrer's person record is ever deleted, the referral goes with it (`on delete cascade`) and the link stops working: whoever builds real deletion should keep the referral.
- **The daily retry** runs last in `/api/automatic-emails/run`, five at a time, only if the run has time left and nothing earlier in it failed.
- Outside production, only `EMAIL_TEST_ALLOWLIST` addresses really get one; the rest are logged and recorded as sent.

## Design additions (Justin, Nov 2026)
From the PM's notes. The layout now runs at `/refer/[token]` ([The redesigned page](#the-redesigned-page-nov-2026)). The backend asks below are not built unless a line says so.

### Member page layout (`/design/referrals`)
One banner, centred on the page (the join page's doodle pattern under the green gradient): "Share SDC
referral". Then two steps: **Recipient's full name** and **Recipient's email address** with **Next** (it waits
for both, with a tooltip saying what's missing); then **Send email invite** beside their email, "or", and that
friend's invite link with **Copy link** (**Share** on phones and tablets), and **Send another referral** once
something has gone out. After Send email invite, the banner says "Thank you! We've emailed … an invite." The
step is in the URL (`?step=how`). Every edge case is a State lab switch (`states.ts`). To ship it, port the layout into
`src/features/referrals/ReferPage.tsx`.

The design changes two things the backend needs to know about:

- **No message to write.** "Email them for me" sends SDC's standard email (an earlier draft let the member
  customize it; it was dropped, so the "no member text in SDC's email" rule above stays as it is).
- **I'll send it myself** shows the invite link with **Copy link** (no separate "message" step). Copy link
  waits for the name and email, calls `refer_friend` with `delivery = 'self'` so the referral is tracked
  against that email, then copies that friend's own link.
- **The form asks for the friend's full name** (not just their first name) and email address. `refer_friend`
  takes the same two things today (`p_name`, `p_email`), but anything that greets the friend by name (SDC's
  invite email, the join page) should use only the first word, e.g. "Hi Priya", not "Hi Priya Sharma". The
  name is capitalized as it's typed (the first letter of each word).

### The friend's first name

The member types the friend's name however they like: "Priya", "Priya Patel", "Dr. Priya Patel", "dr priya". The invite email greets the friend by first name, and the member's page thanks them by it, so both need the same rule (`firstNameOf` in `src/app/design/referrals/data.ts`):

- Drop leading titles, with or without a full stop and in any case: Mr, Mrs, Ms, Miss, Mx, Dr, Prof, Professor, Rev, Sir, Madam, Dame.
- Use the first word that's left.
- If a title leaves only one word ("Dr. Patel"), keep the title: we can't tell a first name from a last name.
- Keep the case as typed.

Store the name as typed too; admins see it in full.

### Where a referral link goes: the join page
Built (#106). A referral link opens the join page, not the intake form: `friendLinkPath()`
(`src/features/referrals/types.ts`) builds `/join?ref=<referral id>`. The page looks up the inviting
member's first name with `join_referrer(p_referral_id)` for its heading, `begin_join` keeps the referral on
`join_requests.referral_id` through PayPal, and `membership_started` credits it once they pay (step 5 of the
flow). The `via=referral&ref=<code>` form from the design was dropped: the referral id is the code.

### How links work (Justin, Nov 23)
Researched against common referral programs (Dropbox, Uber: one lasting link per person) and invite links
(Discord, Slack: per-invite links you can reset). The design:

- **One link per member and friend email, no general link.** Copy link (or Send invite) creates the
  referral and its link the first time; doing it again for the same email returns the same link (already
  how `refer_friend` works). Every link is tied to an email, so every join is tracked. The member's general
  link from an earlier draft is gone. The link shows as soon as the friend's email is typed, before Copy
  link records anything, so the backend needs a way to give that email's link up front (for example a
  `referral_link_preview(token, email)` that returns the code the referral will get, or creates a draft
  referral) and to record the referral with that same code on Copy link.
- **A 30-day credit window, not an expiring link.** The link keeps working (a friend who opens it in week
  five can still join), but it only counts as the member's referral if they join within 30 days of the
  referral. The page says so after Send invite ("If they join within 30 days, it counts as your
  referral."). Backend: check
  `joined_at - referred_at <= 30 days` when crediting; after that the join is a normal one.

- **Send another referral.** Shown only after Send invite or Copy link; clears the form for the next
  person, who gets their own referral and link. No backend change.

### Edge cases (`/design/referrals/states`)
Every state of the form, live, is laid out at `/design/referrals/states`. What the page does, and the rule
the backend needs for each:

| Case | What the member sees | Backend rule needed |
|---|---|---|
| Copy fails after the referral is recorded (Safari blocks a copy after a network wait) | The link stays, selected, with "copy it yourself"; Copy link copies again without recording twice | Recording with `delivery = 'self'` is idempotent for the same member and email (returns the same link) |
| Typo in the email (`priya@gmial.com`) | "Did you mean priya@gmail.com?" under the field, before sending | None; the suggestion is client-side only |
| Two members invite the same person | Each member sees a normal "Invitation sent" (nothing about the other) | Only the first is emailed. Credit goes to the link they join through; if they join with no link, to the earliest invite for that email |
| Friend joins without any link | Nothing on the member page | At join, match the new member's normalised email to an open referral and credit it |
| Ten referrals in a day | "You've referred 10 people today. Try again tomorrow." under the email row | The daily limit stays (see "Daily limit" below) |
| Same person, different spelling (`Sam+sdc@`, `SAM@`, `s.am@gmail.com`) | Treated as already invited | Compare normalised emails: lower case, trimmed, no `+tag`, no dots in Gmail names. Email the address as typed |
| Changing the choice after an error | The old error or result clears; what's typed stays | None |
| Already a member, unsubscribed, or invited by someone else | A normal "Invitation sent", so the form reveals nothing | Never email an unsubscribed person (CASL); still record the referral so a later join can be credited |

### Daily limit
The PM decided to keep the limit (Nov 23): ten new referrals per member per day, because the page works
without signing in. Justin's design had dropped it; the page shows `refer_friend`'s `limit` result as a
thank-you note under the email row, and Send email invite and a new link wait until tomorrow (with why in a
tooltip). One email per address, ever, also stays.

### A link isn't limited to one person (Justin, Nov 26)
Many people can join with the same link, and each one counts as the member's referral. The page no longer
says "Only the first person to join with this link counts as your referral." For the backend: change the
credit rule above ("Two people joining at once through one forwarded link: the first takes it", and one
`joined_person_id` per referral) so a code credits every person who joins with it, e.g. a join row per
person (`referral_joins`: referral id, person id, joined email, joined at) instead of one joined person on
the referral. "One referral per person, ever" still holds from the friend's side: each new member is
credited to one referral only.

### Email footer (`/design/referrals/footer`)
Matches #99 (from #95): **Refer a friend** goes in the one footer saved in Settings, right after
Unsubscribe in its last line, in the same small grey text. Admins can change the link's words but not remove
it, and only current members get it. The page shows three wordings for the PM ("Refer a friend", #99's
default; "Invite a friend"; "Share SDC with a friend"). No backend change beyond #99.

### Invite email (`/design/referrals/email`)
The email someone gets when they've been referred: sent once, when a member enters their name and email and
picks **Send invite** (`refer_friend` with email delivery, which sets `invite_requested_at`; nothing sends it yet). Never sent for
**Copy link**, a repeat referral, or an address SDC can't email (already a member, unsubscribed, or already
invited by anyone). Shown in their inbox and opened. Copy is a draft for the PM.
It uses the same layout as every SDC email (`renderDelivery` and the Settings footer, `footerHtml`): plain
paragraphs, the link as text (no button), a thin line, then the footer. What the sender needs, on top of
"For the sender" above:

- **Subject** "{referrer full name} invited you to join SDC", and a **preheader** (the inbox's first line):
  "{referrer first name} thought you'd be a great fit, and we'd love to meet you".
- **Greeting** is open: "Hi {first word of the typed name}," (Nov design notes) or "Hi there," (the rule
  above that keeps the typed name out of SDC's emails). The page has a toggle for the PM.
- **The link** "join SDC here" goes to the friend's join link (`/join?ref=<referral id>`, see "Where a
  referral link goes").
- **Footer:** the Settings footer, with two differences because the friend isn't a member: no Refer a friend
  link (already true: `can_refer` is false), and a different reason line. The Settings footer says "You're
  getting this because you're an SDC member."; the invite needs "You're getting this because {referrer first
  name} invited you, and it's the only email we'll send unless you join." So the footer needs a way to swap
  the reason line per email type (or a second, invite-only reason line in Settings).
- **Unsubscribe from emails:** the friend isn't in `people`, so the link can't use a person token. It needs
  its own token per referral (or per friend address) that adds the address to a do-not-email list the sender
  and `refer_friend` both check.
- **Reply-to** is the same as automatic emails (`REPLY_TO`).

## The redesigned page (Nov 2026)

`/refer/[token]` renders the redesigned page (`src/features/referrals/ReferPage.tsx`, from the referrals design). It calls `referFriend` unchanged. Step 1 asks for the friend's name and email; step 2 offers both ways to invite them (we email them, or the member copies their link); Send invite goes to a thank-you screen. The step is in the URL (`?step=how`, `?step=thanks`) so Back and Forward work; a step URL opened fresh shows step 1.

### Edge cases

| Case | What the member sees | Handled by |
|---|---|---|
| Link's token isn't a current member's (on load, or it stops working mid-way) | "This link doesn't work" | `referral_page` / `unknown_link`; the page swaps to that screen |
| Name or email missing on Next | The error under each field; Next is never disabled | Page |
| Name with links or symbols (`@`, `/`, `<`) | "Enter just their name…" on step 1 | Page and `refer_friend` (`invalid_name`) |
| Email the server rejects, or the member's own address | The error under the email field on step 2 (the page stays there) | `refer_friend` (`invalid_email`, `own_email`) |
| Likely typo (`priya@gmial.com`) | "Did you mean priya@gmail.com?", one click fixes it | Page only |
| Partly typed domain (`priya@g`) | `mail.com` offered inline; Tab, →, or a click on the Tab key fills it | Page only |
| Titles and full names ("Dr. Priya Patel", "mrs priya") | Thanked and labelled as "Priya"; "Dr. Patel" stays whole | Page (`firstNameOf`) and `refer_friend` (`split_referred_name`, migration `20261123000100_referral_names`), so the stored first name agrees |
| Already a member, unsubscribed, bounced, suppressed, or already invited by someone else | Exactly what a new referral shows | `refer_friend`: never emailed, still recorded |
| This member already referred this address | "You invited Priya on Nov 3, thank you! We only email once…" with their link | `refer_friend` (`message` with `referred_on`) |
| Send invite fails (connection) | Thank-you screen, then back to step 2 with "We couldn't send that…" | Page |
| Ten referrals today | "You've referred 10 people today…" under the email | `refer_friend` (`limit`) |
| Copy link before anything is recorded | The link field is empty ("Their link appears here when you copy it"), then fills | `refer_friend` with `delivery: "self"` records it and returns the link |
| Copy link after the email went out (thank-you screen) | Copies their link; no second email | A second `refer_friend` call returns the existing referral's link |
| Copy link, then Send invite for the same friend | The thank-you screen, as for a new referral | `refer_friend` (`emailed`): the invite is requested if they can be emailed |
| The browser blocks the copy (Safari after a network wait) | The link shown, selected, with "copy it yourself" | Page |
| Phones | Share (the system share sheet) instead of Copy link | Page: a touch screen that can share |
| Two tabs or double clicks | One referral, one email | `refer_friend` (locks and the unique index) |

### Decided
- **The daily limit stays** (PM, Nov 23): ten new referrals per member per day, because the page works without signing in. The page shows `copy.limit` under the email row.

### Decisions for the PM
- **Same person, different spelling.** `sam+sdc@` and `s.am@gmail.com` reach the same inbox but count as different addresses, so each could get one email. Normalising them (lower case, no `+tag`, no dots in Gmail names) would need a change to the one-email-per-address index.

### Later (not designed yet)
- A friend who joins with a different email, or through a link passed on to someone else, and how admins see a member's referrals.
- A broken or incomplete refer-page link should open the join page, not an error screen.
- Showing the friend's link before anything is recorded would need the backend to hand out a link ahead of the referral. Not worth it yet: the empty field explains itself.

## Tests
`supabase/tests/`: replays every migration on a local Postgres and checks every rule above (including the name splitting, and copying a link before Send invite), see its README. Also checked by hand: 15 parallel requests create exactly 10 referrals; 8 parallel requests for one friend create one referral and one invite; 12 members referring one friend at once create 12 referrals and one invite; two people joining at once through one link credit one. An independent review found no security issues; its three email-option findings are fixed.

## Open
- Later (PM, Nov 23): a friend who joins with a different email, or through a link passed on to someone else, and how admins see referrals on a member's profile. Not designed yet.
- Later (PM, Nov 23): a broken or incomplete refer-page link should open the join page, not an error screen. Not designed yet.
- A way to rotate a member's person token if one leaks (it's in every email and never changes).
- Removing a friend's details on request: admins can read referrals but there's no delete function yet.
