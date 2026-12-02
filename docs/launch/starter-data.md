# Starter data for launch

Production has months of test data in it. Before SDC starts using Potluck, we clear it and add a small set of
tags, automatic emails and an email footer, so Suhanya opens a working portal rather than an empty one.

The starter data lives in [`supabase/seed/launch_defaults.sql`](../../supabase/seed/launch_defaults.sql). It isn't a
migration, so it only runs when someone runs it. Anything it needs that the backend doesn't have yet is in
[backend/launch-seed.md](../backend/launch-seed.md).

## Run order

Do these in order, on production only when the team agrees it's launch day. Nobody has run them yet.

1. **Take a backup.** In Supabase, open the production project, go to Database, then Backups, and confirm there is a
   backup from today. If there isn't one, take a manual one (or a `pg_dump`) and keep it somewhere safe.
2. **Clear the test data.** A developer writes the delete script, a second person reads it, and then it runs in one
   transaction in the SQL editor. It should:
   - keep the admins: their rows in `people`, `admins` and `auth.users`, and their settings (`admin_alert_recipients`);
   - keep the set-up SDC has chosen: `tiers`, `join_page`, the community survey (`surveys`, `survey_versions`,
     `survey_questions`) and `email_fallbacks`;
   - delete every other person (their memberships, tags, notes, events and survey answers go with them), then
     `payments`, `subscriptions`, `paypal_events`, `join_requests`, `referrals`, `signup_links`, `page_visits`,
     `intake_submissions`, `admin_notifications`, `email_runs`, all `tags` and all `automatic_emails` (their
     occurrences, sends and attachments go with them);
   - empty `tier_plans` if PayPal switches from sandbox to live keys, because sandbox plans don't exist in live
     PayPal. The join page makes a new plan the first time each tier is picked;
   - delete test files from the `email-images` and `email-attachments` storage buckets.
3. **Check it.** People, Payments, Tags and Automatic emails are empty, and every admin can still sign in.
4. **Run the seed.** Paste `supabase/seed/launch_defaults.sql` into the SQL editor and run it. It is safe to run twice.
5. **Publish the emails.** The emails arrive as drafts. Suhanya (or Gaurav with her) reads each one in Automatic
   emails and presses Publish. Only joins after publishing count, so publish them before the join page goes live.
   Members imported from a spreadsheet never get join emails, so the five "after joining" emails (Thank you for
   joining, the three check-ins and the renewal reminder) won't reach the members SDC imports at launch.
6. **Add the mailing address.** See [Footer](#footer).

## Tags

Six tags. Each one does a job in the emails below or answers a question SDC asked in a meeting.

| Tag | Colour | What it's for | Where it came from |
|---|---|---|---|
| Do not contact | Grey | Someone who asked not to hear from SDC. Every starter email leaves them out. | Gaurav's ask. Standard donor practice: honour a "do not solicit" request everywhere, including beyond email unsubscribes. |
| Leadership donor | Amber | Someone who gave a large gift. Adding the tag lines up a personal thank-you for review. | 13 Oct and 23 Oct meetings (a different thank-you for donors over $1,000). The name matches the Tags guide. |
| Paid cash | Teal | Someone who paid by cash, cheque or e-transfer. They don't renew automatically, so the renewal email skips them. | The People and common-jobs guides, from the cash and cheque work. |
| Ride for Refuge | Orange | Riders given a complimentary, non-voting membership. They didn't pay online, so the renewal email skips them. | 6 Oct, 23 Oct and 30 Oct meetings (the board approved it; tag them so they get different emails). |
| Board | Sky | Board members. Five of SDC's twelve members are on the board, and quorum at the AGM matters. | 6 Oct and 30 Oct meetings. |
| Volunteer | Emerald | People who volunteer with SDC. | 29 Sep and 30 Oct meetings, where Suhanya said SDC is starting a volunteer list. |

Left out on purpose: topic tags such as Housing (the community survey adds these from people's answers), Organisation
(add it when the first organisation joins) and Lapsed (Potluck already knows who isn't a member any more).

## Automatic emails

All six are signed "Warm regards, Suhanya Ketheeswaran". All of them leave out Do not contact. They are written as
plain text, as SDC decided on 30 Oct, and they invite a reply by email to suhanya@waterlooregion.org, because a reply
to the sending address wouldn't reach her ([backend/launch-seed.md](../backend/launch-seed.md)).

### Thank you for joining

- **Who reads it:** anyone who has just joined, online or added by an admin with "Send join emails" left on, at any
  tier, the morning after. Imported members don't get it.
- **Their context:** they've just paid or signed up, often at an event, and don't know much about SDC yet.
- **Its job:** say thank you promptly, tell them in one line what SDC does, and set the expectation that a few more
  emails will follow.
- **Rule:** starts when someone joins, 1 day later, automatically. Skips Leadership donor (they get their own) and Do
  not contact. One day, rather than the same day, gives Suhanya time to add the Leadership donor tag first. A day
  after payment is what the 13 Oct meeting described.
- **Subject:** Thank you for joining SDC, [First name]

### Thank you, leadership donor

- **Who reads it:** someone who gave a large gift.
- **Their context:** they chose to give generously and should hear from a person, not a template.
- **Its job:** thank them personally, say what the gift makes possible, and open a conversation.
- **Rule:** starts when the Leadership donor tag is added, the next morning, and waits in the Outbox for review so
  Suhanya can add a personal line. Skips Do not contact.
- **Subject:** Thank you for your generous gift, [First name]
- Potluck can't spot a large gift on its own, so the tag is added by hand
  ([backend/launch-seed.md](../backend/launch-seed.md)).

### One-month check-in

- **Who reads it:** someone a month into their membership.
- **Their context:** the welcome glow has faded, and they're deciding whether this was worth it.
- **Its job:** show that a person noticed them, and ask what they care about.
- **Rule:** 1 month after joining, automatically. The 13 Oct meeting picked the thank-you and the one-month email as
  the first two to automate.
- **Subject:** How is your first month going, [First name]?

### Three-month check-in

- **Who reads it:** someone three months in, who has had a few emails from SDC.
- **Their context:** they know what SDC's emails are like by now.
- **Its job:** ask whether the emails are useful, as Suhanya described on 23 Oct ("how has your experience been?").
- **Rule:** 3 months after joining, automatically.
- **Subject:** Three months with SDC

### Six-month check-in

- **Who reads it:** someone halfway through their first year.
- **Its job:** say thank you without asking for anything, and offer the Invite a friend link for anyone who wants to
  bring someone along.
- **Rule:** 6 months after joining, automatically.
- **Subject:** Six months together, [First name]

### Renewal reminder

- **Who reads it:** someone who pays online, a month before their first year ends.
- **Their context:** PayPal will charge them again soon, and nobody likes a surprise charge.
- **Its job:** tell them plainly that the membership renews on its own at the price they signed up at, thank them,
  and show them how to cancel if they want to. On 30 Oct Suhanya asked for exactly this kind of notice before the
  12-month mark.
- **Rule:** 11 months after joining, automatically. Skips Do not contact, Paid cash and Ride for Refuge, because
  those people don't renew through PayPal.
- **Subject:** Your SDC membership renews next month
- It goes once, before the first renewal only ([backend/launch-seed.md](../backend/launch-seed.md)).

## Footer

The seed sets the footer under every email to this, unless a footer has already been saved in Settings (then it
keeps that one):

> You are receiving this email because you are an SDC member.
> Unsubscribe from emails · Cancel membership · Invite a friend

The first two links always use those words in Potluck, and only the refer link's words can be chosen. Emails to
people who aren't members (a referred friend, someone who just cancelled) drop the first line.

**Before the first email goes out**, add SDC's mailing address to the footer in Settings. Canada's anti-spam law
(CASL) asks for a mailing address in every commercial email, and the launch checklist lists it as a blocker.
