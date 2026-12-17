# SDC Membership Platform Walkthrough

- **Date:** Wednesday, 2 December 2026, 12:42 to 1:54 PM (Eastern)
- **Who:** Suhanya Ketheeswaran, Ritika, Heather (SDC), Gaurav Shah, Jesse (Blueprint)
- **Source:** [Wispr Flow notes](https://notes.wisprflow.ai/shared/AWHmv6SiGDcRAx-onlEe-4IRLmYhsXdKTY_jJ8mMGZk)

## Summary

The UW Blueprint team handed off SDC's membership CRM (potluck-sdc.vercel.app), demoing automated emails, tags, payments and cancellation flows. Final features ship after tonight's 12:01 AM deploy-limit reset.

### Why the Tool Exists
- SDC member info currently lives in Excel sheets, emails and handwritten notes, split between finance, the board and nobody.
- The tool centralizes current, new and prospective members and automates emails that otherwise go unsent for lack of staff time.
- Project history: a website was declined as too small, then a volunteer/mutual-aid portal was dropped after Ritika said partners would not use it.

### Access and Navigation
- Sign in via email magic link at potluck-sdc.vercel.app; re-login is required about weekly because of sensitive member and payment data.
- No custom domain seems needed since it is an internal tool; bookmarking the link is recommended.
- Tabs: People, Outbox, Automatic emails, Tags, Join page, Payments, Community survey, Sign up links, Admins, Settings, Documentation.
- Weekly routine: check notifications first (joins, payments, cancellations, unsubscribes); search icon jumps to pages, members or help articles.

### People Tab and Member Records
- Add members manually for cash, cheque or e-transfer payers, or import a spreadsheet (email, first name, last name, tags, tier).
- Tier is the membership level (e.g. $5, $10, $25 a month); tags are general and composable (staff, high-value donor, event attended).
- Deleting a member is permanent, stops emails and cancels active memberships without notifying them; use only on request.
- Cancelled members stay in the CRM but are hidden by default filters; a lapsed-member tag can support later outreach.
- Email is the member ID, so a staff and personal email create two separate records, unlike MailChimp which overwrites addresses.

### Join Page and Member Experience
- Join page heading, benefits, tier names and amounts are editable; join links have a downloadable QR code for posters.
- PayPal is live; Suhanya became the first member with a $1 test tier and got a confirmation page with a name tag.
- Every email footer offers unsubscribe or cancel; unsubscribing keeps the membership active and can be reversed from the same page.
- Cancellation asks for a reason, then offers a retention option before confirming, e.g. unsubscribe instead of cancelling, or move to a lower tier.
- The cancel flow broke during the demo and retention screens were not yet deployed because GitHub was down.

### Automatic Emails and Outbox
- Automatic emails are the core feature, targeted by tags to include or exclude, and organized by member journey to avoid duplicates.
- Triggers available:
    - Member joins (any way, with or without referral)
    - Member refers someone; referral joins
    - Tag added; set calendar date (e.g. AGM invite)
    - Member cancels
- Delays use days, weeks, months or years after the trigger, e.g. a renewal reminder 11 months after joining.
- Options: wait for approval before sending, and send to unsubscribed members for must-receive mail like AGM reminders.
- Emails go out daily between about 10 and 11 AM; adding a tag can trigger emails, so check the Outbox afterward.
- Edit one queued email in the Outbox; edit the template in Automatic emails by unpublishing, editing and republishing in one session.
- Deleted drafts are gone; deleted published emails go to trash. Image preview in the editor may be broken.

### Other Tabs and Settings
- Payments shows PayPal automatically and manual entries; transactions export to a spreadsheet for finance.
- Community survey is a Google Forms-like intake, adapted from the Right to Refuge form, with editable questions and a results view.
- Sign up links create campaign links (e.g. website, Kitchener Market) that track clicks, joins and conversion rate.
- Admins can be added or removed; the last admin cannot leave until another is added.
- Settings: email alerts (outbox reviews, payment alerts for finance), editable footer text that autosaves; a charitable number was added.

### Planned SDC Uses
- Tags let SDC also bring in Civic Hub members and Festival of Neighbourhoods associations (Heather's request), with no limit on contacts or automated emails.
- Prospective members have already been uploaded with their own tag.

### Support and Handoff
- The daily limit of 100 deployments was hit after about 50 pushes overnight; gifted memberships and other final features await the reset.
- Blueprint Software Foundation (info@blueprintsoftware.org) provides ongoing post-launch maintenance and troubleshooting.
- Suhanya has about a week to test before leaving; the SDC admins can remove the student team once comfortable.

### Next Steps
- (Speaker 1) Cancel the test membership and rejoin to try gifted memberships once deployed
- (Speaker 2) Push final features, including gifted memberships, after the deploy limit resets at 12:01 AM tonight
- (Speaker 2) Answer questions by text or call while SDC tests the platform over the next week
- (Jesse) Fix the cancel membership flow that broke during the demo

## Transcript

Speaker 1: Open it and drop. Just that way. 
Speaker 1: Okay, exactly what info do you need on the form? 
Speaker 2: Oh. Awesome. Fantastic. All right, let's walk through the platform. Uh, we can-- oh, should I wait for Suhanya? 
Speaker 1: Yeah, fantastic. All right, let's walk through the platform. We can shall we do some 
Speaker 2: So, I just need your 
Speaker 1: So, how do you see your 
Speaker 2: Hey, should I add the other people? Yes, yes. In the meantime, so if you go to admin on the bottom right, the bottom left. 
Speaker 3: Uh-huh. 
Speaker 2: Awesome. 
Speaker 3: Mm. 
Speaker 2: you? 
Speaker 1: the 
Speaker 2: Or 
Speaker 1: It's not my fault. 
Speaker 2: All part of the all part of the master plan Mm 
Speaker 1: Oh. Mm. 
Speaker 1: She told me to open it up, drop it on the plate, and she wanted to get inside. 
Speaker 2: Oh, you're okay. 
Speaker 1: Oh. Oh, yeah, okay. 
Speaker 2: She didn't want to eat the outside of it. Mine still looks 
Speaker 1: Sajnálom, hogy így a hangszállad el. Jó, most így Minus the loading. I'll eventually get in, I'm sure, so but don't wait on me. 
Speaker 2: That's okay. No way. 
Speaker 1: Yeah. 
Speaker 2: No worries. Okay, we can go back to my screen share then, David, if that's if that's helpful, and then again I can walk through what the platform like. 
Speaker 1: Yeah. No, it's-- screenshot then, David. talk to at the same Right. 
Speaker 2: Are you finding that you're able to 
Speaker 1: Yeah. Are you finding that you're 
Speaker 2: no. 
Speaker 1: able to move through with no delays? Yeah, yeah, okay. 
Speaker 4: through with no delays. 
Speaker 2: Yeah. Okay, mostly. Just some like site loading, but it's fine. 
Speaker 1: We s-- My favorite. So 
Speaker 2: Awesome. All right. Oh, just wait. Which version I launched? Data here. What was it called? It's called launch started. Yeah. 
Speaker 1: Awesome. Oh, I just realized version I lost data. Lost data. Lost. What was it called? It's called Lost Starter Data. Yeah, Lost Starter Data. Okay. Um. Okay, let me tell. Let's let's still walk through it. So, so honey, if you wanna, did does everyone here have context on the problem? Why are we building this? Oh no, we know why you're building it. Our old one sucked. 
Speaker 2: Okay. Um. Okay, let me download. 
Speaker 2: Oh no, we know why you're going. I'm over. Actually, you don't have a limit. 
Speaker 1: Yeah. Yeah, know the 
Speaker 2: ju-- Okay. 
Speaker 1: program, right? Yeah. So- so UW Blueprint, the students actually built two things for us. One is the website, which is what you've all seen, and then the other is this tool. Because basically, right now, for any SDC members that we have, we keep all their information in like Excel spreadsheets and in emails and in handwritten notes. And some of it finance has, some of it the board has, some of it nobody has. And so this tool is a place where we could just store all of that information in one place. 
Speaker 2: I'm Yeah. So edit emails, even though S Yeah. 
Speaker 2: Um, and 
Speaker 4: Okay. 
Speaker 2: tie into the board some of it nobody has, 
Speaker 4: Yeah. 
Speaker 2: And so this tool is a place where we can just store all of that information in one place for our current members and any new members that sign on in the new year. 
Speaker 1: for our current members and any new members that sign on in the new year, 
Speaker 2: So 
Speaker 1: And perspective. and prospective members, and it's a place that we could send emails from. It's a place where we can automate those emails, so even if nobody in the team remembers to get that email out to a member, this the system will just send it out automatically. Um, and it's a place where we could tag people to say, this is someone who's been giving for a year, and this is someone who's been giving for five years, so we need to make sure we include that when we email them. Or this is someone whose membership is about to expire, so we need to remind them to pay again in 30 days. 
Speaker 2: Or this is someone whose membership is about to expire, so we need to remind them to pay again in 30 days. So it's just it's a it's a system that's going to help us do all of those things. Right now, all needs to happen manually, and because no one has to do it, it just doesn't get done. So the tool will allow us to be able to do these things. 
Speaker 1: So it's just it's a it's a system that's going to help us do all of those things. Because right now all of that needs to happen manually and because no one has time to do it, it just doesn't get done. But the tool will allow us to be able to do these things consistently. There you go. 
Speaker 2: There we go. Yours. 
Speaker 1: Yours? Who would be you and where? Oh, it might be Heather. Yeah, Heather. It's something other, Sarah, Heather, or just where we were. 
Speaker 2: Oh, wait. It's something other sir. Just a little more. 
Speaker 2: Okay, let's walk through it. So the link, I will, I mean, you should have it now in your emails. Whenever you're trying to sign in, it's it's essentially potluck-sdc.vercel.app. Which I don't think we need to buy a domain. We do have an internal tool, so like we don't need to spend money on that. But essentially, I would recommend that you just bookmark this, especially so if you're using this platform like a weekly basis, just bookmark it so you can find it quickly. And once you 
Speaker 1: Uh. Um, would I don't think we need to buy a domain name given that it's an internal tool, so like we don't need to spend money on that. Um, but essentially, I would recommend that you just bookmark this, especially Suhanya, if you're using the platform like a weekly basis, just bookmark it so you can find it quickly. Bookmark it. And once you once you join, let me kind of walk you through the high level of the platform. So you'll sign in similar to what David showed. 
Speaker 2: Once you join, let me kind of walk you through the high level of the platform. So you'll sign in, similar to what David showed, enter your email. You'll stay signed in for about a week or so, and then every week it's going to ask you to sign in just because there's sensitive member information here and there's related stuff. So just want to be secure. But signing is super simple. You add in your email, you get a link, 
Speaker 1: enter your email. You'll stay signed in for about a week or so, and then every week it's going to just ask you to sign in just because there's sensitive member information here, there's like payments related stuff, so just want it to be secure. But signing is super simple. You add in your email, you get a link, you log in. 
Speaker 2: login. 
Speaker 1: Uh, let's walk through all of the things that the platform has to offer. It has a People tab. People is where you store everything about all of your members or all the folks that you have on the platform. Um, we'll walk through the specifics of that in a bit. Outbox. People and Outbox are typically the tabs that you're looking at on a weekly-ish basis. Outbox is your are all the emails that are going to go out over the next month. And again, we'll see what that looks like, but it's a place for you to approve the emails that you um 
Speaker 1: want to see going out, and it's a place for you to just see what what is what this platform is doing. Um, there's setup related things. So there's automatic emails, right? So a one month check-in, a six month check-in, a renewal reminder if you want to do that at the end of the 11 months. Um, so you set that up in automatic emails that will then get sent out. Before they get sent out, they'll go to the outbox before they get 
Speaker 2: And Uh, there's tags. So, what you label members as, whether they are members, staff, volunteers, or you want to tag them as a high-value donor, or do not contact, or they attended a certain event. Tags are meant to be composable. As you're building this membership program, you can figure out what system works best internally, and then figure out how you want to name your tags. Um, then you have the join page. When a member joins, 
Speaker 1: As you're building this membership program, you can figure out what system works best internally and then figure out how you want to kind of name your tags. Um, then you have the join page. When a member joins, uh, they see certain information on the join page, and we've given we've given you the ability to kind of customize what that information reflects. So, membership benefits, for example, and the tiers of the amount of membership, for example, are things that you can customize on that page. 
Speaker 2: Uh, they see certain information on the join page, but giving giving them to kind of customize what that information looks like. So, membership benefits, for example, and the tiers, uh, the amount of membership, for example, are things that you can customize on that page. Insights, there's payments, all the payments that are coming in, uh, cash, check, e-transfer, uh, you'd add manually, and then PayPal would show up automatically on that payments tab. 
Speaker 2: You have the community survey. This is the intake form that we did with Right Refuge, but now kind of productizing it to a community survey. It's very similar to Google form, just add in your questions, data will appear on community survey tab, and then as a team, if you want to take action on those, let's say your members care a lot about seeing certain kind of event or a certain topic of things that SDC should cover, you're able to take action on it here. And then lastly, you have sign up links. These are how 
Speaker 2: you get people to sign up to the platform, members to sign up to the or join. 
Speaker 1: You get people to sign up to the club, members to sign up to the or join the membership program, right? Sign up links are supposed to help you essentially create campaigns, so you're able to say, for example, today we are boosting at the Kitchener Market, and so we want to see how many people join from the Kitchener Market link. Or on your website, you might might have a specific sign up link for your website versus your socials, and that way you know what part of this is working to help make the membership program. 
Speaker 2: Yeah. 
Speaker 1: and where you can make an investment. Lastly, you have the Admins tab where all of the admins live. You can add people, you can remove people. Once you're all in the platform, Suhanya, today and you're feeling good about it, you could keep us all as admins. And then you have the Settings tab, which we'll go through, but essentially notifications related things, email related things. If you need help, 
Speaker 2: add people, you can move people. Once you're all in the platform, Suhanya, today and you're feeling good about it, you can kick us all out as admins. And then we have the settings tab, which we'll go through, but essentially notifications related things, email related things. If you need help, our help email is also in there, so you're able to quickly copy it and send us an email if you need stuff. And then there's the documentation, which is what we're going through right now. And then there's sign out whenever you're done. 
Speaker 1: Our help email is also in there, so you're able to quickly copy it and send us an email if you need stuff. And then there's the documentation, which is what we're going through right now. And then there's sign out whenever you're done with the platform. At any point, if you're ever stuck, just remember you can press the search icon at the top left to quickly go search for things. Wait, that's yeah, it took a second for it to show up on my on the projected screen. And you can always search for things like I want to write an automatic email, 
Speaker 2: Oh, Um and it it might take you like it can take you to the page or it can also just show you help articles or documentation articles on how to write an automatic email or how you delete them, add them, things like that. So quick actions, very easy. 
Speaker 1: So 
Speaker 2: Okay. Uh, 
Speaker 1: Uh, So 
Speaker 2: Yeah. Yeah. 
Speaker 1: I'm so glad. Um, you can also search for a member. So like Carolyn, I know is on the platform. So you search up Carolyn. Um, oh, it seems to crash. There we go. And I can press enter, and it's going to take me to her member page. So again, very quick, very quickly you can navigate through the platform. Um, and then finally, we'll talk about notifications. 
Speaker 1: The first thing that you should do when you check into, like when you open up the platform every week, is look through the notifications, see if there's anything important waiting for you. Um, so for example, in this case, Shallot just joined, so I'm just gonna say, okay, I got that, check, over, I don't need to worry about that. 
Speaker 2: check into like when you open up the platform every week is look through the notifications, see if there's anything waiting for you. So for example, in this case, Shallot just joined, so I'm just gonna say, okay, I got that, check over, I don't need to worry about that now. And so similar to an inbox, all the things that kind of need your attention, whether someone joined, whether someone paid money, someone canceled their membership, someone unsubscribed. There's a list of actions that go in the notifications panel. I think that are listed somewhere in the documentation. 
Speaker 1: And so similar to an inbox, all the things that kind of need your attention, whether someone joined, whether someone paid money, someone cancelled their membership, someone unsubscribed. There's a list of actions that'll go in the notifications funnel, and there are lists of information. And lastly, there's the documentation tab that we sort of also spoke through. If there's ever, let's say there's multiple folks on the platform and and someone is struggling and you want to send them a piece of the documentation, just click on the heading, 
Speaker 2: Um, and lastly, there's the documentation tab that we sort of also spoke through. If there's ever, let's say, there's multiple folks on the platform and and someone's struggling and you want to send them a piece of the documentation, just click on the heading like that, and it'll just copy the link to the that section and make you send the link to that section to anyone else. So just copy the copy the heading like that. There we go. 
Speaker 1: Like that, and I'll just copy the link to that that section, and I can just send you that section too. So just copy the link. There we go. Okay, that's documentation. So that's the getting started piece. Now let's go tab by tab and walk through like what are the functionalities in each. I'll pause you if there's any immediate questions or concerns. 
Speaker 1: Is it you? Okay, let's watch the people. 
Speaker 2: What? 
Speaker 1: Uh. Okay, so the People tab has a essentially your directory. It's your C, it's your primary CRM. You can find someone through search, or you can filter for the tags, their join date, when did they, their kind of membership, so whether they're cancelled, unsubscribed, or 
Speaker 2: Okay, so the people tab It has Essentially, your directory, your SDC is your primary Sierra. You can find someone through search, or you filter for tags, their join date, what they, their kind of membership, so whether they're cancelled, unsubscribed, or still subscribed. By default, we're only showing subscribed members in that list. Select by tier. There's more filters available there. 
Speaker 1: still subscribed. By default, we're only showing subscribed members in that list. Um, you can select by tier, um, and there's more filters available there. You click into someone, and you're able to see details about them. So let's see what that looks like. I just go to the actual people tab and show you that in a second. Um, you can always add a person. Typically, I think the ideal is that running this platform from the sign up links. 
Speaker 2: You click into someone and you're able to see details about them. See what that looks. Actually, I might just go to the actual people tab and show you that in a second. You can always add a person. Typically, like the ideal is that people are joining this platform from the sign up links, right, that you have elsewhere. If you notice that you might need to manually add a person in case they pay, for example, cash or transfer, if they're not paying 
Speaker 1: right, that you have elsewhere. If you notice that you might need to manual manually add a person in case they pay, for example, cash or e-transfer, if they're not paying with PayPal, you want to manually add them. You can click on Add a Person and then add them into the the platform. It's just going to ask you for their name, their last name, their email, and and tags that you want to attach to them. Once the person is added in, you can also add payment information. 
Speaker 2: Oh, you want to add them? 
Speaker 2: know Um. All right, and you can also import from a spreadsheet. So, um, that spreadsheet template is already given. It's just email, first name, last name, tags, and tier of the person, and and you can add them. You can always tag people with things, add tags to them. One thing that is important to know is when you're setting up your automatic emails that that go out, one of the possible triggers to send an email is that a new tag has been added to someone. So let's say that 
Speaker 1: You can always tag people with things, edit tags, remove them. One thing that is important to know is when you're setting up your automatic emails that that go out, one of the possible triggers to send an email is that a new tag has been added to someone. So let's say that someone just now got the Right to Refuge tag and and you know there's a set of emails associated with that. Um, those emails will now get sent once you add the Right to Refuge tag. So just when you're adding tags, 
Speaker 1: I'd recommend checking the outbox just to make sure that there's no unwanted emails that are going out. Emails are always sent at about ten thirty in the morning, plus minus thirty minutes, and so if you're doing this at any other point of the day, then you have a little bit of buffer room before they get the next day. 
Speaker 2: Emails are always at 10:30 in the morning. Uh. plus minus thirty minutes. 
Speaker 2: Um. 
Speaker 1: Um, what's the difference between a tag and a tier? The tier is the tier of membership. So whether they joined at like five dollars a month, ten dollars, or twenty-five dollars, tags are more general. Got it. Um, you can write notes about someone. So whether that is, you know, different for phone calls, the something about them that you need to know, um, and want to pass down through different admins, um, 
Speaker 2: hours, five hours. Tags are more Okay. 
Speaker 2: Good question. You can write notes about someone, so whether that is you know they prefer phone calls, something about them that you need to know, and want to pass down to different admins. And it's the basic CRM stuff. You copy emails, you download a spreadsheet, you unsubscribe. Any action that a member can take, you can also take for them on their behalf. So unsubscribing them from emails, canceling membership, things like that. 
Speaker 1: And it's the basic CRM stuff. You can copy emails, you download a spreadsheet, you can unsubscribe. Any action that a member can take, you can also take for them on their behalf. So unsubscribing them from ah from emails, canceling their membership. 
Speaker 1: Thank you. 
Speaker 2: If you delete a member, that permanently deletes their record. So something to like just know and be careful around. Do this if a member requests it, but like ideally, best practice is you're just not deleting people and they're in the CRM. If they cancel, then they just wouldn't show up by default in the CRM. You just like don't have it here. 
Speaker 1: like not have a tier, but they would be in the tier. 
Speaker 2: Yeah. They'd be in the SDR. 
Speaker 1: they'd be in the CRM and by default the filters will filter them out. But you can always exclude them. 
Speaker 2: I felt um Filters will filter them. Um, but Yeah. always So like we add the tag within the last prescriber or 
Speaker 1: Sometimes we could like, could we add the tag that they are a lapsed subscriber or or a former subscriber so that we can hunt them down later? 
Speaker 2: Yep. Travers living. 
Speaker 1: Yeah, yes, I see them. Um, but yeah, if you delete them, emails to them will stop. Uh, they are not they are not notified that their that their thing has been deleted. If they're an active member and you delete them, the membership will be cancelled as well. Um, and so just make sure that you are informing the member if if you are deleting their account. Um, okay, fantastic. Uh, and then there's some troubleshooting notes in case you can't find someone or 
Speaker 2: Uh. or things happen there. So that's the 
Speaker 1: So is the delete function needed? Is that is that something that you saw in other CRMs? 
Speaker 1: as 
Speaker 2: I think the typical industry practice, in case someone requests that data to be deleted, they're like, "I don't want you to have information on my email anymore." 
Speaker 1: Shh. 
Speaker 1: Oh Um, 
Speaker 2: Yeah, like there's certain people that will watch, but I think two off the top of my head. One starts with R, the other starts with A. 
Speaker 1: Yeah, like there's certain people that will want that button. Yeah. 
Speaker 1: I can think of two off the top of my head. Oh. 
Speaker 1: Once start from the R, you have to start from the A. Awesome. Okay, the people tab. Um, so if you are on the platform, you can also like click through the people tab that loads for you. If it doesn't, that's completely fine. Let's walk through what a member sees. So a member has, you know, like the platform is built, but it's rare for you to kind of, it's harder for you to see what they see. So let let us walk you through it. 
Speaker 1: When you join SDC, they they start from a join page. How do you get this join page link? Where do they get this from? You get this from the sign up link tab. If you create a join link, a member will scan a QR code or click on it and go through the flow. So actually, if we want to quickly test out what that first initial reaction looks like, I'm just going to open this up. If any of you want to scan that QR code really quickly, you'll see what the join page looks. 
Speaker 1: And is this something that we could like print and put on like a poster? 
Speaker 2: Yeah. 
Speaker 1: Yes, yes. 
Speaker 2: That's it. 
Speaker 1: in a villa style. There we go. There's a there's a button there to download the QR code if you ever like to sort of add it. 
Speaker 2: What's up, guys? Oh. Dira? 
Speaker 1: Thank you. 
Speaker 2: Okay. Yeah. I got. 
Speaker 1: Yeah, yeah, yeah. Oh my. 
Speaker 2: Awesome. 
Speaker 1: Awesome. 
Speaker 2: Yeah. Flow 
Speaker 1: On your phone? Yeah, I scanned it. Well, 
Speaker 2: Mm. I scanned it. Well-- Okay. 
Speaker 1: Yeah. 
Speaker 2: Yeah. Membership. 
Speaker 1: know Membership Good. Okay. 
Speaker 1: S- Yeah. favorite thing. But all of this is editable by us, right, on the exact page? 
Speaker 2: That's But all of Yes. Mm. 
Speaker 2: Exactly. Right. 
Speaker 2: You do not have to have 
Speaker 1: Not have to have text. 
Speaker 2: Yeah. 
Speaker 1: Yeah, that's the important That is it. 
Speaker 2: Hey. 
Speaker 1: Testing, testing. Yeah. 
Speaker 2: Okay. Oh. 
Speaker 2: Oh Testing. Mm. 
Speaker 2: Okay. Yeah. Um. So yeah, you can edit the icons. You can edit the 
Speaker 1: Um, so yeah, you can edit the icons, you can edit the benefits, or whatever. 
Speaker 2: It's Okay. Hundred thousand. 
Speaker 1: thousand 
Speaker 2: Oh yeah, Justin, thank you for making 
Speaker 1: Oh yeah, Justin, thank you for making the hundred thousand dollars 
Speaker 2: hundred thousand dollars here. 
Speaker 1: Okay. That's what the cheers call to. Straight to the background. 
Speaker 2: My pen Yeah. Because it's Yeah. This is how you know we're testing meticulously, you know? Um, yeah. 
Speaker 1: Yeah. Yeah. 
Speaker 1: We talked about twenty. 
Speaker 1: Yeah, somebody gets 
Speaker 2: Somebody gives I'll let you guys go through it. Of course, it asks for PayPal link. Don't pay that yet. We can walk to what it looks like on my screen. 
Speaker 2: Hey. Yeah. 
Speaker 2: We're still sending out people. 
Speaker 1: Oh, we set it up yesterday. It's done. So you can actually pay if you'd like to pay the hundred thousand dollars. 
Speaker 1: Yeah. Yeah. 
Speaker 1: Give a casual hundred thousand three hundred. I'll take 
Speaker 2: Yeah. Uh. 
Speaker 2: Mm. 
Speaker 1: donations. 
Speaker 2: Mm. So I'll be a legal thing. I'll get it done. Yeah. Hey guys. 
Speaker 1: We'll all be doing it, and then we'll all be going, "We go safe, you have to get a job." Yeah. When you're ordering. Guys. 
Speaker 2: Yeah. 
Speaker 1: Very cool. Awesome. So everything here is editable from like the name of the tiers, like we can change out Justin Tyler and the amount. Let's give you like the honorary yes membership. 
Speaker 2: There. Uh. 
Speaker 2: Yeah. Awesome. Um. mm-hmm. 
Speaker 2: Yeah. Yeah. No. And the amount, maybe like an honorary. Yes. Here's here's what 
Speaker 1: Yeah. What the 
Speaker 2: actually, you can 
Speaker 1: actually, you can you can 
Speaker 2: It Take a look. 
Speaker 1: Could we take a look? You have the you have the heading and the subheading on the join page itself, right? And then you have the membership benefits that show up. 
Speaker 2: People are going to need 
Speaker 1: You probably put your name in for like, 
Speaker 2: Yep. Right. 
Speaker 1: What happens next? Yeah. 
Speaker 1: Um, so once you've you've signed up, what happens next? And then you have the tiers that you're able to edit. Oh, there's a like, okay, let me see what happens if I click on pay $10 for the profile. Yeah. Actually, I wonder, let's, you know what, let's um remove test tests as a membership benefit and I'll click on publish. 
Speaker 3: I know. 
Speaker 2: Okay, working. happens, like, on page, ten dollars should be 
Speaker 4: Okay. 
Speaker 1: Yeah. 
Speaker 2: Uh, 
Speaker 4: Oh Yeah. 
Speaker 1: Oh, yeah, that's good. 
Speaker 2: I know. 
Speaker 1: And so professional. Shh. 
Speaker 1: Oh my goodness, seriously, perfection. 
Speaker 2: Yeah. Now, if you want to refresh the page, you should no longer see Test Test as a membership benefit. I just edited. Oh, no, please, please go through it. Go through it. You know what? Let me let me make a let me make a zero point one dollar tier in case you want to go through it, Test Test. Uh. 
Speaker 1: in the process of making 
Speaker 2: Oh. 
Speaker 1: No, I think this is gonna work 'cause this is how I buy tickets at Princess Cinemas. Oh, amazing. And I can I can do it without having a PayPal account. 
Speaker 2: Mm. No, I think it'll work. Oh, okay. 
Speaker 2: Oh, music. And I can I do it without needing to copy them. Yeah. And the payment page looks identical. 
Speaker 1: Yeah. And the payment page looks identical. 
Speaker 2: But you do know what it's about. 
Speaker 1: But Doing the Thousand? I don't My want grandchildren. to. You'll be collecting those debts for a long time, Gaurav. 
Speaker 2: Right. Yeah. 
Speaker 2: I did a one-- Hey. for a long time. Oh God. 
Speaker 1: Like, Gatorade, they better taste more and put all Yeah. the credit. That's 
Speaker 2: That's the next movie project. That will be our social enterprise. 
Speaker 1: Um the That's gonna be our social social enterprise. Yeah, everyone just sign up for a debt, money they can't pay for. 
Speaker 2: Yeah. Yeah. 
Speaker 2: Yeah. Want to start or get money they can pay 
Speaker 1: Yeah. Yeah. 
Speaker 2: Yeah, Shallot, are you going to present? Shallot cancels. 
Speaker 1: Shallot. I just made a sausage sandwich. 
Speaker 2: 40 years, and yeah. these people will be amazing. 
Speaker 1: In 40 years, I think we will be 
Speaker 2: Wait, is that every year? Is it talking about like every year, or just Yeah. once? 
Speaker 1: Wait, is that every year? The 15th is gonna be 100 seconds every year? 
Speaker 2: Itt a bél. 
Speaker 1: And all it is 
Speaker 2: Just like that. You know. 
Speaker 1: Mm. Just like the end. 
Speaker 1: Turn No. But along. 
Speaker 1: Yeah. I feel like I- I think I repeat what we have actually Yes. 
Speaker 2: because there's no backend for that. 
Speaker 1: because On the on that one. See, I told you remember. Yeah. 
Speaker 2: Yeah. on the Or Canto? Uh, yeah 
Speaker 1: Unsubscribe, there's no 
Speaker 2: At least not 
Speaker 1: Yeah, there's no doubt. 
Speaker 2: How did that go? Did you do okay? Did it go well? I'm good. 
Speaker 1: For a hundred thousand dollars, you can get hired at PwC. Did you go pay them the money? Did it go? Okay. I didn't. 
Speaker 2: Yeah. Okay. 
Speaker 1: Yeah. Thank you. 
Speaker 2: If any of you do, there's a one dollar 
Speaker 1: If any of you do, Do they you want want me to it? do it? No, no. So you can see if it works. 
Speaker 2: So we can see if it works. She will. 
Speaker 1: She will. She's got money. What I did. There's one dollar here now. 
Speaker 2: Mm. Knowledge. 
Speaker 2: Yeah, there's a one note. 
Speaker 1: Okay. 
Speaker 2: The one dollar here. 
Speaker 1: Do a lot here. 
Speaker 2: Um, okay. Aliza. 
Speaker 1: Um. Oh, I love 
Speaker 2: Oh wait, oh. 
Speaker 1: the page. Oh, we Be-- Yeah. 
Speaker 1: Go. I closed it. Would you mind putting the QR 
Speaker 2: Oh. Would you like that Of course, here you go. 
Speaker 1: But of course. Good. 
Speaker 1: There you go. 
Speaker 2: Well. 
Speaker 1: Oh. Oh, Justin, you're gonna get your first payment. Oh. 
Speaker 2: Justin, you're gonna get you first. Yeah. So. 
Speaker 2: But 
Speaker 1: We could all have the same one. We could all have the same one. 
Speaker 2: No, I didn't know. No, I didn't know. 
Speaker 1: Yeah. It's like name our tears after people we don't, and then it can become this whole thing. We'll just select. 
Speaker 2: And then they can be comfortable. Yeah. 
Speaker 2: So school. Uh. 
Speaker 2: No, then we gotta remove Justin from there. Um, Okay. yeah. Oh my gosh. Okay, let's also walk through unsubscribing and canceling. So, a member 
Speaker 1: Mm. No, the Hmm. 
Speaker 1: And from there. Mm. 
Speaker 1: Uh, Mm. Mm. 
Speaker 1: Yeah. Yeah. 
Speaker 1: Yeah. Oh my gosh. Okay, let's also walk through unsubscribing and canceling. So a member will, um, actually, Shallot, I'll let you talk through. Like, how does a member get here? What does Oh. 
Speaker 2: Oh. Oh. 
Speaker 2: Uh. 
Speaker 1: Uh, yeah. So at the bottom of every email in the footer, a member has the option to unsubscribe or cancel, uh, or cancel their membership. So the unsubscribe flow is pretty simple. You click the unsubscribe link, it takes you to this page, you unsubscribe, and then afterwards it gives you a confirmation and they can choose to resubscribe. If the member, say like they unsubscribe from an email, and in a future time they go back to that old email and for whatever reason they click the unsubscribe button again they should still they should still be able to resubscribe from that page because it's it's the only point in which they can resubscribe. 
Speaker 2: Uh. 
Speaker 2: Research at Disney. 
Speaker 1: Mm-hmm. 
Speaker 2: And unsubscribing, 
Speaker 1: And unsubscribing from emails does not remove the membership, so we would also tell them like, hey, you are still, you are still a paying member, your membership renews on like this date. And in canceling a membership, we first would like to ask them the reason why they'd like to cancel a membership for for your information. And currently, it 
Speaker 2: Oh. Oh. 
Speaker 5: And currently, 
Speaker 1: Yeah, and well, yeah, these are the reasons that people may want to cancel, and currently we just lead to a confirmation screen for canceling their membership. Should we talk about what we have that wasn't Yeah, intentional? so 
Speaker 2: Yeah. Yeah, attention. 
Speaker 2: In a yeah, so in the prototype, we also have so for each of these reasons that a member potentially might want to cancel their membership, for example, a member gets annoyed at the emails and they just want to cancel their membership. So they say, "I get too many emails," and the next page would be as easy as saying, "Hey, you can 
Speaker 1: Just as In the so yeah, so in the prototype, we also have so for each of these reasons that a member potentially might want to cancel their membership, for example, Okay. a member gets annoyed at the emails and they just want to cancel their membership. So they say, I get too many emails. And the next page would be, um, as if she's saying, like, hey, you can you can unsubscribe from emails instead, but like still contribute to SDC. Like, this shouldn't stop you from contributing to SDC. So like, here's an option to unsubscribe from emails instead. 
Speaker 2: And unsubscribe from emails, but like still contribute to SDC. Like this shouldn't stop you from contributing to SDC. So like there is an option to unsubscribe from emails then, or they think that it's too expensive currently. So you guys 
Speaker 1: or they think that it's too expensive currently, so you guys have like different tiers of membership, and we were just offered to switch to a lower tier. So these opportunities, like we call them retention opportunities, are just in between the first screen and like them confirming their cancellation. So hopefully, less people have to go through the process. 
Speaker 2: years of membership, then we would just offer just membership to Okay. 
Speaker 2: That's region. Uh. 
Speaker 2: So hopefully let's we 
Speaker 1: Would you be able to show us one of these so that the team can see? Can you click into it? Yeah, you have to one of us has to 
Speaker 2: Okay, so The click into it. Yeah, given. 
Speaker 2: So Oh, no, no, no. Sorry, like if you click into one of them, 
Speaker 1: Oh, no, no, no, sorry. Like, if you click into one of them, you want me to show you what it looks Yes. 
Speaker 2: Want me to show you what it is? Like Mm. 
Speaker 1: Yes, yes. I would have to run it. 
Speaker 2: Yes. I would have to fund it us. 
Speaker 2: Yeah, I would have to get this down. So, so yeah, we cannot push any new code. That's a little bit tough. Um, one second, just run unsubscribe on localhost. Okay, it'll run in a second, and we can go to that. Um, yeah, today's been a it's a crazy time for the software industry. I feel like GitHub is always down. GitHub is where we store our code and like how we run this app. 
Speaker 1: Get him down. So Uh-oh. 
Speaker 2: It is. 
Speaker 1: it sounds today. 
Speaker 2: Um, the platform will still run, but we can't add new code. Um, 
Speaker 1: Uh-huh, no problem, no problem. Um-- That feature sure reminds me of you and What? Justin because it's like you say no and they're like, "But what about-- Yeah, what about this? how about this?" Yeah. I'm like, "Please." 
Speaker 2: Uh feature here. Not easy. 
Speaker 2: W- Yeah, we're all like, talk about me, like, Thank you. 
Speaker 2: Yeah. Would you 
Speaker 1: Would you reconsider if we did this 
Speaker 2: consider if we could use that. I am not in the mood to deal with someone who is like trying to 
Speaker 1: that. It's like mastered Appreciate it. I am not a And You are. You're always, like, trying to 
Speaker 2: Yeah, the point I get that's the news getting delivered. 
Speaker 1: Well, yes, I wanted-- exactly That's the thing. Claire was getting over there, so I said, "Can you do this for me?" Claire said, "No." And 
Speaker 2: So I said, "Can you do this for me?" And he said, "No." And I said, "Well, how are you going to do it?" 
Speaker 1: so Oh. Wait. 
Speaker 1: Uh. Yeah. 
Speaker 1: She still said 
Speaker 2: No. No, no, that means we should be here. 
Speaker 1: Oh, Yeah. So you negotiate you. Yeah, against each other. 
Speaker 1: That's not quite what this does. And then I got so I got no, that's what we should do here. They want to unsubscribe, well, this person hasn't. 
Speaker 2: This person Meagan. Like, he like, he like, he like, 
Speaker 1: Yeah, yeah, yeah. Of course, it's a difference. Be like-- Yeah, be like Shallot. Shallot's still a member. Like, the for 4 years. It's like a photo version No, of like, you see, we- we have, like, our- our tribals, right? So we know who they are, like, you know what people that can be in the same room with people, right? So if, like, say 
Speaker 2: Oh. 
Speaker 2: You know what? People like they move with people, right? So if like say, I'll just make up a name, be like, oh no, Becky, right, says, well, I'm gonna, I'm- I'm, and then you're like, I would be like, no, Ryan's gonna do it. Why would you want to do it? I want to be, 'cause I'd be writing emails for us. 
Speaker 1: Okay. I'll just make up a name, say like, I don't know, Becky, right, says, "Well, I'm gonna un- undo it," and then you're like, I would be like, "But yo, Ryan's still doing it, so why would you undo it and let Ryan win? 'Cause that'd be Ryan's gonna get all these cool emails for us, and you're not gonna get nothing," right? And then Becky would be like, "All right, I'll do it, I'll do it." 
Speaker 2: Oh yeah. 
Speaker 1: Well. Is that what But once we have this live, every meeting we're in, you're gonna put like all our region contacts who are like, "Ooh, my hands are tied, but they can support us through the membership." 
Speaker 2: We have a Right. Every thread, you're gonna put like all our contacts or who might independently support us as a nutrition Mm. 
Speaker 1: Mm. 
Speaker 2: Right. Good. 
Speaker 1: Right? And they we can speak freely for them. 
Speaker 2: We Really good. 
Speaker 1: You know that I you know Like, what is that? Do you know that I'm the only one of that region and city to sit at the same table in two meetings? 
Speaker 2: Olá, me liga. É, sim, esse é o absenteísmo de clientes. 
Speaker 2: Mm. Yeah. 
Speaker 2: Oh. Mm-hmm. 
Speaker 1: Nasty. 
Speaker 2: Yeah. All of these 
Speaker 1: All of these 
Speaker 2: I'll say it. This is what I'm trying to do, so I have people. You know, go show that 
Speaker 1: Is what I'm saying. This is what I'm saying. Did you threaten them? Nope. 
Speaker 1: Yeah, you know, started at a karaoke bar, not that. 
Speaker 2: Thank you. But Right. uh See? Yep. 
Speaker 1: See? Yep. Well, this is why this room 
Speaker 2: uh Oh. Right. There. 
Speaker 1: Maybe it's fair. It's Sarah, Sarah's one way to Sarah's there. I would not ask. You write the Gherardini? The 
Speaker 2: I was not happy. You might think you're me. Listen, can you see that my unit came through or no? Oh. Oh, on 
Speaker 1: Hey. Justin, can you see that my payment came through or no? Does that also not working because of your Oh, internet? I probably I signed up for a membership. I love the confirmation page. 
Speaker 2: Uh. Wait, wait, I would probably see it membership, I the wonder information page. 
Speaker 2: I'm so glad. Oh, that was Justin. 
Speaker 1: It's so cute. Does that make us a for-profit now? 
Speaker 2: I make a solution. Yeah 
Speaker 1: Yeah. 
Speaker 2: Yeah. Oh my God! One dollar lifetime contribution. There we go. That's it. You are on the platform. 
Speaker 1: But Contribution. There we go. That's it. Oh, there it is. 
Speaker 1: But Amazing. And look, I get a name tag. You're the first person. You're the first one. Paid one dollar. 
Speaker 2: Look, I did it. You're the first member. You're the first member. Hell yeah. 
Speaker 1: Yeah. 
Speaker 2: Uh, Yeah. Now we're gonna 
Speaker 1: Now we're gonna cancel that and you're trapped forever. Oh yeah, there we go. You can also cancel your membership. Would you like us to cancel your annual membership?
Speaker 2: that and No, it was not because I purposely used my personal email address.
Speaker 1: No, because I have questions now, because I purposefully used my personal email address. There you go. And then let's see, at some point we upload all of our staff list on and we tag us as SDC staff.
Speaker 2: There you go At some point, we upload all of our staff list on and we tag us as SDC staff. And so then now there's two email addresses attached to me. Yes. One is this member who's on pay and one is a paying community member. Yeah. What is that?
Speaker 1: Mm. And so then now there's two email addresses attached to me. Yes. One is a staff member who's non-paying, and one is a paying community member. What does that do?
Speaker 1: to the people. Because it's different email addresses, it just thinks of you as different people.
Speaker 2: Uh, because Yeah. No, I was Actually-- Excuse me. Okay.
Speaker 1: Okay, just the email, the email.
Speaker 2: It's basically But Exactly.
Speaker 1: the ID, not the name. Exactly. Mm.
Speaker 2: Okay, all right, so finally
Speaker 1: Okay, all right. So if I'm like, I want you to send this email to all members, it'll come to my personal email address, but it won't come to my staff email. Exactly. This is even better than MailChimp.
Speaker 2: Because you know
Speaker 1: Because what MailChimp does is it overrides. It's like whatever email address you add, they'll be like, okay, this is now this person's email address, and they'll send it to that email address even if someone didn't intend for that to happen. It doesn't maintain to.
Speaker 2: Three, two, one. Yeah. do. See, that the the funny thing is that's more work to do than what we did. So, um, that's really funny.
Speaker 1: S- the Yeah.
Speaker 1: Um yeah, it doesn't allow you to keep two separate email addresses for the same person with like two different permissions. hilarious. Yeah.
Speaker 1: So do we have like a place that we can do a video? I'll do that. I'll be like, "Hey, Like, come it's back, good boy."
Speaker 2: I'll do that. Like, take it back.
Speaker 2: Yeah, the-- you can--
Speaker 1: Yeah, because Oh, like they match the way. Board of bodies. that you're gonna make videos on that was on the CMS not the CRM okay
Speaker 2: my videos uh Mm. Gaurav. Yes.
Speaker 1: That's a good
Speaker 2: Um okay, let's walk through this though. This is the cancel membership flow. Shall you want to talk through it? I can just click on.
Speaker 1: Oh, yeah. So, for example, um, I want to cancel my membership. Oh, no.
Speaker 2: Oh no.
Speaker 1: Oh no. Oh no.
Speaker 2: Yeah. Oh.
Speaker 2: No. Okay. It's
Speaker 1: Skipped the step. And they were like, where
Speaker 2: Probably know me live.
Speaker 1: let you go. We know who you are, and we're gonna let
Speaker 2: És szeretik azt, hogyha, ez
Speaker 1: Yeah. Keep it Yeah.
Speaker 1: It's okay. Jesse's on the case. I got it. Um, we will figure that out. Okay. In the meantime, uh, if you want to subscribe for membership, it's just you click on unsubscribe.
Speaker 1: You should you should have a fourth button that says, or you should have a shark.
Speaker 2: Yeah, but, but, or you could That's it. You're unsubscribing from emails. Your membership is still active. You can subscribe or cancel membership.
Speaker 1: That's it. You unsubscribed me from emails. Your membership is still active. Right.
Speaker 1: Oh yeah, and similarly for canceling membership, once a member cancels their membership, they're still subscribed, so they would have to Oh, both if they wanna like-- Wait, cancellation insurance covers them too, right? It does, right?
Speaker 2: Wait, cancel membership should unsubscribe too, right? It does, right?
Speaker 2: We informed
Speaker 1: uh, we inform the member regardless. I think the member will know what they need to do.
Speaker 2: Wait, wait, wait. Yeah, no, Incident.
Speaker 2: Yeah.
Speaker 1: Yeah, like at any shift, the member knows exactly what they should do. And after either a member-- after a member either unsubscribes or cancels their membership, this will show up on the people page. Like if you click into a person who has canceled the membership, it'll show that like, oh, this person has canceled it.
Speaker 5: Yeah.
Speaker 2: person has
Speaker 5: Cancelled their membership. Mm.
Speaker 2: And you can also filter for people who have unsubscribed already from school in Oh, the all right. reach practice.
Speaker 1: Yeah.
Speaker 1: Oh all right please she comes in this week
Speaker 2: One second, sorry about that. Like Yeah. in here?
Speaker 2: On the people page, remember? Do they wait? On
Speaker 1: Did they win? and
Speaker 2: You can show people who have a Do we go apply?
Speaker 1: You can show Oh, Oh have And very clean, like I said. Mm.
Speaker 1: Mm. There.
Speaker 2: There we go. Yeah.
Speaker 1: Yeah.
Speaker 2: Mm. So Carolyn, member of council, yeah, if you to
Speaker 1: Member of council. Yeah if you if you put into Oh.
Speaker 2: Yeah, it'll show that they canceled there.
Speaker 1: Yeah, it'll show that they have cancelled their
Speaker 2: ambition. I think once the bracket is added, it's going to show you why it gets yeah yeah reasons of like when to close.
Speaker 1: reasons and like when they
Speaker 2: Yeah, and
Speaker 1: Yeah. And also whether or not they took the Resend option. Like if a member unsubscribed, but they actually unsubscribed because they initially wanted to cancel, then it should also tell you that.
Speaker 2: So whether the retention opportunity.
Speaker 2: Okay. Right. Yeah. So then are you
Speaker 1: Okay, perfect. So then are you saying-- so I know that when you go to unsubscribe, you walk us through the flow, and then the last page says, okay, you are now unsubscribed from email, but your membership is still active. Yes. Can you show us the flow if you-- if someone clicks on their the cancel membership button?
Speaker 2: Cancel membership.
Speaker 1: on council membership. Like not before unsubscribing from emails. What if they just go straight to canceling their membership? This is
Speaker 2: for us for emails. Once they just go straight to This is what they will see. So they will see before you go, what's in your
Speaker 1: They will see. They will see before you go, what's the main reason why you're canceling? Okay. They'll cancel this. I mean, they'll see a retention opportunity and then confirm cancellation. I think some of this also because we wrote it recently and GitHub is down, like it doesn't, the changes don't reflect here just yet. But there will be that retention opportunity of if it's too expensive, do you want to go down a tier, for example? Got it. Yeah. Would be a would be something that we offer them.
Speaker 2: So Yeah opportunity of Um. Okay, fantastic. Let's go back to the admin platform. We'll come back to this in a little bit, um, and and show you confirm that it's working. This is the community survey. Um, so if you remember the message template that we did, um, very similarly, um, you click into this. Now, this message is customizable on the community survey tab, and so you're able to customize it. It's just like a quick message to the member.
Speaker 1: Um. Okay, fantastic. Let's go back to the admin platform. We'll come back to this in a little bit, um, and and show you how the front end is working. This is a community survey. Um, so if you remember the right for refugee intake form that we did, um, very similarly, um, you put into this Now this message is customizable on the community survey tab, as you're able to customize it. It's just like a quick message to the member: "Hey, thank you for filling this out," or like you know however you want to do it. This is the list of questions. Again, all completely editable, so you can figure out what questions you want to add. And then data shows up on the oh god, too many tabs at the same. Too many tabs. Too
Speaker 2: Yeah. you Mm. So, or they, you know, however you kind of want to do it.
Speaker 2: This is was, uh, and again all Yeah. too many tabs. at SDC.
Speaker 2: Uh. Uh.
Speaker 2: Yeah, community service. And right here
Speaker 1: Mm. Yeah, you use it. And right here, it'll show you all the data from the surveys. Right now, there's not enough responses to show anything, but soon. That's because we have one person.
Speaker 2: Yeah. to show It-- But suit.
Speaker 2: Thank you.
Speaker 1: Yeah. And I haven't gotten my survey yet. But the system will send it to me.
Speaker 2: Yeah. Yeah.
Speaker 2: Exactly. Exactly.
Speaker 1: Right? At 10:30 AM. Tomorrow. At 10:30 tomorrow. At 10:30 AM, we're gonna all call you. You'll- you'll be like, "Ding, ding, ding." That's gonna be like a-- that's gonna be
Speaker 2: Tomorrow. subscrib- subscribeable survey the day after the original survey. Yeah.
Speaker 1: first subscrib-- like a subscribable survey, like a day after they become a member of the eligible survey. Yeah, that's it.
Speaker 2: Mm. Yeah. Two.
Speaker 1: Yeah, it's cute.
Speaker 2: Yes.
Speaker 1: Yeah. Yeah, it's cute, right? It looks like that.
Speaker 2: Okay. And then you can write what you're thinking.
Speaker 1: Yeah, and then we can write more, so it says more than high A, unless you like that. You're like,
Speaker 2: Yeah.
Speaker 1: Task number one.
Speaker 2: Mm-hmm.
Speaker 1: Okay. Oh.
Speaker 1: No, I think, I mean, I- I, uh, and I think the style they get, 'cause people can get really like, grony about, um, like, uh-- Surveys or Well, no, feedback? about like newsletters and like emails from organizations, but their thing I think will be a
Speaker 2: Um, like, uh, what's the word? Well, no, like, letters, like, emails, or Yeah, but Uh Yeah. We'll just
Speaker 1: Yeah, it's so cute. All justified. It's such
Speaker 2: The sign.
Speaker 1: Great customer service. The design for the company survey was all tested.
Speaker 2: Yes.
Speaker 1: Yes.
Speaker 2: Yeah, even the tag too that you like, that name tag that you got, it was Justin's idea.
Speaker 1: out.
Speaker 1: Oh, I love it. It's so cute.
Speaker 1: And- and Like, what? you know how all those people were, like, lined up for, like, h- hours for, like, weeks at that bubble tea shop? Hey, tea, we're Oh, you heard of that? we're in Hey, tea. Oh, I- my partner made me-- dragged me out, and we were in that line.
Speaker 2: Hey team. Oh.
Speaker 2: It's Oh. Probably pick me out, right? We've written that line. Oh. AT is like got a very like minimalist, cute, kind of bougie aesthetic.
Speaker 1: Oh, why were you in the line? What did they do?
Speaker 1: It's literally, it's just a new bubble tea place that's like got a very like minimalist, cute, kinda Muji-esque aesthetic.
Speaker 2: What does mean?
Speaker 1: What is Muji?
Speaker 2: She's a floor rat.
Speaker 1: She's a store at the mall.
Speaker 2: Like this. Yeah. Is
Speaker 1: Uh Yeah. Yeah.
Speaker 1: Mm. Yeah, like a bougie Start? No, just like a cutesy Like a little trinket. yeah, okay, got it.
Speaker 1: Yeah.
Speaker 2: And there is a-- for- for peace, Yeah.
Speaker 1: It's a nice I literally hungry. And there was a lineup for- for weeks. still be in line up today. I have no idea.
Speaker 2: Yeah. Oh, no problem.
Speaker 1: Oh, now it's a lot better. I waited only like three minutes before I actually picked it up.
Speaker 1: Yeah, we
Speaker 2: Well, yeah, you were on the app.
Speaker 1: Oh.
Speaker 2: Uh.
Speaker 1: and
Speaker 2: Yeah.
Speaker 1: Yeah, I mean, I didn't mind the line because I went and got bow and then came back to the boat. Okay.
Speaker 2: and came back to the board. Okay, yeah.
Speaker 1: and people were still
Speaker 2: Yeah.
Speaker 1: There, yeah.
Speaker 2: Yeah. Oh gosh.
Speaker 1: Yeah. Yeah.
Speaker 1: Okay.
Speaker 2: Yeah, I for the first two weeks I I knew that I was not Eighteen, like I could not stand in a two-hour line. But I'm like,
Speaker 1: Yeah. I could not send it as URL line.
Speaker 1: But I'm like thinking, like they they people went to Haiti just for the aesthetic and that's what I'm saying. But also this is the Haiti of nonprofits.
Speaker 2: It
Speaker 6: people
Speaker 2: Just with it. Yeah.
Speaker 2: That So Same. But So the roots are still good. Just kidding. It moved.
Speaker 1: Yeah, Justin, Justin, it moves. It's so cute. I'm going to show you here. You can pass my phone. So this is it says, "Welcome to the SDC, Suhanya. Your payment has been processed. Thank you for joining." It tells me how much, when I joined, what happens next. Come to an event. Meet other members at an upcoming workshop or community event. And then I
Speaker 2: Okay.
Speaker 2: Link.
Speaker 1: name tag and then we love it. It's a little thing. You wanna stab
Speaker 2: Right. Yeah Oh.
Speaker 1: Little things are so big.
Speaker 2: People will be here for that.
Speaker 1: People will pay for you. $50 a year for that. Just for the the joy. Yeah, I don't even want to
Speaker 2: With the niche.
Speaker 1: a screenshot or I said it this
Speaker 2: Yeah.
Speaker 1: Everybody's gonna be like buying Apex.
Speaker 2: It's Really finding, like, Yeah. Yeah.
Speaker 1: Yeah. Like, what are y'all doing? We have
Speaker 2: Like, what are y'all doing? Wait, yep. We'll have to write this.
Speaker 1: We'll have to write disclaimers on all of this to be like, our lived
Speaker 2: Okay.
Speaker 1: reality You go does not
Speaker 4: re-
Speaker 2: Yeah, like, you know, bring up my shit. You're right, right?
Speaker 1: match. Yeah.
Speaker 1: Yeah. The beauty of our digital, of your digital I also like, I'm like literally, this is me being like, like, cute kiddo, but like that we could like have them like, we have little milestones, and then if they get the milestones, we can have little stickers that they get to
Speaker 2: This isn't me like like cute pills, but like Hey, we
Speaker 1: Oh, I love it. I mean, that's like a whole other layer
Speaker 2: Oh.
Speaker 2: Yeah. That's it.
Speaker 1: like extra cuteness for no Oh. Yeah Like you hit one year of membership like
Speaker 2: Yeah. you have one year membership
Speaker 1: in person, like you get the physical version of that.
Speaker 2: the igen, tehát Oh, right. Yes. A removable signature to the
Speaker 1: Yes. Yes, Jessica's like, I'm done. I'm not adding removable stickers to this, but it's very cute. Thank you.
Speaker 2: Thank you. And Chris. Um, oh my gosh, no. Uh, okay. So now let's walk through the automatic emails, tagging all of the larger components of this, right? Um, so one thing I'm I'm gonna very quickly show you is um we'll start with automatic emails. This is apart from
Speaker 1: Right. Yeah, um, the holidays.
Speaker 1: Oh my gosh, no. Okay, so now let's walk through the the automatic emails tagging, Oh.
Speaker 1: Uh all of the larger components of this, right? Um, so one thing I'm I'm gonna sort of very quickly show you is we'll start with automatic emails. This is Apart from people, the people tab, this is like the biggest thing on this platform, right? This is the magnum opus. This is why we built this platform: is the ability to send emails automatically based on people's tags, tiers, and and other criteria. So, how do you set this up? Well, I might I'll set up a new automatic email just by clicking on the button. Welcome to SDC membership.
Speaker 2: Well, that has been the biggest thing on this app. This is the MacBook. This is what I built. This platform is easy Um, welcome. you know Uh see Uh.
Speaker 2: Membership. Uh, not gonna describe for now.
Speaker 1: Uh, not gonna have a description for now. And I'm just gonna send it to everyone, but I can choose to send it to people with a specific tag. You know, I'll do it. I'll send it to people with the test tag for now. Yeah, and I can also say that they absolutely must have the one two three four tag, and I don't want them to have the cool tag. The cool tag, yeah, sure. They should not be cool.
Speaker 2: Uh. discussing
Speaker 1: Yeah.
Speaker 2: Mm-hmm. And so, um, in this case, let's say it starts when a member joins. You have a couple of different kinds of triggers, actually. So you can do when a member joins in any way. This is probably the most common trigger that you're going to end up using, where if you want to send an email 11 months after a member joined, the trigger is still when a member joined, and then you send it after a delay of 11 months. You can do a member joins without a referral, a member joins through a referral. Those are separate triggers.
Speaker 1: And so, um, in this case, let's say it starts when a member joins. You have a couple of different kinds of triggers, actually. So you can do when a member joins in any way. This is Mm. probably the most common trigger that you're going to end up using, where if you want to send an email 11 months after a member joined, the trigger is still that a member joined, and then you send it after a delay of 11 months.
Speaker 1: You can do a member joins without a referral, a member joins through a referral. Those are separate triggers. A member, when someone refers someone, so a member refers someone, that's an email. A member's referral joins. So let's say I refer Jesse, and then Jesse joins the platform. If you want to send me a thank you email for like referring Jesse, then that's a trigger that exists and you can set it up if you Like,
Speaker 2: Um, tags, a tag is an actual number, so
Speaker 1: Um, tags, a tag is added to a member. So now let's say I do end up adding um the one two three four tag on someone, then like then they will start receiving these emails. Uh, a set date, if if this is your like monthly update or AGM email, then you can set it on a specific date. And then canceling a member, so like if a member cancels and you want to give them a warning or like give them a goodbye,
Speaker 2: let's I do end up adding Van kérdésed már?
Speaker 2: Warning. Okay.
Speaker 1: I'll check. I think that might be Carolyn, actually. I think it might be Carolyn. Perfect timing, right? How can I hear
Speaker 2: I think that might be
Speaker 5: I think
Speaker 2: Perfect timing. Okay. I
Speaker 1: But I can hear anything So
Speaker 2: S no. Uh.
Speaker 1: Yeah.
Speaker 2: So Um Yes
Speaker 1: I have a question, Gaurav. Yes. Overlisted. So I see here that you could set like a cadence of like weeks, days, months, years. But let's say we want to send an invite to the AGM, and that has nothing to do with when somebody joined. Yes. And like we just want it to go out, like we know that the AGM is on June 18th, so we want an invite to go out on May 18th. Exactly. How do we set that? Because I don't see
Speaker 2: And So. But that's a And then you can do Yes.
Speaker 2: See. And like we just wanted to go out and eat at the beach eventually, so we wanted an invite to go out.
Speaker 2: Me. Exactly.
Speaker 2: How do we So. Execution.
Speaker 1: calendar. Of course. So you-- uh, the starts when would be a set date. Like, the trigger would be a set-- a set date instead of a-- an immediate. Oh, I see. Of a set date. Uh-huh. And then you'd select the calendar based on the calendar when. Oh my gosh. Of course it's there.
Speaker 2: Of course. So the start's when would be a set date. Like the trigger would be a set So I said it. into the calendar when you wanted to say. Oh my gosh. So yeah, excuse me. So that's-- I'm doing.
Speaker 1: Yeah. Hi, Carolyn. Hi, Carol.
Speaker 1: Right. Let me
Speaker 2: Clear the chair. No, like it.
Speaker 1: Here, here. Not white chair. Over, like your boots.
Speaker 1: Yeah. We're all seated on the floor. You're welcome. Wait, try doing it in the dining room.
Speaker 2: Welcome. Wait, shall we?
Speaker 2: Yes. Very good.
Speaker 2: Um, perfect timing. Actually, we're just doing automatic. Do you wanna? Okay, we were just talking through triggers and delays. Do you wanna talk through that? Oh, I'll let your voice
Speaker 1: Oh.
Speaker 1: Oh. Ultra voice it over. Would you like
Speaker 2: Regular. Okay. Let's
Speaker 1: eat something? her?
Speaker 1: Okay. Yeah, I think we're good. The next slide. Yeah. I don't know if you can hear me now.
Speaker 1: Automatic email. Sorry. Yes, little level setting. We're just going through the feature set with everyone else. We're going through the explanation of what everything does um and we just started talking about automatic email. So it's like setting up a
Speaker 2: Just a little bit.
Speaker 1: Did you already give them? Are you doing your homework?
Speaker 2: Yeah, auto context is a
Speaker 1: Yeah, out of context, you can talk to like business situations. Like, what does-- how do you write the email? What is the subject? And as for someone who's never used this feature.
Speaker 2: It's just like Sure. Okay. So you guys already seen the automatic email. Your trackpad doesn't work. Okay. You guys already seen the main automatic email page. You already have a member. Oh, so when do you join?
Speaker 1: Mm. already have a member uh Uh-- Oh, Mm. Suhanya joins. And Gabe. Um, and I guess Gaurav has already showed you like most of the things. Um, we talked about like filling in the subject and email body. Um, we have an email editor for the design, um, where you can you can also insert files, um, you're good enough, yeah.
Speaker 2: Yeah. But not video.
Speaker 2: Ah, file. The file could be a video. There might be storage limit. Um, and then did you talk about like wait for approval and that stuff?
Speaker 1: A file, I think a file could be a video, I believe, but there might be stories in it. Okay.
Speaker 1: Um and then did you talk about like wait for confirmation? No. Okay, so um for like the sending settings, um there's like two choices here. One is wait for
Speaker 2: No. Okay, so for like the sending settings, there's like two checkboxes here. One is wait for approval before sending. So like I think Suhanya you've mentioned like concern with like you know I don't want to send emails and like be unsure of like what's going out. So like if you wanted to have like more layers of security, I guess before like an auto automatic email were to go out, you could have this wait for approval before sending option checked.
Speaker 1: Um, and then emails, I'm like, I'm sure if I was like, so now it's like if you wanted to have more security, I guess, automatic email to go out, um, you could have this wait until the first sending option checked. And then also for the also such unsubscribe members, I think there's some cases you always want emails. Um, I forget you had just an example, but
Speaker 2: And then also for the also sent to unsubscribe members, I think there's some cases where we always want emails to go out. I forget you had a specific example, but If you subscribed, uh, sorry, if you still remember, but you unsubscribed, you still need to receive AGM reminders and things like that. Okay. Yeah, that would be like the exception.
Speaker 1: Right, okay. So yeah, that would be like exception in that case. Um, I guess in terms of logistics for sending, I think maybe we talked about like emails are going out on Tuesdays. Um, we say ten thirty, but it's actually like ten to eleven in the range. It's a little bit depending on when the job runs. What happens when you schedule an email and all my emails to be sent? Each morning we check which emails are
Speaker 2: Pancakes. Um, I guess in terms of logistics for Sunday, I think S We talked about like emails are go daily basis. We say 10:30, but it's actually like 10 to 11 in the range. It's a little bit random depending on when the daily job runs, but essentially pop up when you schedule an email to be sent. Each morning we check which emails are queued for the day, and then we send them out between 10 to 11 window. So that's for the actual execution. Is there anything
Speaker 1: That's good, yeah. That's good.
Speaker 2: Uh Yes. That's perfect. Thanks so much.
Speaker 2: Yeah. Okay, fantastic.
Speaker 1: I think that's fantastic. I'm just gonna add
Speaker 2: Uh. I'm at a at a quick test
Speaker 1: Yeah. adequate tests, Um, hello.
Speaker 2: Um. Hello.
Speaker 2: Um, as an email, I'll ask it.
Speaker 1: His email, ask it to wait before wait for approval before sending, and I will oh, it's like lagging.
Speaker 2: It's a little bit of a process. And There's like Pl-- lives.
Speaker 2: Thank you. That it catches up. There we go. Okay, and I will. It's gonna it's gonna quickly warn me. It says it sends on
Speaker 1: It's gonna quickly warn me. It says it ends on June eighth, twenty twenty. So actually, it probably shouldn't end on June eighth. I like to send when a member joins. Right now, within twenty four hours, publish, publish.
Speaker 2: twenty four, so actually published in July twenty twenty seven. I wanted to send to my members within 24 hours. Publish. Publish.
Speaker 2: There we go. Oh.
Speaker 1: There we go. Oh, I'm still waiting on a lag. Um, there we go. So email is live, and it's going to show you a little banner here that says the email is live, and we don't need to change it, unpublish it, and sending stops until we publish. Cool. This email is now published. We know that a member has recently joined within 24 hours. Although I know that's one that you don't have the test and the one two three four tags yet. So I'm going to do is I'm going to delete those tags.
Speaker 2: Szokó, vagy You get tagged, girl.
Speaker 1: You get eggs, girl.
Speaker 2: Yes.
Speaker 1: Yeah. And Uh,
Speaker 2: Hi, Gaurav. Okay.
Speaker 1: Are we having My tag? There's one, two, three, four. There you go, yeah. Four in touch tag. But not cool.
Speaker 2: There you go. Yeah, as one two three four in test tag. But not wo-- No. But not cool. You can, and now if I go to Outbox, you'll notice that there is an
Speaker 1: the Okay. Yeah, but not cool. So that you can so that and now if I go to Outbox, you'll notice that there's an email for you that's waiting for a review right here.
Speaker 2: Right here. There we go. This is
Speaker 1: Oh. There we go. Okay, I was sorry, I'm also
Speaker 2: S- Great. Awesome.
Speaker 2: Right. Oh, no,
Speaker 1: trying to write an email. Oh, no, you're good. I'm trying to create an email and just testing to make sure that I understand. So I created a title. I said who I wanted to go to, who to exclude, who to include, when I wanted to send on a set date. I wanted to go out on September 15th next year. And when I go to-- and I even dropped like an image into it,
Speaker 2: Good. Oh. created an email and just testing to make sure that I understand. I created an email, I put who I want to go to, who I want to include, when I want it to send out the date. I want it to go out on September 15th next year. And when I go to put an image into it, but when I go to preview, I don't see the image. Is that intentional? I think yeah, preview might
Speaker 1: Yeah. might- might be a little bit broken there.
Speaker 2: Mm.
Speaker 1: Okay, I'm gonna hit publish.
Speaker 2: That's still a charge. Email is live. And then Gaurav, what? You sent me? Oh no, no, he would have received the email. Yeah, you'll probably receive it tomorrow morning. Okay.
Speaker 1: Email is live and read only. Okay.
Speaker 1: And then Gaurav, what did you want me to check? You sent me oh, no, no, You would never see email yet. You'd probably see it tomorrow morning.
Speaker 1: Okay.
Speaker 2: Um, okay. Sending, they must have the hashtag in the widget.
Speaker 2: Yeah. Mm.
Speaker 2: Yeah. unpublished edited. Okay, but I see people pressuring and for my
Speaker 1: Okay, but I see the email that I just created in the automatic emails page.
Speaker 4: Yep.
Speaker 2: Which
Speaker 4: Perfect.
Speaker 2: Let's
Speaker 1: It's
Speaker 2: Is it because when it like break apart? Uh, in the bottom?
Speaker 1: Is it because we didn't like preview it? Uh, like at the bottom there was like a preview spot?
Speaker 2: You don't have to preview it.
Speaker 1: You don't have to preview it always. You can always publish it if you put. I'm looking at the outbox as well and notice that there's like a there's a community survey link that I set up before this meeting today that's gonna go out to Suhanya tomorrow because she just joined and the trigger was when member joins.
Speaker 2: Yes.
Speaker 2: There we go.
Speaker 1: There we go. Um, is it sharing? Is it? Oh, yeah, my screen is supposed to be sharing. Let me just
Speaker 2: Oh yeah, my screen is supposed to be sharing. I think there's a lot of like
Speaker 1: LA.
Speaker 2: It's working on my
Speaker 1: Me. Oh.
Speaker 1: Or It's working on my-- like I'm in the meeting. Yeah, and
Speaker 2: Yeah. Um, meeting.
Speaker 2: Mm. Yeah, and you're able to see that.
Speaker 1: Oh Oh, it's me. I
Speaker 2: There we go.
Speaker 1: Yeah. Oh, there you go. I'm the problem. It's Oh.
Speaker 1: Yeah. Yeah.
Speaker 1: Yeah. any
Speaker 2: if Right.
Speaker 1: And if I go into the outbox now and I approve it, is that the final stuff that's needed for that email to go through? Exactly.
Speaker 2: Yeah. mm. But Exactly. And so when we set up
Speaker 1: And so if we set up like a with this system, we could set up that like anytime someone becomes a member, an email sent to them the next day. Is that if that's a thing, is there a place like like maybe six months down the road, I'm like I want to tweak that email that's going out every day? Um, I like where is it just will I just go in the outbox and it would just be stored here?
Speaker 2: Right. Which system are we using?
Speaker 2: Right. Yeah.
Speaker 2: Mm. someone becomes a member and emails it the next day. Yep. Is that Mm.
Speaker 2: Yeah. Mm. that you can Mm.
Speaker 2: Have a good day. Right.
Speaker 2: So Oh. Yeah.
Speaker 2: Mm. Uh Uh is this Yeah.
Speaker 1: If you want to tweak the specific email that's going out to Suhanya, for example, then you can tweak it in the outbox. If you want to see any future email that goes out when a member joins, if you want to tweak that, then just go to the automatic emails page. This automatic emails is like the template. So if you want to edit the template directly, you can always go there, unpublish the email so sending will stop while you're editing, finish editing, and publish.
Speaker 2: Mm.
Speaker 1: Um The recommendation is that typically if you are unpublishing an automatic email, like finish editing it in the same session and publish it. Don't keep it unpublished for long.
Speaker 1: Yeah, 'cause I just worry that we'll, like, we'll create a bunch of automatic emails and then forget about them and then end up starting new emails and we're like, like, I just want to make sure we're keeping track of our all the automatic emails we've programmed into this
Speaker 2: Mm. Make sure Right.
Speaker 2: Do you know? Of course, which is why you have this this page and the way it's organized.
Speaker 2: How many PowerPoint I have to import just to share at 3 AM? So many.
Speaker 1: You know how many PowerPoints I have in my inbox to send to Sarah at three AM? So many.
Speaker 2: I think the
Speaker 1: I think the the what you were proposing of like going into the system every week and checking the notifications is a way for us to make sure that we don't lose track of automatic emails, 'cause if it's if it's like been scheduled to go out, Yeah. whatever's scheduled to go out in the next 30 days will show up in the inbox or in notifications, so that it alerts us in case we forget, and we could be like, oh no, this email that was an invitation to an AGM
Speaker 2: and checking situations, the way that we can all lose track. Automatically Yeah.
Speaker 2: It's integrated with Integraph Cloud. Whenever it schedules the next thirty days, it should pop up an inbox for your notification. So that
Speaker 4: itself.
Speaker 2: forget, it could be like, oh no, that was an invitation to ADHD. Well, like it-
Speaker 1: Like an eight,
Speaker 2: Yeah.
Speaker 1: Yeah, March,
Speaker 2: in March, like, for example, in March, my birthday invitation will be, 'cause it's a annual thing.
Speaker 1: Yeah. Like, for example, in March, Mm-hmm.
Speaker 1: My birthday invitation goes out, two years, Uh-huh. Uh.
Speaker 1: Yeah. But it's a annual thing.
Speaker 2: Okay, all right.
Speaker 1: Are you going to invite all SDC members to this? Hold the numbers.
Speaker 2: Both, only those two. Your friends.
Speaker 1: Both? Only the ones that are cool. Yeah, only the ones that are Char's friends.
Speaker 2: Yeah. personal like
Speaker 1: Turn this into a personal, like,
Speaker 2: Right.
Speaker 1: Uh Oh. triangular Charge tags.
Speaker 2: Charles Page. Like that. I I was so sorry. gave it if you're on the stand, everybody else, particularly the other people who actively
Speaker 1: Like then Mm. Uh Gave it if you're on my list again. Everybody else, once again, these are people who are actively paying membership Yeah. for the SDC. Yeah.
Speaker 2: Yeah. Membership. Yeah. Yeah.
Speaker 2: Sure knows that.
Speaker 1: Sure knows that.
Speaker 2: Yeah
Speaker 1: Yeah, go ahead. To address your concern, David, about forgetting about possibly forgetting about the automatic emails in the outbox, if you click this one, you're always you're gonna see all the other emails that are sent to you within the previous days.
Speaker 2: Yeah. Yeah.
Speaker 2: Yeah. Yeah.
Speaker 2: Oh, next thirty days to them Okay that's what they're gonna
Speaker 1: Okay, that's what they're gonna say.
Speaker 2: Exactly.
Speaker 1: Exactly. You'll kind of have a sense of, oh, this member is probably getting like five emails in the next two days. Like, that's probably not a good idea. Um, for example. Um, but yeah, automatic emails is organized so that you can see it by the member journey. So you see like when someone joins, after immediately when they join, what do they see? After three months, what do they see? If you have them all set up that way, um, it'll be organized in a in a way that you can kind of see the entire member journey, and you're making sure that there's not like duplicate emails.
Speaker 2: Okay. Um, and so you'll you'll kind of have a sense of, oh, this member is probably getting like five emails Is it color coded?
Speaker 1: color code it for staff.
Speaker 2: The tags are, yes. You can color code the tags for stuff.
Speaker 2: Like, I love orange. I like orange.
Speaker 1: Like, that's good. I have orange, I like orange. I don't know for the whole set, it would be everyone.
Speaker 2: I say anyone who gets
Speaker 1: No, I say anyone who gets the Shah tag, so we can create a tag, yeah, it's called the Shah's friend tag, and it can be orange. I'm making
Speaker 2: Okay.
Speaker 2: I'm not gonna get to you. First round.
Speaker 1: cheer, our friend.
Speaker 2: So Yeah.
Speaker 1: Yeah. Yeah, one of the perks. It's not the after tax. No, you're only getting $50. Yeah, no, 100,
Speaker 2: Y- Yeah. Okay. the After No, you only get Right.
Speaker 2: Right. Yeah.
Speaker 2: Yeah. Oh.
Speaker 2: Van
Speaker 1: Um Mm. Thousand dollars if you have that.
Speaker 2: Oh. There you go.
Speaker 1: Yeah. There you go.
Speaker 1: And then what are the drafts in the automatic emails? Are those things that someone started but then they didn't publish it? They weren't sure? Okay.
Speaker 1: There you have it. Um, anything in draft, if you delete it, it's gone. Uh, if anything you delete in publish, we assume if if an email has gone out from there, it might be an important thing that you might want to look back on later, and so it just goes to the trash. So you're able to look at it. Um, if you want to kind of maybe build another similar
Speaker 2: couple years.
Speaker 1: You know, in a couple years, it's gonna be Javen sitting at the table across from people who are smart with this.
Speaker 2: He's smart. like this. Great. Happy years.
Speaker 1: Great, David. In a couple years, David, you're almost there.
Speaker 2: Oh, both.
Speaker 1: Yeah. Um,
Speaker 2: Yeah. Um.
Speaker 1: Mm.
Speaker 2: There's. for hours.
Speaker 1: Like, and then you stand in line for hours and you pay millions of dollars.
Speaker 2: Yeah. Wait.
Speaker 2: Yeah. dollars. Um. So yeah, you know the automatic email inbox. That's how you set all of these things. And so and it will like get you set up with like sending setting up an automatic email, which you did just now. How did that feel? Was it were you able to set it up okay?
Speaker 2: Okay. Yeah, it would.
Speaker 1: Yeah, it was great. Fantastic. It was like,
Speaker 2: Just, also, Isabelle.
Speaker 1: Very intuitive.
Speaker 2: Oh, we don't
Speaker 1: uh, Yeah. Yeah.
Speaker 1: Twitter, that's um now you have and now you have the tags as well, and you can always create a new tag. So for example, if I want to create something for staff,
Speaker 2: Well, I was
Speaker 1: So I have a question. Yeah.
Speaker 2: Okay. to start to enter. Is it-- is it where I-- what? So, you know the model thingy? You know, like, so you guys do this part, the students doing that part. Hmm, that was
Speaker 1: S-- Okay. So start to answer it. Is it-- 'cause this is where I'm-- I'm just just one question. So you know the photo thing we did with your students?
Speaker 1: Yeah. Oh.
Speaker 1: Is it so these guys doing this part is is that like like the students doing that part or? Mm.
Speaker 1: Mm. Mm.
Speaker 1: That was a research project. It was coursework.
Speaker 1: That was coursework and like, so that was specifically for that. This is a volunteer position that they're doing to go there for
Speaker 2: And like that was-- that was-- position of it was like--
Speaker 1: Mm-hmm. Yeah.
Speaker 1: Yeah. So, tell me more.
Speaker 2: And this is a
Speaker 1: No, this is essentially volunteer
Speaker 2: Okay. Mhm.
Speaker 1: Guys are doing this for fun? Yeah. For the experience.
Speaker 2: Hi. This will be.
Speaker 1: Yeah Oh. This will be Um.
Speaker 1: And then they build the website too on top of it.
Speaker 2: Nothing. No.
Speaker 1: Right. Uh, Uh, Yeah. that's different. Nope, we need you.
Speaker 2: Oh. mm. Yeah.
Speaker 2: Right. Because you're so young, you have, like, lives that you can find.
Speaker 1: Yeah. You can eat it all you like too, but you guys are so young, you have like lives, like you have fun. She said, "Don't eat when like it." for jobs and like often times you need a portfolio of
Speaker 2: like on your portfolio, what different projects that you've worked on, this is a competitive thing to have, if they've worked with all these nonprofits.
Speaker 1: project that you've worked on, and this is a me. competitive thing to have to say we've worked with all these nonprofits to Yes, do I'm not saying it's a
Speaker 2: Yes, És én is azt One thing. What?
Speaker 1: bad thing. No, I'm saying that's the bad But cue for one, like, wow, I'm so I- I mean, I was impressed before, but now I'm super, like, wealthy.
Speaker 2: Yeah. Super fun, like, wow! What those-- I mean, what is super, but not super, like, long, beautiful, and, like, wow!
Speaker 1: prayer. And wow,
Speaker 2: you
Speaker 1: Thank you.
Speaker 2: Uh Right. Yeah. five
Speaker 1: That's incredible. Oh, I wish my kids were smart as you. None of them are as smart as you. That's smart. Oh, god. Maybe one, but not all of them.
Speaker 2: Uh. Sorry, we Yep.
Speaker 2: Or if you did my little research about Oh god. Me and Gaurav, we were just teenagers. We're both 16, 17. It was before we were 18. The queue opened up.
Speaker 1: What? Yeah.
Speaker 1: That's very true. They're not seniors. No, they're not seniors. She is a senior. She is my smart one. The other two, oh, good luck. Oh, good luck. I'm glad I picked the middle one. I'm glad I picked the one who graduated.
Speaker 2: Mm. No, no, no, no, no, no, no, no, no, no. mm.
Speaker 2: Oh my God. Oh.
Speaker 1: Uh-huh. Oh, yeah.
Speaker 1: Yeah. It's a college school. Oh.
Speaker 2: That's hilarious. Um,
Speaker 1: That's hilarious. Oh, yeah. Wow, your parents must be so-- I know your-- I know their parents are so proud I know. of you. Right? I know. Wow, I really wonder if you're sending messages to your parents about that. Yeah, like it's such a report card. That would be really like
Speaker 2: Well, you-- I know, right? Wow.
Speaker 2: Why? Yeah.
Speaker 2: Yeah. Oh.
Speaker 2: Yeah. Um.
Speaker 1: 80. I actually bought the list for the board numbers from Rachel. Yeah.
Speaker 2: Yeah, Actually got the letter from the board member, the creator. Yeah. tu vas avoir la même.
Speaker 1: I do have a left
Speaker 2: I shall as
Speaker 1: But Everybody? I shared it, I shared it
Speaker 2: That's like
Speaker 1: Yeah. Slack, yeah.
Speaker 2: Yes. Yeah.
Speaker 1: Uh Yes, good. Oh, god. Because she was speechless. I think the board could not believe I am, that I never am.
Speaker 2: Yeah. Oh, God.
Speaker 2: Yeah. Speechless. I think the board Hey, hey!
Speaker 2: Yeah. Oh, no.
Speaker 2: Oh.
Speaker 1: know. Well, finding out in waves, so you get to experience
Speaker 2: So You can take a class. Yeah.
Speaker 1: They have to make like reaction over and over and over.
Speaker 2: Over, over.
Speaker 1: Right. Yeah. I am never speechless, and you-- I'm like, "What the hell, guys?" Like, "Whoa." So I'm actually a little emotional about it, like, "Wow." Yeah, we're pretty amazing. It's crazy, yeah.
Speaker 2: Yeah. So glad. I love you.
Speaker 2: Wow. Mm.
Speaker 2: Really, really good. I'm so glad.
Speaker 1: Good job. Uh.
Speaker 1: The video just showed up.
Speaker 2: Oh.
Speaker 1: Yeah.
Speaker 2: Yeah.
Speaker 1: But Yeah. Yeah. mm.
Speaker 1: Hey. Different types of intelligence.
Speaker 2: Hát. Csúnya.
Speaker 2: Yeah.
Speaker 1: No. That's true. And it always will always-- Right?
Speaker 2: Yeah, okay. to And the colors were almost
Speaker 1: Thanks, we're almost done with this too. Um, but yes, okay, a few last things. Payments. For example, Sonia, you just joined, and your payment will get recorded on the payments app under transactions. Uh, so you can see all the obviously going to get the level of service that Justin's going to get. Oh,
Speaker 2: Oh yeah, of
Speaker 1: Um
Speaker 2: Yeah. That's it.
Speaker 2: Message.
Speaker 1: No, but They were, that's easy they were.
Speaker 2: Yeah.
Speaker 1: Yeah, I think it doesn't matter. Would you Justin, how would you Justin sponsor?
Speaker 2: It's this normal, yeah. Just in time to lose the year from two thousand. Yeah, you can always download this as a spreadsheet and send it to finance if they ever want to do kind of different kinds of analysis on it. The the raw data.
Speaker 1: Justin had lose this year. Wow, Justin. Yeah.
Speaker 1: Uh, you can always download this as a spreadsheet and send it to finance if they ever want to do kind of different kinds of analysis on it. Um, Um. the raw data is there.
Speaker 2: Right.
Speaker 1: Yeah. The overview tab will show you how much is raised this month, active members, I think gifted memberships, the PR just has not been merged in yet. So
Speaker 2: happen which Yeah. So, like, the-- we hit our li--
Speaker 1: Like we hit our we hit our limit on deployment. Actually,
Speaker 2: Actually.
Speaker 1: Yeah.
Speaker 2: Yeah. How do
Speaker 1: Wait, how long? We have a hundred deployments to make in a day. We've hit that. We literally cannot make any more deployments for the rest of the day.
Speaker 2: you know hundred of places to make the day, we've hit that. Pleasantly annoying.
Speaker 2: Any Uh-- What is that? Today. I'm sorry, are we
Speaker 1: Yeah. Today Isabelle, yeah, we can't change the Um from rest of the day.
Speaker 1: So-- Oh my god. It's so funny. That's what we were talking about when when we walked in: is like this entire semester we pushed like PRs are like code changes basically. We like think of them as features. Pushed a hundred different things. And then within the span of last night to today, we pushed 50. Yeah. Oh my, did all of you sleep? Like Jesse, Carolina, I think we're up until like at least four, maybe later. Don't worry about it.
Speaker 2: Like Jesse, Phil, and I, I think we were up until like at least four, maybe later. It's so funny. I I slept. It was it was a good thing though that I didn't sleep that much because I woke up and I was still like collecting alerts.
Speaker 1: It's so funny. I I slept. It was it was a good thing though that I didn't sleep that much because I woke up and I was still like awake and alert. The stress of this hangover was still in my mind. I was like, I know I was for my interview.
Speaker 2: Like I just stress out. So Right.
Speaker 2: So like, you know what, it was perfect for my interview. through like the integration channel, and I was like, they were up at four.
Speaker 1: I was looking through like the integrations panel and I was like they were offset for
Speaker 2: Yeah. Yeah. Oh my gosh. Um, no, but
Speaker 1: Yeah. Yeah Yeah Yeah, oh my gosh. Um, no.
Speaker 2: Oké, mondj el egy kicsit a mai--
Speaker 1: will come in handy when you're my age because then you have people like Sarah be like, "Why did you send me email at 3 o'clock?" I'm still awake, yo.
Speaker 2: we should sit down for therapy like we should email people. Post the video.
Speaker 1: That's so funny. Um, but yeah, we've been to the payments dashboard before as well. Uh, again, payments related information shows up. If there's any charts that that you would like on the payments dashboard but aren't there, you can always download the spreadsheet and open Excel. Uh, community survey is the intake form that we talked about, and you see the data here. Sign up source links. Uh, just click on create a link whenever you are going to a new place, for example. So if you go to the last, it's it's called source, say sign up links, click on create a link. Let's say that I want to put a link on the SDC website, right? Like on the on the main website, you want to link to the join page. I'm just going to call it website, create link, and now I get a link that I can copy and put on the website. That way, anyone who joins from the website, I'll know how many people clicked on the link and how many people joined from that. And you get a conversion conversion rate.
Speaker 1: Um, super simple. Admins, you can always invite an admin, you can remove an admin too. Um, so Suhanya, whenever you're you're good with this platform, you can kick us all out. Um, and um, if you are the last admin in this platform, you cannot leave until you add someone else. Settings,
Speaker 2: You can always like an admin remove an admin too. Um, so whenever you're good with this platform, you can kick us all out. Um, and um, if you are the last admin in this platform, you cannot leave. I tell you, adults. Settings. Okay, settings is primarily a lot of notifications that you will get by emails. So in this case, you might notice that there's like outbox alerts, for example. There's email that is waiting for you to
Speaker 1: Okay, settings is primarily a lot of the notifications that you want to get by emails. So in this case, you might notice that there's like outbox alerts, for example. If there's an email that is waiting for your review, we'll send you an email alert if you put in your email address there. So you have to be an admin and then add your email address there. Suhanya, we talked about, for example, finance receiving payment alerts if the card declines or if a payment was received, things like that.
Speaker 1: Uh, so just add in your emails whenever for whatever.
Speaker 2: For whatever.
Speaker 1: on how many emails can be added on here?
Speaker 2: I would
Speaker 1: I would assume that your step size is like not that big, so it wouldn't hit. Yeah. As long as it's not something absurd like a hundred emails, it could work.
Speaker 2: your staff size S-- Mm.
Speaker 2: I've sent like a hundred emails, like Right. Um, then there's the email footer. So, like, what would you have in your? What would you want every single email? You always have to have the three buttons: unsubscribe, refer a friend, or cancel membership. Refer a friend
Speaker 1: No.
Speaker 2: those features.
Speaker 1: in the email always, and you can always change this the text part of this. So, um, you know, if you ever want to sort of add more information, you can always do that. Um, and then just your name on your pla-- on the account as an admin, you can edit. Your email you cannot edit, unfortunately. Uh, we have dark mode for any of those who prefer. Um, developer mode you can safely ignore that, and you can, if you want, you can do it here.
Speaker 2: Right.
Speaker 2: Mm. Mm. we Your company So that is that is the platform.
Speaker 1: So that is Incredible. that is the platform. Um,
Speaker 2: Yep.
Speaker 1: Incredible. Thank you. I mean, I'm not gonna lie, I didn't understand half of what you said, but how the fuck Oh no. you use computers, and I kind of got it, so I'm good.
Speaker 2: Thank you. Oh.
Speaker 2: I didn't. I didn't. I didn't.
Speaker 2: Oh no. Yes, I have it.
Speaker 1: I have a question. Yes, yes, please. I- I tried to add something in the footer. I just added our charitable number, Nice. but I don't see a save button. I only see a delete button at the bottom.
Speaker 2: Yes. Mm.
Speaker 2: Yes, true. Oh.
Speaker 2: I type in the footer, I just type in the full number, Right. but I don't see it on the easy to see button at the bottom. It auto-- Oh, it does. And it says you
Speaker 1: I think the water is safe. It auto saves. Oh, it is-- that's- that's-- And it says you have unsafe changes, save for all admins. Yeah, that- that's nothing. That's the one? That's the one. Okay, got it. Yeah. Every email from SCC now ends with a new footer, including ones waiting to be seen. Oh, you emails sponsor. This is-- It's on me. They built-- it's like you thought through every
Speaker 2: Same agency for all of them. Yes, that's- that's- that's what it is. That's-- Okay, got it. Yeah.
Speaker 2: Everything you see now ends with butter. Oh, so Was looking at True. There we go. I'm looking at the outbox and I see the charitable tax, charitable number that you just added.
Speaker 2: Well, if you look for, like, if, like, can we go back? Of course. Let's do it again. So,
Speaker 1: O Credential number Perfect. the same. Ah sign link.
Speaker 1: Oh. like, if, like-- can we go back to payments for just a minute? especially if you don't mind. thought until you came you came over and like let in, So under payments, if someone chooses the option-- ooh, when I signed up as a member, I did not see the option to do a top-up. Gifted memberships again cannot deploy. Oh, that's the thing that you were saying, you can't deploy.
Speaker 2: Mm. Under Mm.
Speaker 2: Then if someone chooses the option
Speaker 4: Yeah.
Speaker 2: Ooh, what Uh Gifted memberships again. Not the Yeah.
Speaker 2: Yes. Okay.
Speaker 1: Yeah today. By tonight at twelve o' one AM Okay, so I might cancel my membership and then I- I'll try doing it again. Sure. Okay, perfect. Aw. Perfect. Here we go.
Speaker 2: Yeah. So I might-- my memory No.
Speaker 2: Mm. Mm.
Speaker 2: Uh, Mm. Uh do it again. Sure. Okay. her Thanks. Oh, it's There you go. Yeah, tomorrow at ten thirty you'll receive an email which will contain the council membership link in the footer and you can go through that flow as well. Okay.
Speaker 1: But Okay. Mm.
Speaker 1: Okay.
Speaker 2: Yes.
Speaker 1: Mm. Okay.
Speaker 1: Yes. Perfect. Will there be a sad face on the name tag? What is it? When you cancel, when you cancel,
Speaker 2: Yeah. There we go.
Speaker 2: Okay. What does it say? When you cancel a language
Speaker 1: Can you cancel? Oh, it thanks you instead. It says like, oh, you've Oh, been that nice. a-- you've been a member for like this long, like, thank you, like, Can you be like 44 hours? 24 hours. orders.
Speaker 2: Yeah.
Speaker 1: Yeah. Um Yeah.
Speaker 1: Yeah I love all of the touches. There you go.
Speaker 2: all It's up to Yeah. There you go. And so yeah, that's the platform. Uh, we can stick around if you want to play around with the platform a little bit more for, or just you know, I'll give you the rest to play around with the
Speaker 1: Uh It's Let's talk.
Speaker 2: Platform Nintendo email afterwards. So But let's see if you see if there's any. Yeah, that's it. Thank you so much. This is such
Speaker 1: that's the official-- the official like Yeah. That's it. Thank you so much.
Speaker 1: Amazing. This is such a wonderful partnership. We had such a good time building this product for you guys. And yeah, it was a lot of fun. I'm glad. And thank you, Suhanya, for always being such a such a responsive client. Like you were there and you were helpful. Oh my gosh. And it was it was so awesome.
Speaker 2: Right.
Speaker 1: Uh, no, thank you. I feel like you as a team have been so incredibly professional and patient, and what you've built is not at all what we started off thinking.
Speaker 4: building you were going to build, and I think what we wanted you to build originally was the the L D product that we very quickly realized was not even going to be useful for the people that we were going to build it for. The the one of the biggest things that I noticed early on was like you just rolled with it. Like there is no like making us wrong or being like, oh, that's going to mean that we need to go back and rethink the scope. Like you just helped us think through like what would make sense for the challenges that we have, and this was not at all even on our radar. Like thinking about like having a tool like this,
Speaker 4: the thought that you could build it from scratch. Like, we just thought we'd have to pay money for it. We're never going to be able to afford it, and so we just have to figure out how to become really efficient with our Google spreadsheets and sort of have a custom CRM built.
Speaker 4: Is Okay.
Speaker 2: Correct.
Speaker 4: Crazy, it is crazy, and all of the things that you have thought through, because this didn't come from us. We didn't even know what to ask for, so so much of this came from you researching. other CRMs and listening to us talk about our processes Holy and talk and trying to figure out what would be helpful for us, which is, I think, also why we're reacting the way. When you like unveil something, every feature that you've unveiled, we're just like, oh, we we didn't think about that, but that's really, really nice. Or we don't do it like that right now, but that would be really cool. Or every little thing that you were like, would we be able to do this? They're like, yeah, already done.
Speaker 4: Already done, already done, and that didn't come from us asking for it, David. That just came from them.
Speaker 2: know, intruding. Yeah.
Speaker 2: Mm.
Speaker 4: Yeah. A lot of research, a lot of research. Yeah, you're not doing it, but yeah, no, thank you. That's okay. Thank you. This is this is incredible. I feel like we've said a lot about the impact that it's going to have for us,
Speaker 2: I'm very curi
Speaker 4: When you say that you enjoyed working on this,
Speaker 2: S
Speaker 4: S
Speaker 2: It's 'cause they're young
Speaker 4: Really Is that-- is that what it is? What- what- what did you enjoy about working on this project?
Speaker 6: I think
Speaker 4: Because it would be helpful for us to know. We work with nonprofits and other grassroots groups all the time. We know that there's opportunities for people to come and pitch projects to UW Blueprint. So we're also always listening for opportunities for people to collaborate with you. So yeah, tell us what was enjoyable or what you what yeah, what made it fun.
Speaker 6: I think the big thing was just that we kind of knew each other before, but some of us like we were basically friends going into this. And this is also the last terms of these two specifically. So this is like their like you know final way Uh, find a little fun thing to do, and then us is like our final thing that we can do with them. So, I think there was that, but also like the platform itself. It's like there was a lot of like it started off as something there, but there's a lot of things we expand into it. And I think that was the initial pitch that he gave to, well, at least to me. Maybe gave something similar to the other people, but that was really what like got me into it because there's a lot of different pathways we can take it, and so there's a lot of things we can think more about it.
Speaker 6: I think that's what made it more fun than just like straight line. We know what we're gonna do. We can build it in like two days.
Speaker 2: Uh-huh.
Speaker 6: So this is fun.
Speaker 3: I think for me, it was like about the learning aspect of it as well, because like before this, there's like some tools I haven't like really used or before this projects, but like like the AI tools like Claude, which helps you like build it out on the like code. Like I usually don't touch code, so I think like learning how to do that allowed me to like expand
Speaker 2: Mm.
Speaker 3: Like, actually, be more creative, like the stuff with like the card membership thing, like that wouldn't have been possible if I didn't have that tool. So I think just doing those kind of things and like, like expanding the scope of what I do, it just I feel like I learned a lot about it. So, yeah. Built some new skills. Yeah.
Speaker 5: Yeah, I think something similar to Justin as well. Like before, when I designed stuff, I was just like clicking and dragging rectangles on a separate platform and then like giving it to someone else to make. But yeah, doing this with like doing this directly on code is interesting. And also, I think the part that makes it that separates it from a project from being fun to like really fun is having a not fun phase of a lot of the I- I like it's like I think that part of like oh we don't really know like we're not really set on anything we're not sure like what we're working on where this is going to go and like feeling lost in that I think makes when we are able to make a decision that we are confident will work I think that part I think that's like extra satisfying if we have like the initial phase of being a little lost yeah
Speaker 4: Mhm. So were you all already involved during that phase when we thought we were we wanted to build something else? Yeah. Yeah, we were like trying
Speaker 5: to make stuff that would apply to like would the would most broadly apply to like whatever we end up doing. It's like, oh, whatever we end up doing, we're going to need like login authentication and like
Speaker 2: It's
Speaker 5: some of these So we're just making like bits of those things and hoping they apply.
Speaker 4: Without like having a vision of what the final thing was going to be. So just for the team's sake, I'll I'll tell you that the first thing that we asked for was a website. And the response from UW Blueprint was kind of what you were saying earlier: is it's it's like it's too it's too easy. It's something that could be done in like a matter of days. Like we want to work on something for months, and so no, the answer to the website was no.
Speaker 4: And then the next thing that we pitched was, can you create like, ah, like the Volunteer Action Center's portal where if someone wants to volunteer, they can go look up nonprofits and see what volunteer opportunities they have? Can we create a version of that for our grassroots groups and for mutual aid? So if like Fightback needs donations, they can post it and someone who has donations to give can go and find it. Or if Wodi needs someone to help with their breakfast program, they can ask for it and someone who's interested in the breakfast program could find it. And again, as we were talking about it, Ritika came back as the person who's closest to the Civic Cup partners and she was like, I don't even think they would use that. I don't think they need that. I don't think they have time to post that.
Speaker 4: And we were like, oh, like we were about to go down a path that seemed really exciting and meaningful. And she was like, yeah, nobody wants that. And so then we had to figure it out again. And I remember you saying, like, the team is really struggling to kind of understand what would be useful to SDC. And then when you came back and were like, maybe we could build this instead to help automate the experience with your members, um it all kind of clicked and became very exciting. And then we didn't know, and then at that point we didn't have a vision of what it was going to look like. So every week that you came and revealed what you had built, it was very exciting for us. So exciting. Very, very exciting.
Speaker 2: I think Major showed it to Gaurav for working through all the product changes. I feel like there was like a period of time where he was and Uh But Because on the desk I'm like, oh, like nothing's really happening on the product side. We don't have to do anything. We're just Yeah, smashing some bugs. And then Gaurav's like, what's happening?
Speaker 2: Yeah. So Yeah, yeah, huge if it hasn't been said already, huge props to Gaurav for working through all the the changes. And sorry, No, no. Oh.
Speaker 4: Yeah. Probably
Speaker 2: Oh, no, that's it's my job to to work through the ambiguity. Like, this is what you're saying.
Speaker 2: It's not if your phone's in you, you're blind.
Speaker 6: We got paid one dollar. Well, technically
Speaker 2: and then Um, you get to keep that in
Speaker 4: I know, they're getting paid in samosas. They're getting paid in samosas and
Speaker 2: All your friends, I have like-- I have like-- I think I have like 20 bucks in my-- in my cold. Yeah. No kidding. We'll bring-- we'll bring Give us half Chipotle. Half off Chipotle. Yeah. like, but-- but you also think functionally too, like, then if you are interested in working with nonprofits, like, for a job like maybe in the future and stuff, like, this is a pretty realistic, like, Mhm. case of what it would be like, 'cause, like, community Yeah. partners aren't gonna always know exactly what they need Yeah. or what, like, in, like, that process, and so, like, that's actually, if we can work here and be able to get through all of that, like, We don't we're have golden money. for, like, Exactly, the long we don't term, have money. so--
Speaker 2: You know what's kind of crazy? This was like not nearly as bad as my job last term in terms of ambiguity. Like I think I was going through it in the sense that there was a lot of research to muddle through and like try to figure out what needed to happen. But this was, it was so smooth coming to you with the prototype and you were like, okay, yeah, this makes sense to me. This makes sense to us. These are the features that we want. These are the features that we don't want. Let's rank them. It was done. Like it was,
Speaker 2: Within within like a meeting and a half, we had a plan of what we were going to build once we settled on the memberships problem. And so I will say that I think it was it was a very productive partnership. Where like I think you're I'm I'm so appreciative that you were willing to like cut scope in certain places, you were willing to kind of go with our recommendations on certain things. Or like, oh, we cannot build this, but here's this instead that we could take a smaller thing that we can build instead. You were very happy with that still. So again, much appreciated. It was a very good partnership.
Speaker 4: Whatever. I feel like that's part of the ethos here at SDC, where we start with big visions and then we're just like, what can we actually do? Yeah. What can we actually do that's not gonna burn everybody out Yeah. and kill all of us in the process?
Speaker 2: Exact--
Speaker 4: Be
Speaker 2: Mm.
Speaker 4: and still have some kind of impact. By your Friday. Yeah, I, yeah, I think that like to Sarah's point around like there's like we don't have the funding, so then we have like ideas of what we want, and then we often like I find nonprofits end up even when that's as small as ours, we end up siloed.
Speaker 2: Mm.
Speaker 4: Right? And so then you you have this idea of like you think you understand what a coworker does in their program area and what's way to be helpful, and then you bring that coworker into the conversation and they're just like, no, that's that's not at all what I meant, or that's not at all what we need. Like what she was actually really excited about, Ritika, who you met in some of the early conversations, is the idea that we get to add tags. And so although we created the CRM for the purpose of stewarding like SDC's paying members, there's a whole other group of members within
Speaker 4: that particular program called Civic Hub members, and they have different benefits and they have different processes. But the fact that you can tag them means that we could pull all of them into here. And emails that she currently sends manually, but that need to go out on like a certain schedule, can also get added into here, right? Because there's no limit on how many people we can add. There's no limit on how many automatic emails we can create. And then David wants to add prospective members into here. Already did.
Speaker 4: Yeah.
Speaker 2: Yeah, that was me.
Speaker 4: There? No.
Speaker 2: the
Speaker 4: And
Speaker 2: Get it?
Speaker 4: Well,
Speaker 2: Yes. I already uploaded my spreadsheet.
Speaker 2: Yeah. Oh, you did already?
Speaker 2: no, Oh my god. Mm-hmm. I created Takeo.
Speaker 4: Nice. There's Prospective. My colleague who's sitting outside, Heather, who works in with our Festival of Neighborhoods program, they do, it's mostly a seasonal program, but entire neighborhood associations can participate in that. And she was like, can we add a tag for them so that emails that need to go to them can go in here? Right? Because capacity, capacity is a real issue.
Speaker 4: And um, it can get in the way of our ability, like, engage people. It could mean that months will go by where people don't hear from us at all simply because, like, our energies become redirected to something else. So the fact that all of this will happen in the background and that we could just write it, and then at least every three months, every four months, they'll get an email and they'll get an update from us is Beautiful. To know that that's going to happen and it doesn't rest on any of our capacities,
Speaker 2: mm.
Speaker 4: Thank you.
Speaker 2: Uh. I'm so glad. Great. Okay. Um, final logistics, I guess. Um, you have until whenever you go back to like Sri Lanka, take your time, please, like play around with the Yeah, I know you're leaving and there maybe you would be here for the Christmas party. I will absolutely be here. Okay, okay.
Speaker 2: I'm here until the 10th. Okay. Uh, sounds like we have about a week, um, where you have time to play around with the platform. Take your time, uh, go through it. If something doesn't make sense, there's the documentation tab, but also like feel free to text me, call me, whatever. Um, and I'm happy to answer questions. If uh, once you start setting up the members, um, And if you notice any mistakes or sorry, if you notice any issues, there's the same it's the same email. It's the website that you can contact. It's the info at blueprintsoftware dot org. It's the Blueprint Software Foundation. They will help with any issues that you see there. I might be joining in January, so like you'll still see me probably.
Speaker 2: Yeah. Yeah. Yeah.
Speaker 4: Oh
Speaker 2: Yeah, I mean, I guess graduating right like where else would I go
Speaker 4: S
Speaker 2: Um
Speaker 4: So the is you the Blueprint Software Foundation, is that an international yes group, and is that like a help desk basically?
Speaker 2: Yeah, so the the point is to make all of the software projects from all of the blueprints a success. So like post launch maintenance and making sure the software is up to date.
Speaker 6: Mm.
Speaker 2: For like until yeah forever like as long as Blueprint Software Foundation
Speaker 6: Like they're still handling projects from like twenty seventeen, twenty eighteen, something like that. But I thought that was too far. Maybe like twenty nineteen, something like that.
Speaker 4: So, like, if we have a problem with, I don't know, Microsoft and we call the Microsoft, this- this is the same thing, there's gonna be someone there that just helps us troubleshoot issues. Like for this platform specifically, this For the stu-- yeah, for this and the board. Of course, of course. Yes, yes, yes. Oh my gosh, amazing, 'cause that was also a question from the board from Heather. Yeah, what happens when you all leave? Yes, there will be something. Left with us.
Speaker 6: Those people are usually just like retired members from like either our like our cohort
Speaker 2: 23, 24. Yeah.
Speaker 4: Tired at twenty three and twenty four. Tired from Blueprint.
Speaker 2: your role. Oh my gosh, you guys are messing with my hair.
Speaker 2: So I Uh Oh Oh gosh Um, so yeah, you'll always have continued support, uh, through this, and something that was a big question for us. There will be there. Um, there's a few final features I think that we'll be pushing later tonight, uh, once we reset our deploy limit at twelve o one AM, and then we'll be good to go. Um, yeah, that's it. Thank you so much.
Speaker 4: Of I really course. appreciate your time. Thank you, and if there's anything that we could do for you, there's, like, now an entire community of people here for you, so if there's ever anything that you need from us, please reach out anytime, Of course. for as long as we exist.
Speaker 2: What? Thank you so much. All right.
