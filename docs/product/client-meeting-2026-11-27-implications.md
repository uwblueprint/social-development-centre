# Client meeting, 27 Nov 2026: what it changes

Walkthrough with Suhanya, Sarah and Meagan, followed by Suhanya clicking around the demo link. Each item gives:
- what was said
- the decision or open question
- what it changes in the product
- who owns it
- its priority
- how it fits what's built today on `gaurav/admin-launch`

**Owners:**
- **PM:** Gaurav
- **Design:** Justin and Shalott
- **Backend:** the backend engineer
- **SDC:** the client

**Priority:**
- **Before handoff:** before Wed 2 Dec
- **After:** fine to leave in the backlog the backend engineer inherits

---

## The big one: membership is annual, not monthly

**What was said.** Suhanya: the board settled on one annual payment. It auto-renews at 12 months, with an email about a month before ("for your convenience we'll renew; cancel by this date"). Monthly was dropped because fees are non-refundable: someone cancelling in month 10 would still owe the rest of the year. Meagan: a membership runs 12 months from the day you join and includes one AGM. Suhanya: rejoining after a cancel restarts the 12 months, with no pro-rating.

**Decision.** Annual, one payment, auto-renew yearly, a 12-month rolling term from the join date.

**What it changes.**
- **PayPal.** Each tier's Plan must bill every 12 months. Keeping PayPal subscriptions is fine, since they handle the auto-renewal, but the billing cycle is yearly.
  - `src/features/payments/config.ts` reads one `PAYPAL_PLAN_ID_INDIVIDUAL`. There must be one yearly Plan per tier.
  - `FAILED_ATTEMPTS_BEFORE_SUSPEND` (retries 5 days apart) was tuned for monthly. Retries still make sense for a yearly charge, but the copy changes.
- **Copy anywhere that says "monthly", "per month", "end of the month" or "next payment" every month:**
  - the join page tiers
  - the cancel flow
  - the People panel ("next payment")
  - Payments ("Paying members", the Earned chart's monthly framing)
  - the notifications ("payment received" every month won't happen)
- **Payments insights.** "Raised this month" becomes lumpy, because most money arrives in renewal months. The default range (this month) may look empty. Consider defaulting to "this year" or "last 12 months".
- **Membership end date.** Every member needs a renewal or end date: the join date plus 12 months, moved on at each renewal. Cash and e-transfer members need one too, so SDC can remind them. `memberships.ends_at` exists (migration `20261028000000_membership_ends`). Check it's set for PayPal members from `next_billing_at`, and for manual payments from the payment date plus 12 months.
- **Renewal reminder.** The reminder is an automatic email "about a month before renewal". Today's date rules count "N days/weeks/months after joining". "11 months after joining" works for the first year only. For later years you need a "before membership renews / ends" rule, which isn't built. Suhanya also wants two versions: online payers ("we'll auto-renew") and cash payers ("time to renew, or switch to card"). That needs a way to target by payment method: a tag, or a built-in condition.

**Owners.**
- PayPal Plans: Meagan (SDC) with Gaurav on Tuesday's call.
- Plan wiring and end dates: backend.
- Copy: PM.
- "Before renewal" date rule: PM and backend.

**Priority.** Before handoff: PayPal Plans, copy, and the end date for PayPal members. After: the "before renewal" rule. For now, document "11 months after joining" as the workaround.

**Fit with today.** Conflicts. The payments backend (`docs/backend/payments.md`), the cancel flow (pause, "end of the month") and parts of the Payments design assume monthly billing.

---

## Cancel, pause and unsubscribe (member-facing, from the email footer)

### Remove "I need a break / pause"
- **What was said.** Suhanya: with one annual non-refundable payment, pausing charges makes no sense. Remove it. Gaurav agreed: three reasons is simpler.
- **Decision.** Remove the pause option and the "Pause membership instead?" offer.
- **What it changes.**
  - `src/app/design/cancel-membership` (`copy.tsx` `pause`, `paused`, `lengths`, and the paused confirmation).
  - The "too expensive" path also offers pause today ("for a Friend who finds it too expensive"). Point it at "switch to a lower tier" instead (see Tier changes below).
  - Backend: no pause or resume RPCs to build. Drop "pausesOrTierChanges" pauses from notifications.
- **Owner.** Shalott (design), PM.
- **Priority.** Before handoff, because the flow is shown to members.
- **Fit.** Conflicts with Shalott's #98 design and with the notification type `pausesOrTierChanges`.

### Cancel ends benefits immediately
- **What was said.** Suhanya, from Ontario not-for-profit rules, with Sarah agreeing: voting and benefits end the moment someone cancels, not at the end of the month or term.
- **Decision.** Cancel takes effect immediately.
- **What it changes.**
  - Cancel copy: drop "end of the month" and "until …".
  - Backend: cancelling sets the membership's end to now and cancels the PayPal subscription, so no renewal happens. People shows them as cancelled at once.
- **Owner.** PM (copy), backend.
- **Priority.** Before handoff.
- **Fit.** Matches `end_paid_membership` (it ends now). Conflicts with the cancel design copy.

### Fees are non-refundable
- **What was said.** Suhanya: membership fees are non-refundable. Gaurav will remove that line.
- **Decision.** No refund language anywhere. This matches the 23 Nov "no refunds" decision.
- **What it changes.** Remove the refund line from the cancel confirmation. Check the join page, the footer copy and the PayPal Plan description too.
- **Owner.** PM, design.
- **Priority.** Before handoff.
- **Fit.** Copy only. Payments still designs for chargebacks; keep that.

### Unsubscribe confirmation copy
- **What was said.** Sarah: "You're unsubscribed" isn't clear enough for the public. Say "You're unsubscribed from emails. Your Sustainer membership is still active." Gaurav: swap prominence so Resubscribe is the main action and Cancel membership is smaller. Also, "Sounds good" shouldn't be the button title.
- **Decision.** Clearer copy, with Resubscribe primary and Cancel secondary.
- **What it changes.**
  - `src/app/design/unsubscribe/copy.tsx`: the `unsubscribed` heading, the line at ~38-41 (it already says "Your {tier} membership is still active" but reads too quietly), and the button order and variants.
  - Rename the "Sounds good" button.
- **Owner.** Shalott, PM.
- **Priority.** Before handoff.
- **Fit.** Small change to the #98 design.

### Rejoining after a cancel
- **What was said.** Suhanya: they rejoin through the join page and the 12 months restart.
- **Decision.** Rejoin = join again.
- **What it changes.** The join flow must accept an email that already exists (see Join page).
- **Owner.** Backend.
- **Priority.** Before handoff, if the join page ships at handoff.

---

## Join page

### Existing people paying online (cash payers switching, rejoiners)
- **What was said.** Sarah: someone who paid cash at an event may later want to pay online. Gaurav: today the join page stops an email that's already in the system. Instead, let them through and match them to the existing record by email.
- **Decision.** Don't block a known email. Attach the payment and membership to the existing person.
- **What it changes.**
  - The join flow and backend: "create or update the person by email" (`docs/backend/join.md` step 3 already says Details doesn't create a second person).
  - The UI and any check must not show "you're already a member" as a dead end.
  - If they're currently a member (a cash member renewing early), the new payment should extend their end date, not create a second membership.
- **Owner.** Backend, PM for the edge cases.
- **Priority.** Before handoff. Without it, the cash-to-online path in Suhanya's renewal plan is blocked.
- **Fit.** Partly built: the person is reused, but `join.md` lists "What happens when someone already a member opens a join link?" as open. Decide it now: let them pay, then extend.

### Organisation memberships
- **What was said.** Sarah: the bylaws still have group or organisation memberships. An organisation joins, sends two reps, and gets one vote. Suhanya found an old live page with Individual/Organisation and Square. Agreed: use a tag (e.g. "Organisation") for now.
- **Decision.** Tags only. No new membership type before handoff.
- **What it changes.** Nothing in the code. Document it in the user guide, and maybe seed an "Organisation" tag.
- **Owner.** SDC (create the tag), PM (the guide).
- **Priority.** After, except one line in the guide.
- **Open question for SDC:**
  - Should the old Square page be taken down?
  - Does SDC still have a Square account?
  - The page could take payments outside Potluck.

---

## People

### Recording a payment should take a tier
- **What was said.** Suhanya recorded $25 manually and it didn't appear under a tier on Payments. Both agreed: when recording a payment, let the admin pick the tier, so nobody is "floating".
- **Decision.** Record payment includes a Tier field.
- **What it changes.**
  - The record and edit payment dialogs in `src/app/admin/people/dialogs.tsx`.
  - The data model: a manual payment needs `tier_id`, and the membership's tier should be set from it.
  - Payments: manual payments count in the per-tier views.
- **Owner.** Design (the field), backend (the RPC and `payments.tier_id`).
- **Priority.** Before handoff for the design. The backend can follow.
- **Fit.** Conflicts: Record payment is **hidden in production** today because no RPC exists (`launch-gaps/people.md`). The per-tier views are hidden too, because `payments.tier_id` doesn't exist (`launch-gaps/payments.md`). This makes both higher priority. Without them, cash and e-transfer members, a big share of SDC's members, are invisible on Payments.

### The "$" in the amount field
- **What was said.** Suhanya typed "$25" and it didn't work until she removed the "$".
- **Decision.** Accept "$25", "25", "25.00" and "$25.00".
- **What it changes.** Amount parsing in the People dialogs (`Number(d.amount) > 0` rejects "$25"). Strip `$`, commas and spaces before validating. Check the Payments tier price fields too.
- **Owner.** Frontend.
- **Priority.** Before handoff. It's small.
- **Fit.** A bug in what's built.

### Import template and tags
- **What was said.** Suhanya: does the template's Tags column offer a dropdown of existing tags? Gaurav: no, because the template doesn't know SDC's tags.
- **Open question.** Generate the template on download with the current tag names: a dropdown (data validation) in an .xlsx, or a second sheet listing them. CSV can't hold a dropdown.
- **What it changes.** The Import dialog's "Download template" builds the file from live tags.
- **Owner.** PM decides; frontend can build it.
- **Priority.** After. Import is hidden in production anyway (no backend; `launch-gaps/people.md`).

### Flagging returning members
- **What was said.** Sarah: can we see when someone left and came back? Suhanya: if the history stays, we can see it. Gaurav showed the Cancelled filter and that history is kept.
- **Open question.** Is a visible "Returning" marker needed, or is history enough?
- **What it changes.** If wanted: a "rejoined" activity row, and a filter or chip on People. This needs the backend to record a `rejoined` member event when a cancelled person joins again.
- **Owner.** PM decides, backend.
- **Priority.** After.
- **Fit.** It clashes with the new delete rule. **Cancel ≠ delete:** cancel keeps everything, delete removes tags, notes and activity. Make sure staff understand that in the user guide.

### The scroll bug
- **What was said.** Suhanya couldn't scroll down after adding a person or tags. A panel or toggle also seemed to jump.
- **What it changes.** Reproduce in the demo: probably a scroll lock left on after a dialog or popover closes, or the person panel. Check that `body` isn't left with `overflow: hidden` / `pointer-events: none` after Add person or a tag popover.
- **Owner.** Frontend.
- **Priority.** Before handoff.
- **Fit.** Not yet reproduced. Ask Suhanya on Monday which screen she was on.

### Demo data that confused people
- **What was said.**
  - "Attended Ride for Refuge" is fake activity.
  - "Interest" filters come from the intake form.
  - Suhanya's added person didn't appear on Payments ("the front end isn't connected").
- **What it changes.**
  - Strip activity types SDC won't have from the demo data.
  - Make sure every demo cross-link is consistent (a person added on People shows on Payments), or say plainly that the demo doesn't carry changes between pages.
- **Owner.** Frontend.
- **Priority.** Before the next demo link goes out.

---

## Payments and tiers

### "Unmatched" is confusing
- **What was said.** Suhanya read "$33 earned from payments not matched to anyone" as the sponsorship pool. Gaurav explained three different cases:
  - someone paid with a different email than the one on file
  - a manually added person with no tier
  - a manually recorded payment with no tier
- **Decision.** Rewrite the copy and separate the cases:
  - **Not linked to a person:** a PayPal payment we couldn't match by email. It needs an admin.
  - **No tier:** linked to a person, but with no tier.
- **What it changes.**
  - `src/app/admin/payments/Tiers.tsx:742` ("earned from payments not matched to anyone, so not in a tier").
  - The "Unmatched" status chip and filter in `parts.tsx`.
  - Once Record payment takes a tier, the "no tier" bucket mostly disappears.
- **Owner.** PM (copy), design.
- **Priority.** Before handoff.
- **Fit.** The copy is built. Note that "Unmatched" is also where deleted people's payments would land today; the in-flight change labels those "Deleted person".

### Gifted memberships as a dollar amount
- **What was said.** Gaurav: the gifted memberships card should show dollars, not a count. That was "an old version of the UI".
- **Decision.** Show the gifted total in $.
- **What it changes.** The Payments Overview "Gifted memberships" card.
- **Owner.** Design, frontend.
- **Priority.** Before handoff for the demo. In production it's hidden today anyway (there's no gift data: `launch-gaps/payments.md`).
- **Fit.** Built as a count. A change.

### What finance needs
- **What was said.** Suhanya: finance hasn't asked for anything. Gaurav: the spreadsheet download covers the rest.
- **Decision.** Nothing new.
- **What it changes.** Keep the Download spreadsheet working. Refunds and chargebacks now export as numbers (fixed today).
- **Priority.** None.

### Tier changes mid-year
- **What was said.** Sarah: someone could move up or down a tier during the year, since voting doesn't depend on tier.
- **Open question.** With an annual payment, does a tier change take effect at renewal, or immediately with a top-up?
- **What it changes.**
  - PayPal: change the subscription's Plan at the next renewal (the simplest).
  - The cancel flow's "too expensive" path could offer "switch to a lower tier at renewal".
- **Owner.** PM and SDC decide, backend.
- **Priority.** After. Decide on Monday.

---

## Automatic emails

### Renewal reminders (see the annual section)
- **Needs.**
  - A "before renewal / end date" rule (after handoff).
  - Until then, two templates on "11 months after joining": one for online payers, one for cash payers. This needs a way to tell them apart: a "Paid online" / "Paid cash" tag, or an automatic condition.
- **Gaurav's note to SDC.** Except the referral invite, Potluck ships no emails. SDC writes these templates. Put this in the handoff guide.
- **Owner.** SDC (the templates), PM (the workaround in the guide), backend (the rule, later).

### Send to unsubscribed (AGM notices)
- **What was said.** Sarah and Suhanya were delighted: AGM notices can reach unsubscribed members from the platform instead of a Gmail side process.
- **Decision.** Keep it as built.
- **What it changes.** Nothing.
- **Fit.** Wired (`send_to_unsubscribed`). Make sure the handoff guide says it's for legally required notices only.

### Short emails
- **What was said.** Suhanya liked the three-line sample emails.
- **What it changes.** Nothing. Keep the short sample templates as the starting set at handoff.

---

## Referrals

### The value proposition
- **What was said.** Suhanya couldn't see why someone would refer without a perk. Gaurav: it's a personal invitation (people join more when a friend asks), plus it lets SDC see which channels bring members in. Non-monetary perks (karaoke song, bedazzled name tag) are up to SDC.
- **Decision.** Keep it. No perks in the product.
- **What it changes.** A short paragraph in the handoff guide on what referrals are for and where to see them (the person panel; there's no admin referrals page).
- **Owner.** PM.
- **Priority.** Before handoff (the guide).

### Refer link in the email footer
- **What was said.** Suhanya: will "invite a friend" sit in the footer next to unsubscribe and cancel? Gaurav: yes.
- **What it changes.** The footer needs the refer link.
  - Today `SENT_LINKS` sends only `unsubscribe` (`src/features/email-footer/doc.ts`).
  - The refer link is in open PR #95 (an editable link text). It conflicts with Carolyn's #97 and was left out of `gaurav/admin-launch`. Since then Carolyn's #99 folded it into the one footer (`20261127000100_footer_refer_link`), and that is what `gaurav/admin-launch` uses.
  - Cancel membership is also not sent yet, because there's no page for it.
- **Owner.** PM (merge #95 onto #97), backend (the migration, sending cancel once the page exists).
- **Priority.** Before handoff. Suhanya expects all three links.

---

## Notifications and email alerts

- **What was said.** Gaurav showed the bell and the email alerts in Settings, with Suhanya listed for Outbox alerts. Suhanya: alerts go to inboxes, which is great for a vacation cover and for board members who want join and leave updates. Sarah: alert addresses can be any email, not only @waterlooregion.org. Gaurav: confirmed; it was never restricted.
- **Decision.** Alerts can go to any address. Board members don't need to be admins to receive them.
- **What it changes.**
  - Email alerts are **hidden in production** today: there's no backend (`launch-gaps/settings-admins.md`, `notifications.md`), but SDC now expects them.
  - Settings alerts must accept any email, not only admin picks. The design uses an admin picker (`ADMIN_OPTIONS`), so check it allows free-entry emails for board members.
  - Only 6 of the 13 notification types have a trigger (`launch-gaps/notifications.md`). Payment ones (declined, stopped, unmatched, received) and cancels have no trigger yet.
- **Owner.** Backend (the alert storage and the 10:30 digest sender), design (free-entry emails).
- **Priority.** Before handoff. The client saw it, expects it and plans around it. If it can't land, say so on Monday, not Wednesday.
- **Fit.** Conflicts with the current state (hidden).

---

## Admins

- **What was said.** Admins can be any email. The last admin can't leave.
- **Decision.** As built.
- **What it changes.** Nothing.
- **Fit.** Matches: the last-admin rule and its disabled reason are wired. Open (asked in this session): what the invite email is and what happens when it fails to send. The admin gets a sign-in link by email. If that email fails, the message tells them to "Use Resend invite", but there's no Resend button in the design.

---

## Community survey (formerly the intake form)

- **What was said.** Renamed so it can be sent more than once (at 3 and 6 months). Gaurav demoed:
  - a Community survey tab with responses
  - editable questions like a Google Form
  - versions
  - send stats (opened, started, completed)
  - defaults published from the Ride for Refuge intake questions
  
  Suhanya asked why she hadn't seen it: it's on a branch that isn't merged.
- **Decision.** Ship it as a section at handoff.
- **What it changes.**
  - Merge `gaurav/community-survey` into `gaurav/admin-launch`. It's waiting on the survey session to commit; it has its own migration, `20261126000000_community_survey`.
  - Rename "Intake" in People (the Intake tab and the interest filters) to "Community survey".
  - Sending the survey "multiple times" from Automatic emails needs a survey link variable in emails.
- **Owner.** PM (merge), backend (the migration and send stats).
- **Priority.** Before handoff.
- **Fit.** It isn't on the launch branch yet. People's Intake tab and filters are hidden in production (no backend).

---

## PayPal setup

- **What was said.** Meagan has the login. SDC's PayPal business verification is mid-way: a name change from the former ED to Meagan as board co-chair. Gaurav will check whether verification is required. If it is, he could add a Settings field where SDC pastes the API keys, with a written guide. The call is booked for **Tuesday 3:00 pm** (15 min, Google Meet).
- **Open question.** Does PayPal need a verified business account for subscriptions or webhooks in live mode? Usually live REST apps work before full verification, but receiving money may be limited. Check before Tuesday.
- **What it changes.**
  - Today the keys are env vars on Vercel (`PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`, `PAYPAL_PLAN_ID_*`).
  - A Settings field for keys would be a new secure-storage feature. Avoid it. Prefer finishing setup live on Tuesday, with Gaurav entering the keys in Vercel.
  - On the call:
    - Create the yearly Plans (one per tier).
    - Create the webhook pointing at `/api/webhooks/paypal`.
    - Copy the IDs into Vercel.
    - Switch `PAYPAL_ENV=live`.
    - Do one real $1 test, if allowed.
- **Owner.** Gaurav and Meagan (SDC), backend (the env vars).
- **Priority.** Before handoff (Tuesday).
- **Fit.** The code assumes one Plan (`PLANS` has `individual` only). There must be one entry per tier.

---

## Documentation

- **What was said.** The Documentation tab isn't filled in yet. It will be by handoff, like the CMS's Help tab.
- **What it changes.**
  - `/admin/documentation` renders empty today: there are no `admin-*.md` guides, and `next.config.ts` doesn't trace `docs/`.
  - The `docs/user-guide` freeze ("until just before launch") ends now.
  - Must-have guides:
    - add or import a person
    - record a payment
    - tags, including the organisation tag
    - Outbox approve and edit (and the "editing detaches it from the template" rule Gaurav explained)
    - automatic emails, including renewal reminders and AGM notices
    - signup links
    - admins
    - alerts
    - what cancel vs delete vs unsubscribe does
- **Owner.** PM.
- **Priority.** Before handoff.

---

## Handoff logistics

- **Monday:** a call with Suhanya, any time (Gaurav is free all day). Payment and PayPal questions.
- **Tuesday 3:00 pm:** PayPal integration with Meagan (15 min).
- **Wednesday:** the handoff.
  - **12:15:** demo to the SDC team during their ad hoc meeting.
  - **1:00–2:00:** full walkthrough and handoff with Suhanya and Sarah.
  - Jesse and Carolyn are not yet confirmed. Gaurav to email times.
- **Before Wednesday:**
  - Send one link with every feature merged: the survey, refer link and cancel and unsubscribe pages.
  - Fix the issues from today.
  - Suhanya and Sarah will report bugs as they find them.

---

## Do before handoff (ranked)

1. **Annual model end to end.**
   - Yearly PayPal Plans per tier.
   - A 12-month end date on every membership.
   - All "monthly" and "end of the month" copy gone from join, cancel, People and Payments.
2. **PayPal live setup with Meagan on Tuesday.** Confirm whether verification blocks live payments, before Tuesday.
3. **Cancel flow.**
   - Remove pause.
   - Cancel is immediate.
   - Remove the refund line.
4. **Join page accepts existing emails.** Attach to the person; extend an active membership.
5. **Record payment with a tier**, and the backend to store manual payments. Without it, cash and e-transfer members never show on Payments.
6. **Email alerts work.** The client expects them, so they can't stay hidden. If the backend can't land them, tell Suhanya on Monday.
7. **Refer link in the footer.** Merge #95 onto #97, plus the cancel link once its page exists.
8. **Merge the community survey** into the launch branch and rename "Intake" in People.
9. **Payments copy.** Separate "not linked to a person" from "no tier"; gifted memberships in dollars.
10. **Small fixes.**
    - "$" in amount fields.
    - The scroll lock after Add person or tags.
    - Unsubscribe confirmation copy and button order.
    - Strip fake activity from the demo data.
11. **Documentation tab filled in**, including cancel vs delete vs unsubscribe, renewal reminders and AGM notices.
12. **One merged demo link** sent to SDC before Monday's call.

## Questions to ask SDC (Monday call)

1. When a cash or e-transfer member pays, who records it, and what tier do they pick when the amount doesn't match a tier?
2. **Renewal date.** Twelve months from the join date, or from their last renewal? Can an early renewal stack onto the old end date?
3. **Tier changes.** Do they apply at the next renewal, or now with a top-up? Down as well as up?
4. **The renewal reminder.**
   - How many days before (30?).
   - The wording for online payers vs cash payers.
   - Do you want separate tags for payment method?
5. **Organisation memberships.**
   - Is a tag enough for the handoff?
   - Who is the contact: the org, or its reps?
6. The old Square membership page: take it down? Is that account still active?
7. **Alerts.** Which board members should get join and leave emails? Should they be admins or just recipients?
8. **PayPal.** Where does verification stand? Can Meagan create the Plans and webhook live on Tuesday?
9. **Returning members.** Is seeing history enough, or do you want a "Returning" marker?
10. Where were you when the page wouldn't scroll (People after adding a person or a tag)?
11. Is anyone besides Suhanya and Sarah coming to Wednesday's 1:00 handoff?

---

**Summary**
- Membership is annual with auto-renew and immediate, non-refundable cancels. That reshapes the PayPal Plans, the cancel flow (no pause) and monthly copy across join, People and Payments.
- Manual payers need Record payment with a tier, and the join page must match existing emails, or cash and e-transfer members drop out of Payments and can't switch to card.
- Email alerts and the footer refer link were promised in the demo but are hidden or unmerged today. Both are handoff-critical.
- Organisation memberships, returning members and template tags can wait. Tags cover organisations for now.
- Next: Suhanya Monday, Meagan and PayPal Tuesday 3:00, handoff Wednesday 12:15 then 1:00, with one merged link sent before Monday.
