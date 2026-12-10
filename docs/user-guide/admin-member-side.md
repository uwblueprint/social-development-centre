# What members see

Members never sign in to Potluck. They only use pages that open from a link: the join page, and the links at the bottom of SDC's emails. Use this guide when a member says something isn't working and you need to know what they're looking at, what to tell them, and what you'll see in Potluck afterwards.

## The pages members can reach

<!-- search: member side, what members see, member pages, links, no login, members sign in, member area, member portal, where do members go -->

| Page | How a member gets there | What it's for |
|---|---|---|
| **Join page** | They open a link on SDC's website, a signup link or a friend's invite | Pay with PayPal and become a member. |
| **Thank-you page** | PayPal sends them back here after paying | Confirms they're a member. |
| **Invite a friend** | They select the **Refer a friend** link at the bottom of an email to a member | Invite a friend, by email or with a link. |
| **Unsubscribe** | They select **Unsubscribe from emails** at the bottom of any email | Stop getting emails. They stay a member. |
| **Cancel membership** | They select **Cancel membership** at the bottom of an email or on the unsubscribe page | End their membership. |
| **Community survey** | They select **Take the community survey** in an email | Answer SDC's questions. |

Every link in an email is personal: it knows who the member is. That's why there's no sign-in, and it means:

- There is no page where a member can look up their own details. If they want to see what they paid, point them to their PayPal receipts.
- You can't send a member their link. They need to open it from an email SDC sent them. If they can't find one, do the action for them in **People**.
- Opening a link never changes anything by itself. Unsubscribing, cancelling and joining only happen when the member selects the button.

> **Heads up:** Tell members not to forward SDC emails. Their unsubscribe, cancel and invite links work for whoever opens them.

:::dev
- **Routes:** `src/app/join/`, `src/app/join/thank-you/`, `src/app/refer/[token]/`, `src/app/unsubscribe/[token]/`, `src/app/cancel/[token]/`, `src/app/survey/[token]/`
- **The personal link:** the person's `people.unsubscribe_token`; the survey uses its own per-invite token
- **No member sign-in:** `docs/launch/backend-needed.md` (section 12)
:::

## Joining SDC

<!-- search: join, sign up, become a member, pay, paypal, join page, membership form, new member, rejoin, join again -->

**What it does:** It lets anyone become a member by paying for a yearly membership with PayPal. You change its words and prices in [Join page](./admin-join-page.md).

**What the member sees**

1. They open the join page. It shows a short welcome with the benefits you chose, then a form. If a friend invited them, the heading names that friend.
2. They enter **First name**, **Last name** and **Email address**, and choose a **Membership tier**.
3. If they like, they tick **Support gifted memberships**. It adds the tier's price again, so a $25 tier costs $50 a year.
4. They select the **Pay with PayPal** button, which shows the yearly total.
5. They approve the yearly payment on PayPal's own page.
6. PayPal sends them back to SDC. The page opens with **Welcome to SDC, {first name}!**, a summary of their **Membership**, what they paid and when it **Renews**, and **What happens next** (the steps you set on the Join page).
7. PayPal emails them a receipt. Your own welcome emails follow, if you've set them up.

![The join page opens with the benefits you chose and a Become a member button that starts the form.](img/admin-member-side/joining-sdc.png "The join page shows your membership benefits first, and the member selects Become a member to reach the form.")

![After paying, the thank-you page says Welcome to SDC and shows their tier, the amount and the renewal date.](img/admin-member-side/joining-sdc-thank-you.png "After PayPal, the thank-you page welcomes them and shows their tier, what they paid and when it renews.")

**What you see afterwards**

- They appear in [People](./admin-people.md#see-someones-details) with their tier. A **Joined** line starts their **Activity**.
- Their payment shows in [Payments](./admin-payments.md). If they supported gifted memberships, the gift shows as its own payment, marked **Gifted membership**, and they get a **Gifted membership** tag in People.
- The bell says "{name} joined".
- If they used a signup link, that link's **Joins** goes up by one. If a friend invited them, their Activity says **Joined through a referral from {name}**.
- Every automatic email that starts when a member joins lines up for them in the [Outbox](./admin-outbox.md).

Their membership starts when PayPal confirms the payment. That's usually seconds, and the thank-you page waits and updates by itself if PayPal is slow.

**If something goes wrong**

- **Payment cancelled, so you haven't been charged. Your details are still here.** They selected Cancel on PayPal. Nothing was charged. They can pay again.
- **Something went wrong. Try again.** They may already pay for a membership, or they started joining with that email more than five times in an hour. Check [People](./admin-people.md#find-someone) first. If they're already a member, there's nothing to do.
- **We couldn't reach PayPal. Try again in a few minutes.** PayPal is down or slow. Nothing was charged.
- **That membership isn't available. Refresh the page and try again.** The tier was removed or changed while they were on the page. They should reload.
- **Someone who cancelled** can join again with the same email. They keep their history, and it starts a new year.
- **Someone you added by hand** (for example, they paid cash) can pay online with the same email. They stay one person.

:::dev
- **Screens:** `src/app/join/page.tsx` (form, `?source=` and `?ref=`), `src/app/join/thank-you/page.tsx`; layout in `src/app/design/membership/`
- **Action:** `startJoin` in `src/features/join/actions.ts` → PayPal subscription, then RPC `begin_join` (table `join_requests`, pending row in `subscriptions`)
- **Completion:** `completeJoin` (`src/features/join/complete.ts`) → RPC `complete_join`; run by the PayPal webhook or the thank-you page, whichever comes first
- **Limits:** five starts an hour per email; an email already paying is refused
- **Gifted memberships:** the checkbox shows unless `GIFTS_ENABLED` is off (`src/features/join/gifts.ts`) and once `gifts_ready()` is true; the gift is a `payments` row with kind `gift` (`docs/backend/join.md`)
- **More:** `docs/backend/join.md`
:::

## Joining from a signup link

<!-- search: signup link, qr code, event link, source, utm, which link did they use, link from poster, counted join -->

A signup link opens the same join page. The only difference is that Potluck counts the visit.

1. The member scans the QR code or opens the link.
2. They join as above.

In [Signup links](./admin-signup-links.md), **Clicks** goes up when the page opens, and **Joins** goes up once PayPal confirms their payment.

**If something goes wrong**

- **Joins stayed at 0:** they paid cash, used a different link, or PayPal hasn't confirmed yet. See [Someone joined at the event but the link shows 0 joins](./admin-signup-links.md#someone-joined-at-the-event-but-the-link-shows-0-joins).
- **The link shows the usual join page:** that's correct. Signup links don't change what members see.

:::dev
- **Screen:** `src/app/join/page.tsx` (`?source=<slug>`); click counted in the browser by `src/features/join/SignupLinkClick.tsx` → `recordSignupLinkClick` → RPC `record_signup_link_click`
- **Join counted:** inside `complete_join`
:::

## Inviting a friend

<!-- search: refer a friend, invite a friend, referral, referral link, invite email, friend, share, tell a friend, refer -->

**What it does:** It lets a member invite a friend to join. It opens from the invite link at the bottom of every email to a member. You can reword that link in [Settings](./admin-settings.md#change-the-email-footer). It says **Refer a friend** until you change it.

**What the member sees**

1. The page says **Thank you for inviting a friend to the SDC community, {first name}**.
2. They enter **Recipient's name** and **Recipient's email address**, then select **Next**.
3. They choose how to invite them:
   - **Send invite** under "We'll email {friend} for you". SDC sends one short note.
   - **Copy link** (**Share** on a phone) to send the friend their own link themselves.
4. The page says **Thank you! We've emailed {friend} an invite.**, or **Thanks for sharing SDC with {friend}.** under a copied link.

The friend's email is from SDC. Its subject is "{member's name} invited you to join SDC". It tells them who invited them and links to the join page. It has an unsubscribe link, and it's the only email they get unless they join.

**What you see afterwards**

- The member's Activity in [People](./admin-people.md#what-each-activity-line-means) shows **Referred {friend}**.
- When the friend joins, the member's Activity shows **{friend} joined from their invite**, the friend's shows **Joined through a referral from {member}**, and the bell tells you.
- If you've written an automatic email that starts when a referred friend joins, the member gets it. Nothing else emails the member.
- The invite email goes out straight away. You can't review it first, and it doesn't wait in the Outbox.

**If something goes wrong**

- **That's your email address. Enter your friend's.** The member typed their own address.
- **You've referred 10 people today. Try again tomorrow.** There's a limit of 10 new friends a day.
- **You invited {friend} on {date}, thank you! We only email once.** SDC emails each address once, ever. The member can share the friend's link instead.
- **The friend says they got nothing.** The page never says whether an email went out. It stays quiet if the friend is already a member, unsubscribed, or their address bounced. Ask the member to use **Copy link** and send it themselves.
- **This link doesn't work.** The member's link is incomplete, or they're no longer a member. Ask them to open **Refer a friend** from their latest email. Only current members can invite friends.

:::dev
- **Screen:** `src/app/refer/[token]/page.tsx`, `src/features/referrals/ReferPage.tsx`; words in `src/features/referrals/copy.ts`
- **Action:** `referFriend` in `src/features/referrals/actions.ts` → RPCs `referral_page`, `refer_friend`; the friend's link is `/join?ref=<referral id>` (`join_referrer` names the member on the join page)
- **Invite email:** `sendReferralInvites` in `src/features/referrals/invites.ts` → RPC `claim_referral_invites`; the daily run retries ones that failed
- **Rules:** one invite email per address ever; 10 new referrals per member a day
- **More:** `docs/backend/referrals.md`
:::

## Unsubscribing from emails

<!-- search: unsubscribe, stop emails, opt out, too many emails, unsubscribe link, resubscribe, unsubscribed by mistake, one click, spam -->

**What it does:** It stops SDC's emails. They stay a member and keep their vote.

**What the member sees**

1. They select **Unsubscribe from emails** at the bottom of any email. The page is called **Unsubscribe from SDC emails**.
2. If they like, they answer **Mind telling us why you are unsubscribing?**: "I get too many emails", "The emails aren't relevant to me" or "I don't want to be involved with SDC anymore".
3. They select **Unsubscribe**.
4. The page says **You're unsubscribed from emails**. For a member it adds that their membership is still active, and when it renews.
5. Below that, side by side, they can select **Resubscribe** if it was a mistake, or **Cancel membership** if they meant to leave.

Opening the page doesn't unsubscribe anyone. Some mail apps show their own **Unsubscribe** near the sender's name. That opens this same page.

**What you see afterwards**

- Their Activity shows **Unsubscribed from emails**, with **From an email's unsubscribe link** under it.
- Their upcoming emails leave the [Outbox](./admin-outbox.md).
- Required notices still reach them, if you ticked **Also send to unsubscribed members** on that email.
- If they resubscribe, Activity shows **Resubscribed**.

**If something goes wrong**

- **This link doesn't work.** The link is incomplete. Ask them to open **Unsubscribe from emails** from a recent SDC email. The page also tells them to email SDC, and you can [unsubscribe them yourself](./admin-people.md#unsubscribe-someone-who-asks).
- **We couldn't unsubscribe you. Check your connection and try again.** They were offline. They should try again.
- **They say they unsubscribed but still got an email.** An email already waiting may have been sent before, or it may be a required notice. See [Someone is still getting emails after I unsubscribed them](./admin-people.md#someone-is-still-getting-emails-after-i-unsubscribed-them).

![The unsubscribe page has a heading and one Unsubscribe button.](img/admin-member-side/unsubscribing-from-emails.png "The unsubscribe page has one button. Opening the page changes nothing until they select Unsubscribe.")

![After unsubscribing, the page says You're unsubscribed from emails and offers a Resubscribe button.](img/admin-member-side/unsubscribing-from-emails-done.png "After they unsubscribe, the page confirms it and offers Resubscribe in case they change their mind.")

Their answer to the "why" question is saved, but Potluck doesn't show it anywhere yet.

:::dev
- **Screen:** `src/app/unsubscribe/[token]/page.tsx`, `src/features/unsubscribe/UnsubscribeFlow.tsx`; words in `src/features/unsubscribe/copy.tsx`
- **Actions:** `unsubscribe` / `resubscribe` in `src/features/unsubscribe/actions.ts` → RPCs `unsubscribe_by_token`, `resubscribe_by_token`; both are safe to repeat
- **Also:** `POST /unsubscribe/<token>/one-click` (`src/app/unsubscribe/[token]/one-click/route.ts`) unsubscribes without a page; emails carry a `List-Unsubscribe` link (`src/features/automatic-emails/sender.ts`)
- **The "why" answer:** `give_unsubscribe_reason` → `people.unsubscribe_why`; no screen shows it yet (`docs/backend/unsubscribe.md`)
- **More:** `docs/backend/unsubscribe.md`
:::

## Cancelling a membership

<!-- search: cancel membership, member cancelled, quit, leave, stop paying, stop paypal, cancel link, cancellation email, rejoin, keep membership -->

**What it does:** It ends the membership at once and stops PayPal charging them.

**What the member sees**

1. They select **Cancel membership** at the bottom of an email, or on the unsubscribe page. The page is titled **Before you go**.
2. They can pick the main reason from **What's the main reason you're cancelling?**: "I get too many emails", "It's too expensive right now" or "I don't want to be involved with SDC anymore". Then they select **Continue**.
3. If they picked "I get too many emails", a page asks **Unsubscribe from emails instead?** They can select **Unsubscribe from emails** to stop the emails and stay a member, or **Continue to cancel**. Someone who is already unsubscribed doesn't see this page.
4. The next page, **Cancel your membership?**, says their voting rights and member benefits end immediately, that memberships are yearly and non-refundable, and that they won't be charged again. They select **Confirm cancellation**.
5. The last page says **Your membership has been cancelled**, thanks them, and says when they became a member and for how long. Someone who was a member for less than a month only sees the thanks. It has a **rejoin** link.

On any page before they confirm, **Keep membership** stops the cancellation and shows **Your membership is kept active**.

![The first cancel page asks for the main reason and offers Keep membership beside Continue.](img/admin-member-side/cancelling-a-membership.png "The first cancel page asks why they are leaving, and it always offers Keep membership.")

![The second cancel page says their benefits end immediately, memberships are yearly and non-refundable, and they won't be charged again.](img/admin-member-side/cancelling-a-membership-confirm.png "The membership only ends when they select Confirm cancellation on this page.")

SDC doesn't refund memberships. The page tells them memberships are non-refundable before they confirm.

**What you see afterwards**

- Their Activity shows **Cancelled membership**, and they show as **Cancelled** in [People](./admin-people.md#find-someone). Their history stays.
- The bell says they cancelled, with their reason if they gave one. Admins who chose the **Membership cancelled** alert also get an email.
- PayPal stops charging them.
- They get an email, **Your SDC membership is cancelled**, with a **Rejoin SDC** link. It tells them they'll keep getting SDC emails unless they unsubscribe.

Cancelling doesn't unsubscribe them. If they want both, they need to unsubscribe too. If they chose **Unsubscribe from emails** instead of cancelling, they stay a member and you see what [Unsubscribing from emails](#unsubscribing-from-emails) describes.

**If something goes wrong**

- **This link doesn't work.** The link is incomplete, or the person has never been a member. Ask them to open **Cancel membership** from a recent email, or [cancel them yourself](./admin-people.md#cancel-someones-membership).
- **We couldn't cancel your membership. Check your connection and try again.** They were offline, or PayPal couldn't be reached. Nothing changed. Check their panel before telling them it's done.
- **Someone opens the link after cancelling.** They see the cancelled page again. It's safe to repeat.
- **They cancelled in PayPal instead.** That also ends their membership in Potluck.
- **They changed their mind.** Once cancelled, they join again from the join page with the same email. It starts a new year and a new payment.

The page doesn't offer a cheaper tier. Don't promise one.

:::dev
- **Screen:** `src/app/cancel/[token]/page.tsx`, `src/features/cancel-membership/CancelFlow.tsx`; words in `src/features/cancel-membership/copy.tsx`
- **Action:** `cancelByToken` in `src/features/payments/actions.ts`: ends any PayPal subscription (pending too), then RPC `cancel_by_token` → `end_membership` (table `membership_cancellations`, reason kept); starts the cancellation email
- **Email:** `sendCancellationEmails` in `src/features/cancel-membership/email.ts` → RPC `claim_cancellation_emails`; the daily run retries
- **Unsubscribe instead:** the same `unsubscribe` action as the unsubscribe page, with no "why" answer
- **Hidden in production:** the pay-less offer (designed in `src/app/design/cancel-membership/`, no backend)
- **More:** `docs/backend/system-emails.md`
:::

## Answering the community survey

<!-- search: survey, community survey, survey link, questions, envelope, answers, finish survey, survey closed, survey didn't save -->

**What it does:** It collects members' answers to the questions you set in [Community survey](./admin-community-survey.md).

**What the member sees**

1. They select **Take the community survey** in an email.
2. They open the envelope: **Open your letter from SDC**.
3. They select **Begin** (or **Continue**, if they started before).
4. They answer one question at a time with **Next**, or **Skip for now** on questions that aren't required.
5. On the last question they select **Finish**. The page says **Thank you**.

![The survey opens on an envelope that the member selects to open their letter from SDC.](img/admin-member-side/answering-the-community-survey.png "The survey opens on an envelope, and the questions start once they open it.")

Each answer saves as they go, so they can close the page and come back to the same link later.

**What you see afterwards**

- Their answers appear under **Responses** in [Community survey](./admin-community-survey.md#see-what-people-said).

**If something goes wrong**

- **We couldn't find that link.** They copied part of the address. Ask them to open the link from the email itself.
- **This link has closed.** A survey link stops working 60 days after it's made, or when someone stops being a member. Their answers so far are kept.
- **You've already finished this survey.** They can't change their answers after finishing.
- **Answer this question to continue.** The question is required. They can't skip it.
- **We couldn't save your answer. It's still here, so try again.** Their connection dropped. The answer stays on the page.
- **They never got the survey email.** Check the automatic email that holds the link. See [Someone didn't get an email](./admin-outbox.md#someone-didnt-get-an-email).

:::dev
- **Screen:** `src/app/survey/[token]/page.tsx`, `src/features/community-survey/components/SurveyForm.tsx`; words in `surveyCopy.ts` beside it
- **Actions:** `src/features/community-survey/public.ts` → RPCs `survey_open`, `survey_save_answer`, `survey_view_question`, `survey_finish`; invites made by `create_survey_invites` in the daily run
- **More:** `docs/backend/community-survey.md`
:::

## The emails members get

<!-- search: what emails do members get, automatic emails, footer, links at the bottom, required notice, system email, receipt, which emails -->

| Email | Who sends it | When |
|---|---|---|
| PayPal receipt | PayPal | It's sent each time they pay. |
| Your automatic emails | Potluck sends these from the emails you wrote | It's sent when their trigger happens, about 10:30 am. You can review them in the [Outbox](./admin-outbox.md) first. |
| **Your SDC membership is cancelled** | Potluck | It's sent right after a membership is cancelled. It isn't sent when a membership [ends on its own](./admin-people.md#a-membership-ended-and-nobody-cancelled-it). |
| Invite from a friend | Potluck | It goes only to the friend, and only once. |

SDC doesn't send members anything else on its own, such as tier change or payment emails, so a member who asks "where's my receipt?" should check their PayPal.

Every email has the footer you set in [Settings](./admin-settings.md#change-the-email-footer):

| Link | Who gets it | Where it goes |
|---|---|---|
| **Unsubscribe from emails** | Everyone | [Unsubscribing from emails](#unsubscribing-from-emails) |
| **Cancel membership** | Members | [Cancelling a membership](#cancelling-a-membership) |
| **Refer a friend** (or your own words) | Members | [Inviting a friend](#inviting-a-friend) |

People who aren't members, like a friend who was invited or someone who just cancelled, only get the unsubscribe link.

A required notice, like the AGM notice, is an automatic email with **Also send to unsubscribed members** ticked. It's the only kind that reaches people who unsubscribed. See [Send a required notice to everyone](./admin-automatic-emails.md#send-a-required-notice-to-everyone).

:::dev
- **Footer:** `src/features/email-footer/doc.ts` (`SENT_LINKS`; refer and cancel links only where `email_deliveries.can_refer`); non-member version in `src/features/email-footer/nonMember.ts`
- **Cancellation email:** `src/features/cancel-membership/email.ts`
- **More:** `docs/backend/system-emails.md`
:::

## Troubleshooting

### They say the link doesn't work

<!-- search: link doesn't work, broken link, link expired, link not working, can't open, this link doesn't work, incomplete link -->

1. Ask which page they see. **This link doesn't work** means the address is incomplete or isn't theirs. **This link has closed** is a survey that has ended.
2. Ask them to open the link from the email again, not from a copied or typed address. Long links can break when they're pasted.
3. If they can't find an email, do it for them: [unsubscribe](./admin-people.md#unsubscribe-someone-who-asks) or [cancel](./admin-people.md#cancel-someones-membership) them in **People**.
4. If the link works for you but not for them, check the person exists in **People**. Cancelling doesn't remove them, but deleting does, and a deleted person's links stop working.

### They paid but aren't in People

<!-- search: paid but not in people, paid but not a member, not showing, missing after paying, paypal charged, no welcome email, payment went through -->

1. Search **People** by the email they typed on the join form, not the one on PayPal. They can be different.
2. Wait a few minutes and reload. Their membership starts when PayPal confirms the payment.
3. Open [Payments](./admin-payments.md) and search for them. If their payment is marked **Not linked**, [link it to the person](./admin-payments.md#link-a-payment-to-a-person).
4. If there's no payment, they probably didn't finish on PayPal. Ask them to join again.
5. If they paid twice, the second one is cancelled so it never renews, and its first payment shows as **Not linked**. Tell them to expect it from PayPal.

### They want to stop emails but stay a member

<!-- search: stop emails stay member, unsubscribe not cancel, too many emails, keep membership no emails, want vote but no emails -->

They want to unsubscribe, not cancel. Send them to **Unsubscribe from emails** at the bottom of any email, or do it in [People](./admin-people.md#unsubscribe-someone-who-asks). They keep their membership and vote. If they said "cancel", check what they mean first: cancelling ends the membership.

### They can't find their cancel link

<!-- search: can't find cancel link, no cancel link, where is cancel, no footer link, cancel button missing -->

The link is at the very bottom of any email SDC sent to a member, after **Unsubscribe from emails**. If they've deleted every email, cancel them yourself in [People](./admin-people.md#cancel-someones-membership), and let them know. They get the cancellation email too.

### They cancelled but were charged again

<!-- search: charged after cancel, still charged, paypal charged again, refund, cancelled but billed -->

Open their panel in **People**. If it says **Cancelled**, Potluck has stopped their PayPal payments. If it doesn't, the cancel didn't go through: [cancel them yourself](./admin-people.md#cancel-someones-membership). SDC doesn't refund memberships, but a payment taken after cancelling is worth checking in [Payments](./admin-payments.md).

### They didn't get the email with their link

<!-- search: no email, didn't receive, email missing, spam folder, can't find email, bounced -->

Check **Emails** in their panel in [People](./admin-people.md#see-someones-details), then see [Someone didn't get an email](./admin-outbox.md#someone-didnt-get-an-email). An unsubscribed person doesn't get automatic emails, including ones with a survey link.

### They want to see their membership details

<!-- search: member login, member portal, my account, check my membership, renewal date, when does it renew, receipt, change card -->

There's no member area to sign in to. Their receipts and payment method are in PayPal. You can see their tier and payments in [People](./admin-people.md#see-someones-details). Changing tier isn't something members can do themselves yet.

## Related guides

:::related
- [Unsubscribe, cancel or delete](./admin-common-jobs.md#someone-wants-to-stop-hearing-from-sdc-or-leave) — This shows which action to use when someone asks to be removed.
- [Join page](./admin-join-page.md) — Change what members read before they pay.
- [Signup links](./admin-signup-links.md) — These are links for events, with counts.
- [Community survey](./admin-community-survey.md) — These are the questions members answer.
- [Settings](./admin-settings.md#change-the-email-footer) — These are the footer links at the bottom of every email.
- [People](./admin-people.md) — This is where you see and fix a member's record.
:::
