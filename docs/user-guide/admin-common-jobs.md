# Common jobs

The jobs SDC staff do most often, from start to finish. Each one links to the detailed steps in the guide for that part of Potluck.

## Welcome a new member
<!-- search: new member, someone joined, welcome email, onboarding, first email, joined online -->

When someone joins online, Potluck does most of the work. Your job is to set up the welcome emails once, then check on new members now and then.

**What happens on its own when someone joins:**

1. They pay on the join page and appear in **People** with their tier. A **Joined** line starts their **Activity**.
2. The bell shows "{name} joined". Admins who chose the **Someone joins** alert get an email the next morning.
3. Every published automatic email that starts when **a member joins** lines up for them in the **Outbox**.

**What you do:**

1. Set up a welcome email once: [Write a new automatic email](./admin-automatic-emails.md#write-a-new-automatic-email) that starts when **a member joins (any way)** and sends **Within 24 hours**.
2. If you want to add a personal line for some people, tick **Wait for approval before sending**, then [review and approve](./admin-outbox.md#review-and-approve-an-email) each one in the **Outbox**.
3. Add a follow-up, like a check-in after 30 days or the [community survey](./admin-community-survey.md#send-the-survey-to-members) after 3 months.

:::diagram email-journey
This diagram shows how one person's automatic email reaches them. While it waits in the Outbox, you can approve, edit or delete it before 10:30 am.
:::

:::related
- [Write a new automatic email](./admin-automatic-emails.md#write-a-new-automatic-email) — Set up the welcome email itself.
- [Review and approve an email](./admin-outbox.md#review-and-approve-an-email) — Add a personal touch before it goes.
- [Someone didn't get an email](./admin-outbox.md#someone-didnt-get-an-email) — Read this if a new member says nothing arrived.
:::

## Add someone who paid by cash or e-transfer
<!-- search: cash, e-transfer, etransfer, cheque, paid in person, event, booth, offline payment, manual member -->

Use this for people who joined in person, at an event or by e-transfer.

1. In **People**, select **Add person** and fill in their name and email. Or, for a whole sign-in sheet, [import a spreadsheet](./admin-people.md#import-people-from-a-spreadsheet).
2. Add a tag that says how they paid, like **Paid cash**. You'll use it later to send them a renewal reminder that suits them.
3. In their panel, select the **Payments** tab, then **Record payment**, and [record what they paid](./admin-payments.md#record-a-cash-cheque-or-e-transfer-payment).
4. Check the **Outbox**: people you add by hand get the welcome emails. People you import don't.

> **Good to know:** A recorded payment adds to their lifetime contribution and shows on **Payments**. An import doesn't record payments, so record them one person at a time afterwards.

:::related
- [Add a person](./admin-people.md#add-a-person) — This walks through the form field by field.
- [Import people from a spreadsheet](./admin-people.md#import-people-from-a-spreadsheet) — Use this for a stack of sign-up sheets.
- [Record a cash, cheque or e-transfer payment](./admin-payments.md#record-a-cash-cheque-or-e-transfer-payment) — This walks through recording what they paid.
- [Remind members to renew](#remind-members-to-renew) — This explains why the Paid cash tag matters later.
:::

## Help a cash member start paying online
<!-- search: switch to card, pay online, already a member, existing member pays, cash to paypal, rejoin -->

Someone who paid cash can switch to paying online at any time.

1. Send them the join page link (or a [signup link](./admin-signup-links.md)).
2. Ask them to use **the same email address** that's in Potluck.
3. They pick a tier and pay with PayPal.

Potluck recognises the email and updates the same person, so there is no duplicate. Their tier shows in **People** and the payment shows in **Payments**. Remove their **Paid cash** tag so they get the online renewal email instead.

If they used a different email, PayPal's payment may show as **Not linked** on **Payments**. [Link it to the right person](./admin-payments.md#link-a-payment-to-a-person).

:::diagram join-flow
This diagram shows how someone joins online and what happens if they cancel on PayPal, are already in Potluck, or PayPal is slow.
:::

## Get ready for the AGM
<!-- search: agm, annual general meeting, voting list, who can vote, members list, notice, bylaws, quorum, board -->

You have two jobs: to find out who can vote and to send the notice to every member.

**Who can vote:** Everyone whose membership is current can vote. People who cancelled can't vote. Unsubscribing from emails doesn't change anyone's vote.

1. In **People**, open the **Membership** filter and tick **Subscribed** and **Unsubscribed**. Leave **Cancelled** unticked.
2. Select the download button for a spreadsheet of exactly that list. Bring it to the meeting.

**To send the notice to everyone, even people who unsubscribed:**

1. [Write a new automatic email](./admin-automatic-emails.md#write-a-new-automatic-email). For **Starts when**, pick **a set date** and choose the day it should go.
2. Leave **Who gets it** empty, so every member gets it.
3. Tick **Also send to unsubscribed members**. Members must get legal notices like this one.
4. Publish it. It goes out at about 10:30 am on that date.

> **Heads up:** Only use **Also send to unsubscribed members** for notices SDC must legally send. People who unsubscribed asked not to get anything else.

:::related
- [Find someone](./admin-people.md#find-someone) — This explains how the Membership filter works.
- [Send a required notice to everyone](./admin-automatic-emails.md#send-a-required-notice-to-everyone) — This describes the setting in detail.
- [Unsubscribe, cancel or delete](#someone-wants-to-stop-hearing-from-sdc-or-leave) — This shows who keeps a vote and who doesn't.
:::

## Remind members to renew
<!-- search: renewal, renew, reminder, expire, expiry, 11 months, anniversary, membership ending, annual -->

Membership lasts a year from the day someone joins. People who pay online renew automatically through PayPal. People who paid cash need to pay again.

If nobody pays, the membership ends on its own 30 days after its end date. Potluck sends them no email about it, so your reminder is the only notice they get. See [A membership ended and nobody cancelled it](./admin-people.md#a-membership-ended-and-nobody-cancelled-it).

Send each group its own reminder about a month before:

1. [Write an automatic email](./admin-automatic-emails.md#write-a-new-automatic-email) for online payers: it starts when **a member joins**, then sends **After a delay** of **11 months**. Say "Your membership renews automatically on…". Under **Who gets it**, **Exclude** the **Paid cash** tag.
2. Write a second email for cash payers with the same timing. Under **Who gets it**, **Send to** the **Paid cash** tag. Say "It's time to renew" and include the join page link, so they can pay online this time.

> **Good to know:** "11 months after joining" works for a member's first year. A reminder for later years isn't available yet. Until it is, check **People** each month for members coming up on another year: use the **Joined** filter, or add the **Joined** column with **Show columns** (at the right end of the column headings) and sort by it.

:::related
- [Choose who gets an email](./admin-automatic-emails.md#choose-who-gets-an-email) — This compares Send to with Exclude, with examples.
- [Add someone who paid by cash or e-transfer](#add-someone-who-paid-by-cash-or-e-transfer) — This explains where the Paid cash tag comes from.
:::

## Someone wants to stop hearing from SDC, or leave
<!-- search: unsubscribe, cancel, delete, leave, quit, stop emails, remove, forget me, privacy, difference -->

People say "take me off the list" and mean different things. Ask which one they want, then do just that.

| They want to… | Do this | Their vote | Their history |
|---|---|---|---|
| Stop getting emails but stay a member | [Unsubscribe them](./admin-people.md#unsubscribe-someone-who-asks) | They keep it | Potluck keeps it |
| End their membership | [Cancel their membership](./admin-people.md#cancel-someones-membership) | It ends right away | Potluck keeps it, and they can rejoin |
| Be removed from SDC's records | [Delete them](./admin-people.md#delete-someone-who-asks-to-be-forgotten) | It ends | Potluck deletes it for good (payments stay) |

Members can also do the first two themselves from the links at the bottom of every email.

A membership can also end without anyone asking: when its year is up and nobody is paying, it ends on its own 30 days after its end date. The person shows as **Cancelled**, with their history kept, and gets no email. See [A membership ended and nobody cancelled it](./admin-people.md#a-membership-ended-and-nobody-cancelled-it).

:::diagram person-states
This diagram shows what unsubscribe, cancel and delete each do. Only a delete can't be undone.
:::

## Help a member who's stuck
<!-- search: member stuck, member can't, link doesn't work, paid but not in people, can't cancel, can't unsubscribe, member needs help, member called, member emailed -->

Members have no account to sign in to, so when something goes wrong they contact you. Find out which page they're on, then fix it from **People**.

1. Ask what they see. Match it to a page in [What members see](./admin-member-side.md#the-pages-members-can-reach).
2. Look them up in [People](./admin-people.md#find-someone) by the email they used, and open their panel to check **Activity** and **Payments**.
3. If a link doesn't work, do the job for them: [unsubscribe](./admin-people.md#unsubscribe-someone-who-asks) or [cancel](./admin-people.md#cancel-someones-membership) them.
4. If they paid but aren't in People, check [Payments](./admin-payments.md#link-a-payment-to-a-person) for a payment marked **Not linked**.

:::related
- [They say the link doesn't work](./admin-member-side.md#they-say-the-link-doesnt-work) — This explains what each error page means.
- [They paid but aren't in People](./admin-member-side.md#they-paid-but-arent-in-people) — This explains where a payment goes when it can't find a person.
- [They want to stop emails but stay a member](./admin-member-side.md#they-want-to-stop-emails-but-stay-a-member) — Use unsubscribe, not cancel.
:::

## Send an urgent email to everyone
<!-- search: urgent, send now, right away, immediately, today, announcement, blast, newsletter, one-off email, mass email -->

Potluck sends emails once a day, at about 10:30 am. There's no way to send one immediately.

- **For today:** in **People**, filter the list, select the copy button to copy everyone's email address, and paste them into the **Bcc** field of your usual email account.
- **For tomorrow morning or a set day:** make an automatic email that starts on **a set date**. It goes out at about 10:30 am that day.

:::diagram daily-send
This diagram shows what happens at the daily send. Anything you approve after 10:30 am goes out the next day.
:::

## Run a signup drive at an event
<!-- search: event, booth, tabling, fair, qr code, poster, campaign, track, which event, sign-up sheet -->

Give each event its own link and QR code, so you can see how many people it brought in.

1. Before the event, [make a signup link](./admin-signup-links.md#make-a-link-for-an-event) named after it, like "Fall community fair 2026".
2. [Download its QR code](./admin-signup-links.md#share-a-link-or-its-qr-code) and put it on a poster or table card.
3. For people who'd rather pay cash, use a paper sign-up sheet, then [import it](./admin-people.md#import-people-from-a-spreadsheet) afterwards with a tag for the event.
4. Afterwards, check **Signup links** for how many people opened the link and how many joined.

## Send the community survey to new members
<!-- search: survey, intake, questionnaire, feedback, ask members, interests, 3 months, 6 months -->

Ask new members about their interests a few months after they join, with an email that carries each person's own survey link.

1. [Write an automatic email](./admin-automatic-emails.md#write-a-new-automatic-email) that starts when **a member joins** and sends **After a delay** of **3 months**.
2. In the message, select **Personalize** and choose **Community survey link**. Each person gets their own link.
3. Publish it. To ask again later, make a second email at 6 months.

Answers show on **Community survey** as they come in.

## Cover for someone who's away
<!-- search: vacation, holiday, away, leave, out of office, cover, backup, alerts, who approves -->

Make sure emails waiting for approval still go out, and someone hears about new members and payments, while you're away.

1. Make sure the person covering is an admin. If not, [invite them](./admin-admins.md#invite-a-new-admin).
2. In **Settings**, [add them to the email alerts](./admin-settings.md#choose-your-email-alerts) you get, especially **Email waiting for review** and **Email past due**.
3. Tell them which automatic emails wait for approval, so they check the **Outbox** each morning before 10:30 am.

When you're back, take them off the alerts.

## Handle an organisation's membership
<!-- search: organisation, organization, group membership, business, two reps, company, partner -->

An organisation's membership covers two representatives who share one vote. Potluck doesn't have a separate organisation type, so use a tag.

1. Add each representative as a person (or they can each join online).
2. [Make a tag](./admin-tags.md#make-a-new-tag) with the organisation's name, or one tag called **Organisation**, and add it to both.
3. To find them later, filter **People** by that tag.

## Thank a group of members differently
<!-- search: donor, major donor, leadership, gifted, gifted membership, sponsor, vip, thank you, special email, segment, tier -->

For example, you can send a personal thank-you to people who gave $1,000 or more.

1. [Tag them](./admin-people.md#tag-people), for example **Leadership donor**.
2. [Write an automatic email](./admin-automatic-emails.md#write-a-new-automatic-email) that starts when **a tag is added to a member** and pick that tag.
3. Tick **Wait for approval before sending** so you can add a personal line to each one.

From then on, tagging someone lines up their thank-you in the **Outbox**.

People who support gifted memberships don't need a tag. Write an email that starts when **a member joins** and, under **Who gets it**, add **Gifted membership** to **Send to**. Add **Gifted membership** to **Exclude** on your usual welcome email, so they don't get both. See [Send an email to some tiers only](./admin-automatic-emails.md#send-an-email-to-some-tiers-only).

## Hand Potluck over to a new staff member
<!-- search: new staff, handover, onboarding staff, give access, someone leaving, replace admin -->

Give the new person access and the alerts, then take them away from the person leaving.

1. [Invite them as an admin](./admin-admins.md#invite-a-new-admin).
2. Move the [email alerts](./admin-settings.md#choose-your-email-alerts) to them.
3. Point them to this page and [Getting started](./admin-getting-started.md).
4. When the person leaving is done, [remove them as an admin](./admin-admins.md#remove-an-admin). There must always be at least one admin.
