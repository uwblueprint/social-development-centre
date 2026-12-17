# Membership Platform Demo and Integration

- **Date:** Friday, 27 November 2026, 12:09 to 1:07 PM (Eastern)
- **Who:** Suhanya Ketheeswaran, Sarah Ranco, Meagan Snyder (SDC), Gaurav Shah (Blueprint)
- **Source:** [Wispr Flow notes](https://notes.wisprflow.ai/shared/Qm9kGq48470oPDhjd8ZlRMF2a4ieHaNWuHxp2SSpAA8)

## Summary

Membership platform demo surfaced fixes: remove the pause option, cancellation is immediate, recorded payments need tiers. PayPal integration with Meagan Snyder set for Tuesday 3:00 before Wednesday handoff.

### Platform Walkthrough
- Members join via a landing page, choose a tier or gift, then pay on SDC's own PayPal page; PayPal notifies the platform.
- Offline payers (e.g. e-transfer) can be added manually or bulk-imported from a spreadsheet template with tags.
- Spreadsheet template cannot show existing tags as a dropdown since tags are user-created; Gaurav Shah may look into it.
- Intake form renamed Community Survey so it can be resent, e.g. at 3-month and 6-month marks.
- Editing an Outbox email severs it from its template; larger changes belong in automatic emails.
- Automatic emails can be previewed by member journey and tag combinations, with tag exclusions (e.g. prospects, staff).
- New option sends emails to unsubscribed members, intended for legally required AGM notices.
- Notifications can email multiple people, including non-waterlooregion.org addresses, e.g. board members or vacation cover.

### Usability Issues Found
- Payments tab would not scroll; dollar sign in manual payment entry caused an error.
- Manually recorded payments cannot be matched to a tier; proposed adding tier selection when recording payments.
- 'Unmatched' payments text is confusing: covers different PayPal emails, manual adds, and separately recorded payments.
- Gifted memberships should display a dollar amount. Demo pages are not yet connected (Jesse away).

### Annual Payments and Renewals
- Membership is annual and non-refundable; monthly payments dropped because mid-year cancellations would leave unpaid balances.
    - Online payers auto-renew with a reminder email about a month before
- Cash payers cannot auto-renew; staff can tag them and set a month-11 email with the join link.
    - Join page must allow existing members to pay online and match by email
- Only the referral email ships built in; all other automatic emails must be set up by SDC with tags.

### Referral Feature
- Referral is an invite-a-friend link, based on research that friend invitations convert better than org asks.
- Lets SDC track which recruiting channels work; will appear in email footers. Non-monetary perks are up to SDC.

### Cancellation and Unsubscribe Flows
- Cancel flow asks a reason and offers retention options (lower tier, unsubscribe instead).
- Under Ontario nonprofit rules, benefits and voting rights end immediately on cancellation, not at month end.
- Membership runs 12 months from joining; fiscal year is January to December.
- Unsubscribe confirmation should say explicitly that emails stop but the membership (e.g. Sustainer) stays active.
- Canceled members are archived with history; rejoining restarts the 12 months. Flagging returning members may be tricky.

### Organizational Memberships
- Bylaws still include organizational membership (two reps, one vote); it can be handled with tags, up to 50 per person.
- An old individual/organizational sign-up page via Square is still live; unclear if the Square account exists.

### Community Survey Tab
- New tab with editable questions (like Google Forms), responses, and send stats: opened, started, completed.
- Feature is on an unmerged branch, which is why it was missing from the shared link.

### Next Steps
- (Suhanya Ketheeswaran) Check whether PayPal needs a verified business account; send an API key guide if needed
- (Suhanya Ketheeswaran) Meet Gaurav Shah Monday to ask payment and PayPal integration questions
- (Gaurav Shah) Look into a tag dropdown in the import template
- (Gaurav Shah) Fix scrolling bug and dollar-sign handling in manual payments
- (Gaurav Shah) Add tier selection to recorded payments and verify how they appear on the payments tab
- (Gaurav Shah) Support existing cash-paying members paying online via the join page, matched by email
- (Gaurav Shah) Remove the non-refundable-contradicting copy and the 'I need a break' pause option from cancel flow
- (Gaurav Shah) Clarify unsubscribe copy and swap resubscribe/cancel button placement
- (Gaurav Shah) Check with team on flagging returning members by email match
- (Gaurav Shah) Merge branches and send a link with all features
- (Gaurav Shah) Confirm Jesse and Carolyn's availability for 1:00 handoff and email the team
- (Meagan Snyder) Do PayPal integration meeting with Gaurav Shah Tuesday at 3:00
- (Suhanya Ketheeswaran) Report any bugs found while exploring the platform before Wednesday

### Decisions Made
- Canceled members lose voting rights and benefits immediately
- Organizational memberships will be handled with tags
- Wednesday: demo to team at 12:15, full handoff walkthrough at 1:00

## Transcript

Suhanya Ketheeswaran: Okay, sounds good, guys.
Sarah Ranco:  You probably had a line that got downed or something with that ice storm yesterday.
Gaurav Shah:  Probably. Okay, so I'm going to share my screen. Uh, let's do this again, hopefully this time without my Wi-Fi cutting out.
Gaurav Shah:  So, we'll start with the People tab. You have, um, all of your folks here.
Gaurav Shah:  Now, how do they enter? Well, members will have a join page that will host as kind of like a landing page.
Gaurav Shah:  They'll be able to see the benefits of membership. They'll click on Join.
Gaurav Shah:  They'll enter their name, their email. They'll select the tier that they want to do, possibly gift a membership, and then click Pay.
Gaurav Shah:  Once they click on Pay, it'll take them to PayPal, where they will pay securely on your PayPal page. It's not ours.
Gaurav Shah:  And PayPal will just send a message back to our platform and say, "Hey, you know, like, this person has paid." That way we now know that they are a member and they're in the platform.
Gaurav Shah:  If you want to add folks who are maybe paying by e-transfer or something like that, and you know they're not recorded with the landing page system, then you can always manually add a person by clicking on Add Person. Just add their first name, last name, and email, and they'll become a record in the member directory.
Gaurav Shah:  If you have a bunch of different folks that you want to do, you can always import them from a spreadsheet as well. So just download the template, fill out the name, email, stuff like that, and tags that you'd want them to have, and then upload it back up and they'll be part of the member directory as well.
Gaurav Shah:  Now, yes—
Suhanya Ketheeswaran:  Can I ask a question? So in that, in that, the add a person with, where it said Download a template, the tags column, is there like a dropdown with the existing tags? Like, how would we know what tags you—
Gaurav Shah:  That's a good question. Not right now, because the tags would be created by you, right? And so, unfortunately, the template wouldn't know which tags you've created.
Gaurav Shah:  But yeah, I can look into that a little bit further if you'd like. That's a good point.
Gaurav Shah:  Okay, and so each member record carries with it a few things. So you have the, of course, the tags that a person would have, so you can always tag them with certain things, save them.
Gaurav Shah:  You can add a note, and then you can, and it'll kind of mention who, yeah, what the note is. Activity.
Gaurav Shah:  So you can see all the different kinds of things that have happened to them. So like, if they joined with a website, if they paid certain money.
Gaurav Shah:  Actually, the attended ride for refuge is not a relevant event. Sorry, some of this data is also fake.
Gaurav Shah:  Let me, let me see if I can find a more accurate member record. They'd actually get to see.
Gaurav Shah:  Yeah, something like this. Nope.
Gaurav Shah:  Okay, the core payment, the core things that you'd see in the activities panel is emails that were sent to them if they referred someone, if they unsubscribed or canceled, and if they paid. So payments-related stuff.
Gaurav Shah:  And that would be that. And you can also see the intake form responses from here.
Gaurav Shah:  I'm just, we updated the name to Community Survey just so that, you know, if you want to send it multiple times, it's not just called an intake form. You can send it at the 3-month mark, 6-month mark, if you want to kind of see what your members care about.
Gaurav Shah:  So I'm trying to find one where the intake form has been filled out. It's okay, I'll show that to you later.
Gaurav Shah:  And you can always search for people by their names, by their tags.
Gaurav Shah:  Done Organizer, for example. And you can always filter for them by kind of all the different columns.
Gaurav Shah:  So very standard spreadsheet stuff.
Suhanya Ketheeswaran:  Can you click on the filter part again? This is so exciting. Not tag, interest ways, huh?
Gaurav Shah:  This is, these are based on the intake form, actually. So if they fill out location and stuff like that from the intake form, we'd get that. Outbox.
Gaurav Shah:  Okay, Outbox is all the emails that are going to be sent out. I mean, Suhanya, you've seen this before, but TL;DR, you're able to approve emails that are waiting for your approval or just look at all of the emails that are going to get sent out from the All tab.
Gaurav Shah:  And at any point before an email goes out, you can always edit the email. So if you want to add a little personal detail or if you want to edit it, you can do that.
Gaurav Shah:  When you edit an Outbox email, it severs the connection from the template that you've created. So now if you update the template, you're no longer editing this Outbox email because you've already edited it once.
Gaurav Shah:  Does that kind of make sense? Like if you've deviated past the template, then if you edit the template, this cannot, can no longer be edited because we don't know what part of the template should apply here versus your original edits.
Suhanya Ketheeswaran:  Okay, got it.
Gaurav Shah:  So editing an email from the Outbox is kind of reserved for, we, the rest of this email is good. I just want to add something before it goes out. If there's larger changes where like this, this entire template has to be changed, you'll do that in automatic emails.
Gaurav Shah:  Which we will get to in a second. Then there's the payments tab.
Gaurav Shah:  So all of your membership stats around how much money did you raise this month, how many paying members you have. Gifted memberships will actually be a dollar amount.
Gaurav Shah:  That's an old version of our UI. You can see how much has been earned across the month.
Gaurav Shah:  Then you can always change the time period between something like this to get the data. I assume this is important for reporting and finance, but I'm curious if there's any other specific things that you think finance would need from you related to memberships.
Suhanya Ketheeswaran:  I can't think of anything, Gaurav, and they haven't flagged anything for us.
Gaurav Shah:  Okay, no worries. Worst case, you always have the ability to just download the raw data, and so Excel wrangling will help you get whatever else you need. Okay, automatic emails.
Gaurav Shah:  This was the core, like the magnum, magnum opus of this project, right? Like how do we create templates and how do we make sure that they get sent to the right person at the right time?
Gaurav Shah:  And so here's where you create all of your things and you view them by the member journey. So when members, let's say I want to look at what a monthly donor, someone with a monthly donor tag would see, you just click on that.
Gaurav Shah:  It'll filter for that. So when they join, they will, within 24 hours, get the thank you email and they'll get the welcome back.
Gaurav Shah:  And then after 3 months, they'll get the 3-month check-in. Again, you would create these emails.
Gaurav Shah:  These are just template, templates that we've added for now. And then when someone's referral joins, they will see that referral thank you email.
Gaurav Shah:  Okay, and if you want to see what someone with multiple different tags would see. So if you're like curious about maybe you have folks who are monthly donors who are also interested in food bank and housing, you could just click on multiple tags and it'll kind of show you all the emails and the journey that they would get.
Gaurav Shah:  And if you want to see someone who absolutely does not have laps, then you can double tap on that as well to remove. So someone without laps will get these.
Gaurav Shah:  It's helpful to also, in automatic emails, set it up so that it does not send. Like honestly, you might have a lot of tags and they exclude.
Gaurav Shah:  Oh, sorry. When David mentioned how you might want to do prospecting, you might exclude prospects from receiving the join email or from the, from other emails if you have kind of folks who are not members in the system.
Gaurav Shah:  Or if you have staff, for example, you might exclude them from certain emails. We've gone through the system before.
Gaurav Shah:  The one thing that I've added since our last conversations is the also sent to unsubscribed members. So this is only for your like annual general meeting updates and things like that.
Gaurav Shah:  So if you do actually need to send something, you can bypass, you know, that email. But if you don't check this box, then it won't, will not go to someone who's clicked on unsubscribe from the emails.
Gaurav Shah:  Okay, I'll discard this for now. Signup links.
Gaurav Shah:  We spoke about this as well. These are for when you're doing campaigns and you want to sort of create a link.
Gaurav Shah:  Let's say I'm campaigning at, or like I'm kind of creating a booth at Kishner Market, Kishner Farmers Market.
Gaurav Shah:  You'd create that. It'll give you a QR code that people at the market can scan or a link that they can click on.
Gaurav Shah:  You can copy the link or download the QR code. And it'll take them straight to the join page where they can kind of see the benefits of membership, enter their details, and then pay.
Gaurav Shah:  Admins. This is where you manage all the people who have access to this platform.
Gaurav Shah:  So you'll add their names, their emails here, and you can remove them. There always must have to be one person on the platform.
Gaurav Shah:  Like the last person cannot just leave without adding someone else to take their spot. That way, at least someone in SDC has access.
Gaurav Shah:  Well, you have the settings tab, which supports notifications. So I don't know if I've shown you this feature before, but we have notifications now.
Gaurav Shah:  So if an email is waiting for you in the Outbox, if someone joined, if someone canceled, if someone's card was declined, you will be notified via the notifications panel. And you can select if you want to receive an email for certain kinds of things.
Gaurav Shah:  So in this case, for example, Outbox alerts. You know, Suhanya, your email is listed.
Gaurav Shah:  So if there are any alerts, you'll receive an email kind of whenever it's relevant. That way you don't have to remember to keep coming back to the platform again and again.
Gaurav Shah:  Or if like, if you are going, like a simple use case for this is, let's say you're going on vacation and you'd like someone to help cover for you. You just add their emails here.
Gaurav Shah:  So even if they forget to check the platform, it's likely that they'll get those, they will get those emails and they'll come back to the platform. And you'll add them as an admin here.
Suhanya Ketheeswaran:  Okay, so the notification will show up as an email in their inbox, not as like a notification when they sign in.
Gaurav Shah:  Exactly. You have the notifications on platform, which will show everything. And then if there's specific things that you want to receive in your inbox, you can select them here.
Suhanya Ketheeswaran:  Okay, this is new.
Gaurav Shah:  Yeah. So that part's exciting too. And that's, and then you have documentation, which isn't filled out yet, but by the time we hand off, it will document all the different parts of the platform, all of the steps that you can take.
Gaurav Shah:  Sarah, you remember from the CMS, for example, how we had, or Suhanya, I'm not sure if you were there for this or not. With the CMS, there was also a documentation tab with all of kind of what you could do.
Gaurav Shah:  I'm hoping that we can do something similar here so that you.
Suhanya Ketheeswaran:  Was the documentation tab the help tab? Like where it had instructions?
Gaurav Shah:  So similar thing there. And that's the platform. Okay, let me stop sharing and see if the link is ready.
Gaurav Shah:  I was trying to, I was trying to get a link set up in the background while I was presenting.
Sarah Ranco:  This is like the coolest thing. Like I'm still like, I'm like I'm still stuck on the, you can still send emails to people even if they're unsubscribed because like I know that they're still on the list like for the required members. And I was like, like.
Suhanya Ketheeswaran:  Right?
Sarah Ranco:  Technology has gone so far since the last time I had to deal with this shit. So I was like, it's great.
Suhanya Ketheeswaran:  Because we had this conversation last Friday and I fully thought, okay, if someone's unsubscribed, but we still have like a legal responsibility to invite them to the AGM, we'll just send that from like the sdcwr@waterlooregion.org email address. But you've just integrated so that it still continues to go out from the system. Like there's no reason for us to send emails from like our Gmail anymore when we're reaching out to members.
Sarah Ranco:  Exactly. And I was already like, we were going to have a janky-ass system with like a Post-it note on the side about people who aren't actually subscribed, but we need to keep in mind. And like it's so much better.
Suhanya Ketheeswaran:  I'm so glad. This is amazing. And that notifications can go to multiple people.
Suhanya Ketheeswaran:  So if there's somebody on the board who also wants to keep tabs on every time somebody new joins or somebody leaves, we could just have that be there without it relying, like being reliant on me or somebody else on the staff team to pull those reports from the board.
Sarah Ranco:  I'm so glad. Oh, that actually gives me a question though. Could we remove that pings, which, and I can't imagine this is an issue, but I'm like, just in case, if you assign someone, if you add someone to an admin and you assign them to task, it doesn't have to have a waterlooregion.org email.
Sarah Ranco:  It could be any email. Fantastic.
Sarah Ranco:  Because I was just like, wait a minute, we've had this issue with Google Drive.
Gaurav Shah:  Oh my gosh. No, we considered it, right? For security reasons.
Gaurav Shah:  And then I think because you mentioned you have board members and volunteers were like, okay, maybe they might not have the email address. So we decided not to go with that.
Gaurav Shah:  It's always like an artificial constraint that we just did not choose to enforce. Okay, awesome.
Gaurav Shah:  So I have the link with me here. Let me see if I can, if you can log in.
Gaurav Shah:  So let me share this link with you. Sorry, trying to use my touchpad for all of this.
Gaurav Shah:  Okay, let's do this. Let's see if you're able to log in or it might ask you to.
Suhanya Ketheeswaran:  Didn't ask for login for me. Just brought me straight to the page.
Gaurav Shah:  Yeah, just let me. This is just because it's the demo version. And then like for the actual version, of course, you'll have to log in.
Gaurav Shah:  But yeah, I'll let you click around. If any of you want to screen share as you're clicking around, it's helpful to kind of see what you're doing and what you're thinking as you're going through this.
Gaurav Shah:  I'm treating this like an informal sort of usability study where like, you know, we show our product to our users and we see what they understand, what they're kind of not able to work on. And then we fix from there.
Gaurav Shah:  Suhanya, can I volunteer you to share your screen?
Suhanya Ketheeswaran:  Yeah, I'm just doing it right now.
Gaurav Shah:  Fantastic.
Suhanya Ketheeswaran:  So I have, I have a question, not about this itself, but around payments. I have questions for you around integration with PayPal. So I'll hold that for now and just continue to click around and see what I see.
Sarah Ranco:  Actually, since Megan, since you're in this chat right now, because we just talked about this two days ago, for the integration for PayPal, need like, Gaurav needs like a 10-minute meeting with either finance, whoever has some kind of login power to be able to actually set it all up. I wasn't sure if that was you or if that was mixed up.
Meagan Snyder:  So short answer, right now it's me. Long answer, hopefully we can do that right now because currently we are dealing with a verification issue with PayPal because of the changeover from our former executive director's name to my name as board co-chair. So we're in a back and forth with them, but yes, I do, I do have, I have the login anyway.
Gaurav Shah:  Okay, awesome. Yeah, I can, if you have the login, I think that should be good enough. And are you verified as a business account or is that kind of what you're going back and forth on?
Meagan Snyder:  We are in the process of becoming verified as a business account, but first we have to verify the identification of the different name.
Meagan Snyder:  It's ridiculous, but we are in the process of becoming verified, yes.
Gaurav Shah:  Okay, I'll verify, like I'll check if you need to be a verified account for this to work or if not. If it is a requirement, then I'll just let you paste in, I'll see if there's like a better way to do it so that you can just, maybe in settings, you can paste in the API key and I'll send you like a guide on how to do it asynchronously. But it would be better if we could do it like in a meeting.
Gaurav Shah:  So let me, let me look into that and then I'll reach out. What's a, are you available anytime early next week for this?
Meagan Snyder:  Yes, let me just check what it's looking like.
Meagan Snyder:  Do you consider Wednesday early next week?
Gaurav Shah:  I can Wednesday's hand off. So if you could do before.
Meagan Snyder:  Okay. Okay, yeah, we can make it work. Let me know when you're available, Gaurav, and yeah, I'll make it.
Gaurav Shah:  Okay, sounds good. I think I'm available Monday and Tuesday. Sorry, Monday all day and then Tuesday anytime after 1:30.
Meagan Snyder:  After 1:30. Okay.
Gaurav Shah:  And in the evenings and weekends are also completely fine. I know you're a board member. I don't know what your working hours are with SDC.
Meagan Snyder:  Right. Thank you. I could do Tuesday at 3:00.
Gaurav Shah:  Yeah, I think that should work.
Meagan Snyder:  Okay, perfect.
Gaurav Shah:  3:00.
Gaurav Shah:  Integration 15, Google Meet, copy, link, save. Okay, I'll just share the Google Meet link.
Gaurav Shah:  Wait, actually, could I have your email? Maybe I'll just send an email invite.
Meagan Snyder:  Yeah, for sure. I'll put it in the chat.
Gaurav Shah:  Okay, awesome.
Gaurav Shah:  Sent. Awesome.
Gaurav Shah:  I sent it for 15 minutes, but I don't think it should take that long.
Meagan Snyder:  Okay.
Gaurav Shah:  Of course.
Meagan Snyder:  Thank you.
Sarah Ranco:  Megan, you're like a superstar. In case no one told you specifically this week.
Suhanya Ketheeswaran:  Thank you. The amount of stuff that you seem to be able to do, Megan, it's just like the skill set is like unlimited.
Meagan Snyder:  Oh, thank you so much. I appreciate that.
Sarah Ranco:  There was like a brief moment last week, I think, where David was like, yeah, when we're thinking about ED, maybe like, maybe like what we've been able to do on our own and like we don't actually need to hire on someone. I'm like, we need at least to have the budget for all the shit Megan was doing.
Suhanya Ketheeswaran:  Absolutely. Gaurav, can I ask you a question about this note here? I think somewhere I saw it as like listed as unmatched.
Suhanya Ketheeswaran:  Is that part of the sponsorship pool that hasn't been used?
Gaurav Shah:  That's a good question. No, it's if you add a member manually, then we wouldn't be able to match them to a tier, right? If you kind of go to the people tab, you add them manually.
Gaurav Shah:  So if they joined from the join page, then we know the tier that they joined from.
Gaurav Shah:  Is these transactions? Yeah.
Suhanya Ketheeswaran:  Uh-huh. Okay. So then $33 earned from payments not matched to anyone.
Gaurav Shah:  Okay, I think that text might be a little bit confusing because it's not, so there's a combination of things that can happen. One, on PayPal, if you do not, if someone pays with like a different email than the one that they put in to our platform, then that might be like a, that might be an unmatched email and you'll get a notification for that. Like, hey, we think that it's this person, but as an admin, we just need you to verify that it is this person and
Gaurav Shah:  match that. And that way we'll know that this person is this payment. So that's one thing that can happen, which is like probably, which is what that is alluding to.
Gaurav Shah:  But there's also the case where someone you add manually from the people tab is, you know, like we cannot match them to a tier because you've added them manually and they might, you know, like we don't have a way to track their payments essentially. And the third is like you might record a payment separately in a member, in the members' activity section.
Gaurav Shah:  Yeah, if you, perfect.
Suhanya Ketheeswaran:  So if I add it, uh-huh. And then I'm going to add a tag.
Gaurav Shah:  Awesome. If you go to the payments tab also, yeah, after you're done adding tags.
Suhanya Ketheeswaran:  Why is it not letting me scroll down? Maybe it doesn't want me to do it.
Gaurav Shah:  Oh, it's not letting you scroll down. That's interesting. Okay, I'll make a note of that.
Suhanya Ketheeswaran:  And so where is it if I just want to add this person as a member? How come I'm not seeing that? Or is it, am I supposed to be using it?
Gaurav Shah:  No, no, that's correct. They are, I mean, the tags are made by you. So like these are sample tags that I've added for now.
Gaurav Shah:  But you'd probably have like a member tag that you'd create. Yeah, there we go.
Gaurav Shah:  You can also just create it for them. There we go.
Suhanya Ketheeswaran:  Okay, got it.
Suhanya Ketheeswaran:  Why is it toggling over here?
Gaurav Shah:  Oh, interesting.
Suhanya Ketheeswaran:  Where is member? Okay, so it's just added. Okay, got it.
Suhanya Ketheeswaran:  So tagged member, added by admin, payments. And then if I want to record a payment and I say they gave $25 and it wouldn't have been, we're assuming it couldn't have been online because if that was the case, they would have been captured in the system.
Gaurav Shah:  Online could have also just been like Canada Health as well in case it was through that.
Suhanya Ketheeswaran:  Okay, this pays for their own membership. Okay, got it.
Gaurav Shah:  Maybe just solidify the tiers thing. We could also let you just record the tier. Oh, you might have to remove the dollar sign.
Gaurav Shah:  I should probably account for that.
Suhanya Ketheeswaran:  Okay, got it.
Gaurav Shah:  There we go. And so now that $25 is not something that it would recognize as a tier in the payments tab because it doesn't know what tier it belongs to. But you know what?
Gaurav Shah:  Maybe I should let you just, when you're recording a payment, add a tier.
Suhanya Ketheeswaran:  Right? Because then they would show up here, right? We wouldn't have people that are potentially like floating.
Suhanya Ketheeswaran:  Like at some point we should be able to attach a tier to them, I think.
Gaurav Shah:  I agree. Okay, let me take that back.
Gaurav Shah:  And so yeah, we have the, I think the payments stuff as well, because if you're able to record a payment manually, then what is that, how does that show up on the payments tab? I want to like go back and verify as well.
Gaurav Shah:  Yeah, I'll look into that. And then gifted memberships should just be like the number of the dollar amount there, not the regular number.
Gaurav Shah:  Yeah.
Suhanya Ketheeswaran:  So here, I'm not seeing the name that I just added manually.
Gaurav Shah:  Oh yeah, I mean, this is just the front end for now. Like it isn't like all the pages aren't connected.
Suhanya Ketheeswaran:  Oh, it's not actually like operating.
Gaurav Shah:  Yeah, Jesse's in Toronto today for like a work trial. He's been there for the last few days. And so he hasn't been able to connect everything just yet, but Sunday.
Suhanya Ketheeswaran:  Okay, got it. But otherwise, if I search by Sustainer, which is the $25 amount, that person's name should be showing up here. Okay, got it.
Suhanya Ketheeswaran:  Got it. And then what's here under settings?
Suhanya Ketheeswaran:  Alerts. Aha, this was the page you were showing us earlier.
Gaurav Shah:  Yeah.
Suhanya Ketheeswaran:  Okay, got it. And then I'm curious to know if I go to one of these emails and I see the footer.
Gaurav Shah:  I mean, you wouldn't.
Suhanya Ketheeswaran:  What happens when somebody clicks on cancel membership? Does it take them back to PayPal?
Gaurav Shah:  No, it takes them to our page where they're able to, let me see if the cancel membership has been pushed. I know Shallot, one of our designers, was working on it yesterday. Let me, I might have to show that to you on my computer when I screen share in a bit.
Gaurav Shah:  Let me just run it. But yeah, essentially the reason why you cannot click on the link is it's generated when we send it to a member, a custom link is generated so we know who clicked on the link, basically.
Gaurav Shah:  The link will contain some metadata about them. Yeah, it might just take me a second to like run Shallot's thing.
Gaurav Shah:  So in the meantime, if you don't want to continue, Suhanya.
Sarah Ranco:  No problem.
Suhanya Ketheeswaran:  Subscribe.
Gaurav Shah:  Okay.
Sarah Ranco:  For someone to join as a member and it's being connected through PayPal, I feel like my brain might be a little fuzzy here.
Sarah Ranco:  So I'm sorry if this is like an obvious answer, but like if they would need to have access to like, they would need a PayPal account. They would need to be able to have all that.
Gaurav Shah:  No, they can pay with their debit or credit card.
Sarah Ranco:  Okay.
Gaurav Shah:  Yes. It's just like you need a PayPal, like SDC needs a PayPal account to receive the payment.
Sarah Ranco:  Yeah. Got it.
Suhanya Ketheeswaran:  I like that. Because there was a time, I think, that if you didn't have a PayPal account, you couldn't. But I know, for example, Sarah, when I like purchase tickets at Princess Cinemas, you could log into your PayPal account or you could just like continue with your credit card information.
Sarah Ranco:  Okay. And so the manually adding in a member would be if someone wanted to like, if somebody was choosing to pay cash or something like that, because I saw the cash or check thing, and in which case then it is not a monthly thing, it's going to be a one-time payment?
Gaurav Shah:  In which.
Sarah Ranco:  Or are we just.
Suhanya Ketheeswaran:  Oh, I should clarify, Sarah, that we actually decided that we're not going to do monthly payments at all. We're just going to do the annual payment.
Sarah Ranco:  Okay, I missed that part. I was not at that meeting. Yep.
Suhanya Ketheeswaran:  Yeah.
Sarah Ranco:  Smart.
Suhanya Ketheeswaran:  Especially because from the board perspective, like once you've paid for your membership, there's no refunds. So then the idea of collecting over like 12 months when somebody could cancel membership 10 months into it and then still owe us money was just going to create a real mess. So we were like, we're just going to do the annual, but we're going to have auto-renewal at the end of the 12 months and an email going to them like a month before to say, for your convenience, we're going
Suhanya Ketheeswaran:  to auto-renew, but you could choose to cancel by doing this by this date.
Sarah Ranco:  So actually then if someone is paying by cash, do they still get an email for auto-renewal for the next year? And like, or do we just go manually talk to them or like ask?
Suhanya Ketheeswaran:  Yeah, we would have to follow. That's a person where we would have to like, where we have the current process now where we have to remind people to make the payment. So only the people who pay online with a credit card would we be able to do the auto-renewal with.
Sarah Ranco:  If we added someone as, if someone paid for cash at the beginning and we put in their email and all that stuff, they have an email and they just paid in cash at that particular time, could we set it up so that they would get like an email towards the end of the year or something being like, hey, like we noticed last time you paid, would you be interested, like if you're interested in continuing your membership so that we don't have to track them down personally? Like
Sarah Ranco:  if they already have an email, they might not, and that's fine. But like if they did have an email and they had just chosen to pay cash, because that sounds like something my mother, Susan Ranko, would do. But she has an email.
Sarah Ranco:  And so like, but like, so maybe a year from now, if she got an email saying, would you be interested in like donating to be a member again?
Suhanya Ketheeswaran:  Yeah. Yeah, that sounds like I was just looking at the automated emails because I was like, maybe the team's already created one for like the 11-month mark. But that would be an automated email that could go in.
Suhanya Ketheeswaran:  Maybe we could have it like for the people who paid online, the automated email in month 11 would say, hey, your membership is going to expire in 30 days on such and such date. For your convenience, we will automatically renew.
Suhanya Ketheeswaran:  If you don't want to do that, you can cancel your membership by this date by clicking on this button. And then we'll have a different automatic email that's like filters for anybody who didn't pay online.
Suhanya Ketheeswaran:  And it could do exactly what you're saying, Sarah. Say like, well, you paid by cash, but we wanted to let you know that you have the option to pay by credit card.
Suhanya Ketheeswaran:  Is that something you'd like to do when you renew?
Suhanya Ketheeswaran:  Like, so it doesn't eliminate the process that we have now where we still have to ask people to renew and we have no way of knowing whether or not they're going to or like being able to predict whether or not they're going to, but we're at least reducing the number of people that we have to do that process with and increasing the number of people that we can auto-renew.
Gaurav Shah:  That's true. Okay. I think it's interesting for us to take that back then, because then the joint page has to be able to account for someone who's already in the system, but might now want to pay with PayPal.
Gaurav Shah:  Because right now, if they are already existing in the system, then we just don't like stop them from, because you're already in the system, why would you want to pay again? The same email kind of thing.
Gaurav Shah:  But we assume it's an error, but okay, maybe that's not the case this time then. Like if they're already in the system, but they've paid by cash, we just let them go through.
Gaurav Shah:  Or honestly, like we just don't stop them on the joint page. Like, so what you can do is, you know, you can just send them the joint page link and they'll fill it out.
Gaurav Shah:  And if we notice that it's the same name and the same email, like if it's the same email, we'll just tag them by email. Then we'll just match the record to this record here.
Gaurav Shah:  Okay.
Sarah Ranco:  Because I can see being at an event and someone wanting to join as a member, but they don't want to go through the hassle of like signing up and doing all that stuff at that moment. They're like, can I just give you 50 bucks right now? And then maybe that just means that like it gives them the option to join later, like at their leisure or whatever.
Gaurav Shah:  Yeah. Yeah.
Suhanya Ketheeswaran:  Does that make things really complicated?
Gaurav Shah:  No, no, I'm just trying to think through like all of the things that would have to touch for that. I think I can think about that later, but yes, doable. Doable.
Gaurav Shah:  Yeah, okay. And then I was also just thinking about like how payments needs to, so the payments tab, I'm hoping can be like your full source of truth for payments.
Gaurav Shah:  So anytime, let's say, Sarah, someone comes up to you at a party and gives like an event and gives you the $50 to be a member, then you'd record that in the, on the member tab and record a payment for them. And then we would also show that on the payments tab.
Gaurav Shah:  And then you'd essentially, what we would have to do though, so for context, automatic emails, the only one that we will set up is like when, let's say I'm referring Jesse, then when I click on refer someone, I input Jesse's name and email, and then there's an option for the platform to send an email to Jesse. That's the one automatic email that we're writing.
Gaurav Shah:  But the rest, you'd have to set it up with tags. So you'd say, for example, this person paid with cash, and then for cash folks, you'd set up the automatic email for at the month 11 mark, send them the email with the joint page link.
Gaurav Shah:  Like you would kind of have to set it up that way, if that makes sense. Again, it's a super simple process.
Gaurav Shah:  Like you just have to tag them and like set up the email, but just as an FYI, like none of those would come with the system.
Suhanya Ketheeswaran:  Can you remind me, Gaurav, can we talk about the referral feature a bit? Because I feel like it is a feature that I have not been able to wrap my head around. And partly because I think that I'm stuck in like referral models that are familiar to me.
Suhanya Ketheeswaran:  And typically when I think of like a referral model, the way that they incentivize, like a company would incentivize a person to refer their friends is by offering some kind of perk, right? So if I am, I don't know, I collect some kind of points and then I like try to bring somebody on into that point system, then what I'm offered is that I'm going to be able to collect an extra 100 points by making that referral.
Suhanya Ketheeswaran:  Or I'm going to get a discount on the next purchase that I make from some kind of online retailer when I bring a referral on. So in this case, we don't have any perks to offer.
Suhanya Ketheeswaran:  So what would be someone's motivation to refer them? And why is it important that it's built in with like these automatic emails in the system?
Suhanya Ketheeswaran:  Like what is the value proposition?
Gaurav Shah:  That's fair. I think the way that we framed it is it's kind of like inviting a friend for membership. And we thought of it very similarly to how you would kind of put in a donation in a friend's name, right?
Gaurav Shah:  And send them a donation. This is very similar, except like as a member now, you also have benefits to this membership.
Gaurav Shah:  You have an added community and added access to knowledge in the space. So like, for example, if I was trying to, if I knew my friend would like that, then maybe I'd gift them a membership.
Gaurav Shah:  Gift them a membership, not the gifting that we have in the platform existing, but like I'd kind of actually, so I'd be like, oh, I think this might be a good thing for you. I've been enjoying this, so I think you should join.
Gaurav Shah:  It's very much just like inviting a friend to join the platform. The reason we did that is, you know, we spoke about this earlier where research shows that if like a friend invites you, you are more likely to donate slash join a membership program than if it's the company inviting you or the nonprofit.
Gaurav Shah:  And that's, this was a way so that, you know, we'd have a friend send that invitation. It is only an invitation to join the platform.
Gaurav Shah:  That's all it is, essentially.
Suhanya Ketheeswaran:  Okay. And the reason we want to do that through the platform is because then it allows us to track like how many new members we recruited through referrals.
Gaurav Shah:  Exactly. The point is so that you know like what in the membership platform is, what was it in the membership sort of program is working or not. Like how are you getting people in?
Gaurav Shah:  So that's why we built sign-up source links as well, so that you can see what in your marketing is successful. Is it better to ask people to do it a certain way than not?
Gaurav Shah:  That kind of stuff. Yeah.
Suhanya Ketheeswaran:  Okay.
Gaurav Shah:  We don't expect people to be using the feature a lot or very often, but you know, like it's there. And if, you know, someone comes up to you and says, oh, we think that my friend also might like this or, oh, this is really cool and I like the membership, then you can tell them like, hey, at the bottom of every email, you'll see an invite a friend link. I don't think it exists on the version that you were seeing on your screen, Suhanya, at the moment.
Gaurav Shah:  But you know, like you can click on that and invite them yourself. And like that way the invitation goes out with their name, you know, and they're more likely to click on it.
Suhanya Ketheeswaran:  Uh-huh. So that referral link, will it eventually become part of the footer where it says like you can unsubscribe from emails, cancel membership, or invite a friend to join?
Gaurav Shah:  Yeah.
Suhanya Ketheeswaran:  Okay. Got it.
Gaurav Shah:  Awesome.
Suhanya Ketheeswaran:  Got it.
Gaurav Shah:  We make our incentive that someone gets to choose their karaoke song first at the like Christmas party. Absolutely. I mean, hey, whatever kind of like, you know, non-monetary slash like incentives you want to offer, please, please go for it.
Suhanya Ketheeswaran:  And that's right. You get a bedazzled name tag at our next event.
Sarah Ranco:  Shar would love this. Shar will make you a sweatshirt.
Gaurav Shah:  It also helps for you to know who you want to, who's like a more involved member you might want to mobilize more and like help with outreach efforts. Yeah. Okay.
Gaurav Shah:  So that's the platform. I mean, clearly like, you know, like as we go through this, we'll keep realizing that there's, oh, like there's small things that we did, but aren't showing up on your side or that like slightly are not working.
Gaurav Shah:  So I'm glad that we did this session. It was very helpful for me to see that.
Gaurav Shah:  Let me see if I can show you what the unsubscribe from and cancel stuff looks like as well. Yeah.
Gaurav Shah:  I'll just share my screen. So let's say a member clicks on unsubscribe.
Gaurav Shah:  They will see this. One second.
Gaurav Shah:  I'm just going to, there we go.
Gaurav Shah:  Awesome. So let's say my member clicks on unsubscribe, sorry, on cancel membership.
Gaurav Shah:  And so they're canceling their membership here. What's the main reason you're canceling?
Gaurav Shah:  Let's say they say it's too expensive now. Continue.
Gaurav Shah:  And so we give them a retention opportunity. This is actually something that I want to talk to you about.
Gaurav Shah:  So if it's too expensive, then you want to pay less instead, but still keep your membership on with us. And they can choose to continue with this or just continue to cancel.
Gaurav Shah:  So let's say I click on continue to cancel. Cancel membership.
Gaurav Shah:  We'll end at the, okay, this is also a copy that I wanted to check with you. So end of the month, end of the year, when does their membership benefits end?
Suhanya Ketheeswaran:  Oh, this is a Megan question. And Megan, maybe this is a Heather Bigelow question. I don't know.
Meagan Snyder:  So that would be, when they sign, sorry, I have to, it's complicated because our fiscal year is January to December.
Meagan Snyder:  But when a member signs on, it has to do, it's connected to the AGMs, right? So.
Suhanya Ketheeswaran:  I think it could be a revolving, like a rotating year for membership. Like if I join in March, it could go, it would go for 12 months until the following March. And I think that there's no like probationary period.
Suhanya Ketheeswaran:  So even if I joined at the start of June and the AGM is in the second week of June, I still have voting rights. I think that's how I understood it.
Meagan Snyder:  Yeah. It's one year, including an AGM. So I think just 12 months from when they join is the way that we're doing it.
Suhanya Ketheeswaran:  So then if they cancel, when I looked, when I did like a cursory search online of like what are our legal obligations under the Ontario legislation, the nonprofit legislation, when someone cancels their membership, I think it said that like their, whatever benefits they receive, including voting and governance access, that it ends immediately, I think. Is that your understanding as well?
Sarah Ranco:  That's my understanding, yeah.
Suhanya Ketheeswaran:  So it wouldn't be that it ends at the end of the month, but that your voting rights and member benefits would actually end effective immediately.
Gaurav Shah:  Which makes things a lot easier for them, I think. Like, oh, like for us actually, because then it's, we don't have to keep track of that too much.
Suhanya Ketheeswaran:  And membership fees are also non-refundable.
Gaurav Shah:  Yes. Yeah. We will, I will remove that line.
Gaurav Shah:  That's a good call. Good catch.
Gaurav Shah:  And then confirm your membership has been canceled. Thank you for being part of SDC.
Suhanya Ketheeswaran:  The customer service angle on this is amazing. Like the fact of like you're just like, yeah, I know you want to leave, but what if we made it a little bit nicer for you? A little bit more accessible.
Suhanya Ketheeswaran:  Would you reconsider? I love it.
Gaurav Shah:  I'm glad. I know. We were trying to trying to figure out how we can keep people still.
Gaurav Shah:  So like I need a break, for example, is going to offer them to pause their membership for the next cycle, for like the next three months, and then so they won't be a member, but then like come back after that if your renewal is coming up, you know? Or I don't want to be involved with SDC anymore.
Gaurav Shah:  It's just like, okay, you know, there's nothing that we can do anymore to retain you if you select that option. If you say, I get too many emails, then you can also just kind of unsubscribe.
Gaurav Shah:  Like, would you rather unsubscribe? But if not, then you can always continue to cancel.
Suhanya Ketheeswaran:  And what happens for the, can you just walk us through the process, the journey if they click on the, I want a break?
Gaurav Shah:  I want a break. So yes, you won't be charged while paused. So your voting rights and member benefits are on hold until your membership restarts, as in you will not have them.
Gaurav Shah:  How long would you want to be under break? And then you click on pause membership.
Gaurav Shah:  And if you do that, then like when your pause ends, we'll just send you an email. Or like, well, sorry, we'll charge your card basically at the end of that pause.
Gaurav Shah:  Your membership will restart. And it should probably add a line there that says you will be charged automatically.
Suhanya Ketheeswaran:  However, if like if membership is non-refundable, then there, and we're not doing monthly memberships any, monthly payments anymore. We're doing just one-time payments. Then there actually won't be this thing about pausing their charges and then resuming their charges is no longer applicable.
Gaurav Shah:  I think the way I see it is if you have an email, like the email that goes out at the 11th month, 11 month mark, that says, you know, I want to, like a renewal is coming up, you'll be auto-renewed. And you're like, well, I kind of don't want to. And so you click on cancel membership.
Gaurav Shah:  And you're like, wait, okay, maybe like the next few months are hard for me, but then after that, it'll be fine. So maybe I pause it in February and maybe I want to restart in May because I know that May is like a better month for me to restart giving them that option.
Gaurav Shah:  But yeah, maybe pausing. This needs to be improved to account for annual membership.
Gaurav Shah:  I think somewhere in the sauce, like miscommunication happened with the team and we ended up doing a monthly membership model here, like this screen.
Suhanya Ketheeswaran:  No, because that's where we started. That's where the conversation started. And I think last month when I had the opportunity to actually connect with the board, the board clarified that it's like non-refundable.
Suhanya Ketheeswaran:  It's an annual membership, that if somebody stopped paying and canceled their membership at some point during the 12-month mark, it would be really challenging to be like, okay, you get to cancel and you no longer have voting rights, but we expect you to still continue paying because we need to collect the full fee. That's when we were like, okay, let's not do monthly.
Suhanya Ketheeswaran:  Let's just do, let's just stick with an annual one-time payment.
Gaurav Shah:  Absolutely. That's exactly. Okay.
Gaurav Shah:  So that's probably why like things got lost in the sauce, but we'll be fixed. So maybe pausing a member.
Suhanya Ketheeswaran:  Okay. So maybe the easiest, the path of least resistance might actually be to actually remove that from the list of the, I need a break option from there.
Gaurav Shah:  We can do that. Yeah. Honestly, even just the three options makes it simpler.
Gaurav Shah:  Okay. I'm happy with that.
Suhanya Ketheeswaran:  I don't want to be involved with SDC.
Gaurav Shah:  And then let me walk you through what unsubscribe looks like. Let me stop sharing there and start sharing here.
Gaurav Shah:  Yeah. There we go.
Sarah Ranco:  Can someone change their tier halfway through the year? Because it shouldn't matter for voting or for anything like that. Because like to be a voting member is a vote of members.
Sarah Ranco:  So you could also, like if someone's worried about the cost upfront is too much, like they could always like just up the tier membership later.
Gaurav Shah:  Yeah. They can go down and like if they say it's too expensive. Yeah.
Gaurav Shah:  Okay. Going to unsubscribe.
Gaurav Shah:  Why are you unsubscribing? I get too many emails.
Gaurav Shah:  Emails aren't relevant to me or I don't want to be involved with SDC anymore. Let's just say emails aren't relevant to me.
Gaurav Shah:  You're unsubscribed. And then we also like give them the option to cancel membership.
Gaurav Shah:  Maybe this is a little bit too in your face. But yeah, you can close this tab now.
Suhanya Ketheeswaran:  What's the part that you are thinking is too?
Gaurav Shah:  Maybe that's a smaller thing and then resubscribe.
Gaurav Shah:  We like swap where resubscribe and cancel membership are. But yeah, and it sounds good.
Gaurav Shah:  Should probably not be the button title. Sorry.
Gaurav Shah:  We were working on this at like midnight last night. And so maybe missed some review there.
Suhanya Ketheeswaran:  No problem. No problem.
Gaurav Shah:  That's the high-level flow. Like you click on the button, you tell us why, and then you're unsubscribed. That's it.
Suhanya Ketheeswaran:  And I love that you thought to include the part that like your membership is still active and it renews on this date. I think that's like important information because it's very easy for people to think that unsubscribing from one thing also means that they're canceling another thing.
Gaurav Shah:  I agree. Fantastic. So that's the, those are those flows.
Gaurav Shah:  I think something that you.
Sarah Ranco:  I almost, I'm just thinking about the you're unsubscribed. I almost think making it even more clear because of that, because I just think of the public. And it's like, it's not just you're unsubscribed.
Sarah Ranco:  You're unsubscribed from receiving emails. Your sustainer membership is still active.
Gaurav Shah:  I agree. We can definitely edit the copy there.
Gaurav Shah:  Yeah. I'm also thinking about something that we talked about canceling a membership.
Gaurav Shah:  And then if someone rejoins or someone wants to rejoin, how would they do that? And like currently, the best approach is that they just go to the join page and like fill out their details and just join again.
Suhanya Ketheeswaran:  That's right. And then the 12 months restarts instead of trying to do the math of like how many months were you already in and then you're resuming. I think that just rejoining and then restarting the clock feels like the easiest way to manage.
Sarah Ranco:  Is there any way in that though, to flag if someone is a returning member, like not from a renewal, but has left and come back?
Gaurav Shah:  I think that might be tricky because once they leave, actually, I can check with our team.
Gaurav Shah:  Yeah. Check with our team.
Gaurav Shah:  I think it might be a little tricky to do though, to like.
Sarah Ranco:  Follow-up question as that has come up. As if someone like cancels their membership in the CRM, do they just, does that like line like and all the history about them just disappear or does it go into an unsubscribe? Okay.
Sarah Ranco:  It goes like in the archive.
Gaurav Shah:  Yeah, exactly. So Suhani, actually, if you go to the people tab, and you'll be able to see how that works.
Suhanya Ketheeswaran:  I was wondering about that, because at least if the history remains, then when they come back, we could see that, oh, they actually like they left and then.
Gaurav Shah:  Came back. Yeah. So if you go to membership, in the membership filter, so if you go back and then the third filter, membership, you can look at unsubscribed or canceled members.
Suhanya Ketheeswaran:  Canceled their membership on September 4th.
Sarah Ranco:  Okay, perfect.
Gaurav Shah:  I don't think you'd be sending that email, but yeah.
Gaurav Shah:  Sample data.
Suhanya Ketheeswaran:  They rejoined. Okay, cool.
Gaurav Shah:  Awesome. Okay. And so that's kind of how we can handle canceled memberships.
Gaurav Shah:  I'll look into if we can do a rejoin, like we're able to match the email if we already have their email in the member directory. It's more of a, like I think from a product perspective, I don't see why that's a bad idea.
Gaurav Shah:  Like it is a good idea, sorry, but from a technical perspective, I don't know how they're handling it. Okay.
Gaurav Shah:  I think that's the high level of the platform. Are there any other use cases or like things that we want to talk about with members we have not covered yet?
Suhanya Ketheeswaran:  I'm very inspired by all of the sample emails that are in there. I was like, imagine all our emails were that short. Like just the mental load that feels lifted by thinking about writing three-line emails.
Suhanya Ketheeswaran:  And how much more likely our members might be to actually read the emails if it felt like a text message coming through instead of like a lengthy, yeah, paragraph-long email, right? Which is like definitely my communication style when I'm not stressed.
Suhanya Ketheeswaran:  When I'm stressed, then you're getting very short emails, very concise emails from me.
Sarah Ranco:  I do actually have a question, and this is a Megan question.
Suhanya Ketheeswaran:  Go ahead.
Sarah Ranco:  Which is the meeting that's happening today, that's the board meeting today when you're changing some of the bylaw stuff?
Suhanya Ketheeswaran:  Last night.
Sarah Ranco:  Oh, last night. Okay. I missed it.
Sarah Ranco:  Like, so was part, I know it was about changing membership numbers, like quorum, all that stuff. Did it also change the types of membership?
Sarah Ranco:  Because in our bylaws, we have the members, but there's also a group membership, which is for like that organization membership. Because my question is, if we are keeping that and that is not, and that stays in the bylaw, is there an option in this CRM for that type of membership, which is like, that's from our bylaw, which is not an individual who has signed on, but an organization has signed on because we have a whole thing in our bylaws about like that gets a representative to vote.
Sarah Ranco:  You can have two reps from the organization to come to speak in, but you only get one vote. Like, is that a thing?
Suhanya Ketheeswaran:  That is still a thing. Yeah. Yeah.
Sarah Ranco:  So then the follow-up is, can the CRM handle that?
Gaurav Shah:  I'm so sorry. I zoned out for a second. Would you mind repeating?
Sarah Ranco:  Yeah. So there is a, and I'm so sorry because this is like a one-week handoff and I'm like, hey, there's a whole other class of membership, which is that.
Suhanya Ketheeswaran:  And believe it or not, Sarah, today I actually found the page that we used to have on, but I keep referring to how there used to be a page where you could choose whether you wanted an individual membership or an organizational membership. And at some point, like it would take you to a Square payment page. And then at some point, we made the shift to e-transfer.
Suhanya Ketheeswaran:  And today, that page is still live. So somehow, I was able to find it.
Suhanya Ketheeswaran:  So I'll show it to you because I think then you'll have a visual of what Sarah's talking about.
Sarah Ranco:  Yeah. This is like the mystery membership that exists in the SDC where someone can join an organization and you have a representative who does the voting and who like can go to the meetings and stuff, but it's an org that is doing it, not a, like not an individual.
Gaurav Shah:  Interesting.
Sarah Ranco:  I mean, I guess we could just have a tag that it is an organization because someone would be registering on behalf. And like that's probably the quickest turnaround. I was just like, is that an org?
Sarah Ranco:  Yeah.
Gaurav Shah:  I think my answer to a lot of those specialized use cases is just tags. Like, yeah. I think we've built the system so that you have like.
Sarah Ranco:  That makes sense.
Gaurav Shah:  You know, like up to like 50 tags per person. So you can tag them with everything that you'd like to.
Gaurav Shah:  Yeah. That's good to know.
Suhanya Ketheeswaran:  This is crazy that that page is still active and I was just able to walk through the entire process.
Sarah Ranco:  Do we have a Square account anymore?
Suhanya Ketheeswaran:  I don't even know. I don't even know because I don't know when the, like I feel like maybe none of us were part of that decision to get rid of like the individual and organizational membership sign-in page and to switch to what we have now where you just send an e-transfer. Because every time I bring it up, everyone I mention it to is like, we used to have that.
Suhanya Ketheeswaran:  I'm like, I promise we used to have that. I swear we did.
Suhanya Ketheeswaran:  And then today, somehow I managed to find it and it's still very active.
Gaurav Shah:  Oh my gosh. Wow. That's crazy.
Gaurav Shah:  But yes. Okay.
Gaurav Shah:  I think this is a very, very helpful session to like go through the platform. Suhana and Sarah, if you have any time, you know, like if you are ever exploring the platform and you find issues before Wednesday, please like flag them to me whenever you can.
Gaurav Shah:  It's just helpful to see. But I think there's a lot to take away from today and like help improve on, especially around payments and tiers and things like that.
Gaurav Shah:  One of the things that I didn't get to show you, actually. Oh my goodness.
Gaurav Shah:  I can't believe I forgot about this. Sorry.
Gaurav Shah:  I know we're at time though. If anyone needs to hop off, totally understand.
Gaurav Shah:  It'll just take two more minutes.
Suhanya Ketheeswaran:  Okay.
Gaurav Shah:  Sorry. I'm just going to put this locally. It's so funny when you're working in code, like to show or like to see the visual of things, you need to start like 500 different processes before it can actually like run the code on your computer.
Gaurav Shah:  And so it takes like a solid five minutes to, but okay, there we go. I think we got it.
Gaurav Shah:  Oh.
Suhanya Ketheeswaran:  No problem.
Gaurav Shah:  We did not get it. Okay. Let's see.
Gaurav Shah:  That's actually what I'm trying to say.
Suhanya Ketheeswaran:  Sorry. No, that's okay. I was going to say, like as you're running those in the background, I wanted to ask, is there any chance that you might have some time on Monday to connect with me?
Suhanya Ketheeswaran:  Because I will continue to play around with this. And I feel like I'm going to identify some things that are questions related to payment and integrating with PayPal.
Suhanya Ketheeswaran:  I have a couple now, but I feel like I will have more. And I'm just wondering before you and Megan connect on Tuesday to actually integrate whether I could have like some time with you to ask any questions I have.
Gaurav Shah:  I'm available all day Monday. So whatever time works for you.
Suhanya Ketheeswaran:  Okay.
Gaurav Shah:  Awesome. Okay. Let me show you what I'm going to show you now.
Gaurav Shah:  So this is related to the intake form, which we're now calling community survey, just so that you can kind of do them over the course of multiple periods. Here's how that works.
Gaurav Shah:  So you will have a community survey tab on the platform, and you can see all the responses from people. So the biggest thing right now is like the biggest thing to talk through is versions.
Gaurav Shah:  So you're able to always edit the questions in the form, right? Like this is what the form looks like.
Gaurav Shah:  You can, for now, we'll publish the default set of questions that we publish the right refuge intake form with. So you'll have those here, but you can always add questions, remove them, edit them.
Gaurav Shah:  Very similar to a Google form. And then here, you'll see all the responses from it.
Gaurav Shah:  So, you know, like what is, if this is a ranking question, what would you like to, again, these are all sample questions for now, but you can imagine that these would be questions from like responses from the intake form. You can see all the default responses, and you can also see data on the sends.
Gaurav Shah:  So like once you sent the community survey, how many people opened it, how many people started it, how many filled it out. And so that kind of gives you a sense of how these community surveys are performing.
Gaurav Shah:  And if they're performing well, then it might be worth doing more slash asking more questions, like, you know, if there's enough participation in it already. So that's just one of the additional things to walk through, I guess, is for the intake form productizing it.
Gaurav Shah:  That's it. That was all I needed to share.
Gaurav Shah:  I'll see if I can also.
Suhanya Ketheeswaran:  And so when you first like shared your screen, was the community survey tab there or you just added it right now?
Gaurav Shah:  No, no. I added it last night. Like we were working on it last night.
Gaurav Shah:  For some reason, in the link that I shared with you and when I shared my screen earlier, these are all, how do I explain this? When we're developing code, we're like working on different branches.
Gaurav Shah:  So we're all working on like on slightly different versions. So every time I run it, I see like a different branch.
Gaurav Shah:  And unfortunately, like this branch has not been merged in with the main, which is like our the final thing that we'll hand off with you yet. So, yeah.
Gaurav Shah:  But anyways, so I will try to see if I can like merge this and then send you the link with all of the features in one place and then also see if I can fix up some of the things that we talked about in today's client meeting. But yeah, overall, Suhani, let me know whenever you're available on Monday.
Gaurav Shah:  I'll chat through payment-related questions. And like please, if any of you find any bugs, like report them my way.
Gaurav Shah:  Very happy to hear from them. Okay.
Suhanya Ketheeswaran:  This is phenomenal, Garav.
Sarah Ranco:  It absolutely is.
Gaurav Shah:  Thank you so much. I'm so glad.
Sarah Ranco:  We're getting professional.
Gaurav Shah:  Thank you. And yeah, and then I'm excited for Wednesday. Sarah, will I see you there as well?
Sarah Ranco:  For Wednesday? Probably, yeah. Oh, because it's in person.
Gaurav Shah:  Yeah, I'd love to. What time works for you, by the way?
Suhanya Ketheeswaran:  Do we have a time? Yeah, I was just going to ask if we have a time.
Sarah Ranco:  I just assumed it'd be during ad hoc.
Suhanya Ketheeswaran:  Yeah, if you could do 12 or even 12:15, because we don't ever start on time. It takes a little bit of time for everyone to kind of like pile in. But if we could plan for 12:15, that would be great, Garav, because then there's more people from the team that would get a chance to see it as well.
Gaurav Shah:  Okay. Yeah. I'm happy to do a little demo and then we can do like the proper handoff because I think Jesse and Carolyn are available at 1:00.
Gaurav Shah:  I haven't fully confirmed their availability. So I'm happy to like show it to the team, demo that, let you continue with your meeting, and then like Sarah, Suhanya, we can have like a full like handoff and like walk through every little thing at the end at 1:00.
Suhanya Ketheeswaran:  Okay. So 1:00 to 2:00 is like what we should like plan for, for that full walkthrough and handoff?
Gaurav Shah:  If possible. Let me also confirm with Carolyn and Jesse. Like they've been a little bit iffy if they can make it to handoff or not.
Gaurav Shah:  Very busy semesters for both of them.
Suhanya Ketheeswaran:  Okay.
Gaurav Shah:  So I'll let you know. I'll send you an email. But yeah, for now, let's just say 12:15, I'll be there and we'll go from there.
Suhanya Ketheeswaran:  Okay.
Gaurav Shah:  Thank you so much. All right. Talk soon.
Suhanya Ketheeswaran:  Thank you.
Sarah Ranco:  Thank you.
Suhanya Ketheeswaran:  Bye.
