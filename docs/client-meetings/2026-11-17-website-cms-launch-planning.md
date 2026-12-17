# Website CMS Launch Planning

- **Date:** Tuesday, 17 November 2026, 12:00 to 1:45 PM (Eastern)
- **Who:** Suhanya Ketheeswaran, Sarah Ranco (SDC), Gaurav Shah, Jesse Huang (Blueprint)
- **Source:** [Wispr Flow notes](https://notes.wisprflow.ai/shared/78wdmIyX1hY-YbgZ4b9aVsEkT7dvbcof79QeXSjhQ_s)

## Summary

Website build is done and SDC can launch whenever its content review finishes; finance approved PayPal integration and annual/monthly auto-renewing dues, and tiered membership is in. Refund rules and payment structure remain open.

### Remaining Term and Handoff Timing
- About 5 work sessions remain; handoff is targeted for the first week of December, before Suhanya Ketheeswaran leaves on December 10 (back January 4).
- Gaurav Shah will stay on after the term to help deploy and train SDC staff, then is away in India December 15 to January 18.

### Website Reception and Launch
- Staff and board reacted very positively; the site supports the new-year membership drive after past failed grant and placement attempts.
- The site exposed the need for SDC strategy work on how it describes itself, which had been parked until a website existed.
- Staff feedback is compiled in a Google Doc; Sarah Ranco emailed it during the meeting. More feedback expected once people test functionality.
- Archive page needs no pre-work: documents and pages can be added anytime via the CMS.
- Build is complete with no launch deadline; SDC will vet and rewrite content first, then email Gaurav Shah to switch the domain.
- Grey squares on pages are image placeholders.

### CMS Editing and Undo
- Published pages have version history: pick an older version, restore as draft, then republish.
- Unpublished changes can be undone or discarded; avoid publishing large changes directly from the page.
- Recovering a deleted page is not yet solved; a site-wide history or trash restore is being considered.
- Users can create pages and menu groups, choose layouts, and add or move blocks as messaging evolves.

### Outbox Feature
- Shows all emails the platform will send over the next 30 days, with a calendar view designed by Justin.
- Emails marked for review (e.g. high-value donors) wait for approval; admins can add a personal touch, save, and approve.
- Emails go out in a daily batch at 10:30 a.m. to save costs; no immediate send, so use the SDC members email for urgent messages.
- Failure cases: not approved in time (sends next batch), bounced address (update and resend), platform error (retried next day).
- Suhanya Ketheeswaran found it better than Mailchimp and meeting an unmet need; Sarah Ranco had no changes.

### CRM People Directory and Flags
- Profiles show notes, membership status and end date, payment totals with manual payment entry, activity, and intake form answers.
- Filter by status (member, waiting for payment, ended) and export the current voting member list for the AGM, a board request.
- "Tag all" applies a tag (e.g. $1,000-plus donor) to selected people; intake form responses become auto tags.
- Searching currently clears earlier selections, a bug; Sarah Ranco's custom-list tagging use case needs a better design.
- Flags: failed payment (expired card or cancellation), more than three emails in a month, and unsubscribed.
- Unsubscribe overrides all tags: that person's pending Outbox emails are deleted.

### Payments and Membership Pricing
- Finance coordinator is comfortable with security as described; at handoff SDC creates a new secret and Blueprint's copy stops working.
- Both payment options auto-renew at 12 months with a 30-day notice and cancel deadline; monthly is for convenience, not month-to-month membership.
- Dues amount undecided: currently $5 to $60 a year via EMT, and staff feel $60 is too little.
- Planned tick box lets members double their payment to fund a sponsorship pool for others.
- Possible tiers: student, low income, and a sponsorship request reviewed by SDC against the pool, avoiding a fully free option.
- Refund obligation on mid-term cancellation is unclear: legislation may not require one, but bylaws might.

### Unsubscribe and Cancel Flows
- Unsubscribe asks why: too many emails offers a "less emails" tag, irrelevant emails reshows the intake form, leaving offers unsubscribe all.
- Suhanya Ketheeswaran found "less emails" arbitrary; Sarah Ranco suggested a disclaimer that legally mandatory member emails (e.g. AGM) continue.
- Cancel flow: too many emails suggests unsubscribing, budget reasons offer a pause (e.g. 3 months), leaving shows thanks and total donated.
- Design principle is transparency and making cancelling as easy as signing up.

### Membership Structure (Open)
- Megan said membership must be annual, with real-time member lists for meetings; monthly payment is just an installment plan.
- Gaurav Shah prefers month-to-month with cancel anytime, since PayPal charges $20 per lost dispute and hard exits invite disputes.
- Sarah Ranco noted that under Onco rules (unclear name), stopping dues removes membership automatically.

### Next Steps
- (Gaurav Shah) Design a way to recover deleted pages, such as site-wide history or trash restore
- (Gaurav Shah) Review the website feedback doc with the team and report what is feasible
- (Gaurav Shah) Fix search clearing selections and redesign tagging for custom lists
- (Gaurav Shah) Add an unsubscribed flag to member profiles
- (Gaurav Shah) Share a link to the CRM for SDC to try by the next work session
- (Gaurav Shah) Message Suhanya Ketheeswaran requesting a Google Doc of join page content
- (Gaurav Shah) Make join page text, amounts and tiers editable from admin, integrated with PayPal
- (Gaurav Shah) Take mandatory-email disclaimer feedback to designer Shallot
- (Gaurav Shah) Hold the Friday client meeting with updates from this week's work sessions
- (Suhanya Ketheeswaran) Book a CMS training session (Gaurav Shah free 12:00 to 1:00 except Thursdays, all day Mon/Wed)
- (Suhanya Ketheeswaran) Re-ask finance and board about refund and cancellation obligations; share wording
- (Suhanya Ketheeswaran) Provide a Google Doc with membership value, benefits and tiers for the join page
- (Suhanya Ketheeswaran) Confirm payment structure: annual split monthly or month-to-month

### Decisions Made
- PayPal integration with the CRM is approved as described in the shared document
- Members can pay annually or monthly, both auto-renewing at 12 months
- Join page will support tiered membership

## Transcript

Gaurav Shah: It's going well, it's going well. Um, thank you for letting us postpone Friday's work session—or Friday's meeting.
Suhanya Ketheeswaran:  Oh my gosh, of course. How did it go with your, uh, deadline on Friday?
Gaurav Shah:  It was good. It was good. We were able to get things submitted.
Gaurav Shah:  We haven't heard back on grades yet, but we're feeling pretty good about it.
Suhanya Ketheeswaran:  Okay. Very nice.
Gaurav Shah:  How about you? How's SDC been?
Suhanya Ketheeswaran:  Uh, SDC's been good. Yeah, it's been really good.
Gaurav Shah:  Nice. I'm glad. I know Giving Tuesday is coming up soon, or I don't know if it's today.
Gaurav Shah:  Um.
Suhanya Ketheeswaran:  I think it might be in a couple of weeks. It—like, it fluctuates, right, every year.
Gaurav Shah:  Mm-hmm.
Suhanya Ketheeswaran:  We don't typically do anything for Giving Tuesday because it's so close to when we do Ride for Refuge.
Gaurav Shah:  Gotcha.
Suhanya Ketheeswaran:  Yeah, so we don't—we don't typically. That really is our big fundraiser.
Gaurav Shah:  That makes sense. That makes sense. Um, and—and yeah, we have a lot of exciting stuff to discuss today.
Suhanya Ketheeswaran:  Oh, wow.
Gaurav Shah:  Because we have the—
Suhanya Ketheeswaran:  Oh my gosh, we sure do.
Gaurav Shah:  Yeah. As you hear the website, we have the CMS. Um, there's also a bunch of work from the team that I'm, uh, very excited to demo, and then we'll talk a little bit about what the remainder of, um, our—our term is going to look like.
Gaurav Shah:  It's crazy. We have, like, 5 work sessions left, so as a team we're, like, really trying to figure out, you know, how do we get things done.
Gaurav Shah:  Um.
Suhanya Ketheeswaran:  Yeah.
Gaurav Shah:  I'll still be there after those 5 weeks to help deploy and train folks at SDC on how to use the platform. Um, and maybe even the CMS on the website. We'll talk about that as well and figure out what launch planning looks like.
Gaurav Shah:  But we can talk about that next meeting.
Suhanya Ketheeswaran:  Okay.
Gaurav Shah:  Okay.
Suhanya Ketheeswaran:  Amazing. Amazing.
Gaurav Shah:  We'll start with the elephant—elephant in the room. Oh, actually, sorry, I'll let you—actually, if you have any things, just.
Suhanya Ketheeswaran:  I just wanted to share a couple of things in case it changes how you prioritize, uh, the agenda items for today's meeting or for your next couple of work sessions this week.
Gaurav Shah:  Okay.
Suhanya Ketheeswaran:  Uh, because I think you'll have one tonight, right, with your team?
Gaurav Shah:  Yes.
Suhanya Ketheeswaran:  Yeah. Okay. So I wanted to let you know that I am leaving on a trip on December the 10th.
Gaurav Shah:  Okay.
Suhanya Ketheeswaran:  Um, and it sounded like you were working towards, like, a handoff in the first week of December, so I hope that that still works.
Gaurav Shah:  Yes.
Suhanya Ketheeswaran:  Um, but I will be back as of January 4th if we need to—like, if there's any pieces that we re-need to reconnect on after that.
Gaurav Shah:  Okay. Awesome. Yeah, I'm really hoping that we can also hand off by December 10th, like, before you head out.
Gaurav Shah:  Um, ideally in the first week of December, and so hopefully we should be good to go from there. And then, um, uh, I'm also going on a vacation to India, uh, December 15th to January 18th, so as soon as I'm back, I'm also happy to answer any questions.
Suhanya Ketheeswaran:  Oh, very nice. Very nice.
Gaurav Shah:  Yes.
Suhanya Ketheeswaran:  My colleague Ritika, who you've met, is actually leaving for India on Thursday.
Gaurav Shah:  Oh, okay.
Suhanya Ketheeswaran:  And she comes back in a couple of weeks. Hers is a bit of a shorter trip, so I think she's back on December the 5th.
Gaurav Shah:  Yeah.
Suhanya Ketheeswaran:  And I'm going to Sri Lanka for the first time in 10 years, so I'm very much looking forward to that. Yeah, it's been a very long gap.
Gaurav Shah:  Yeah.
Suhanya Ketheeswaran:  What about for you? When was the last time you were in India?
Gaurav Shah:  Like, 2021, so.
Suhanya Ketheeswaran:  Okay.
Gaurav Shah:  It's been a while. Yeah, I was—I was in high school, so now it's like I finished university and, you know, it'll be an exciting time to go visit family and, like, see them after all grown up. Um.
Suhanya Ketheeswaran:  Okay, nice.
Gaurav Shah:  Yeah, that'll be fun. And I'm excited to, like, explore a little bit more and also just, like, see my family. I feel like being an international student, you know, you see them, like, once in a while.
Gaurav Shah:  You don't see them very often, so I'm excited to see my parents again.
Suhanya Ketheeswaran:  Oh, wow. Very nice. What part of India are they in?
Gaurav Shah:  Um, they're actually—so I grew up in Nigeria, so they're actually in Nigeria at the moment. Um.
Suhanya Ketheeswaran:  Okay.
Gaurav Shah:  And then, um, but, like, they were Gujarati, um, by ethnicity, but my parents moved to South India, like Hyderabad, Telangana area, if you're familiar. Um, and then, uh, they moved to Nigeria, uh, before I was born. And so, like, they've been living there their entire life, but they're hoping to move back to India in a few years.
Gaurav Shah:  And so, like, part of what we're doing in India, uh, when I go back, is, like, looking at our new house and helping with interior design and stuff like that. That's exciting stuff.
Gaurav Shah:  Exciting stuff.
Suhanya Ketheeswaran:  Oh my goodness, exciting. You will—what a nice thing to look forward to in addition to finishing school.
Gaurav Shah:  Mm-hmm.
Suhanya Ketheeswaran:  Lots of things happening at the same time.
Gaurav Shah:  Big, big life changes. Yeah.
Suhanya Ketheeswaran:  Oh my goodness.
Gaurav Shah:  Yes.
Suhanya Ketheeswaran:  Very exciting.
Gaurav Shah:  Oh my gosh.
Suhanya Ketheeswaran:  Very exciting. Okay, so take us through what you wanted to cover today.
Gaurav Shah:  Okay. Fantastic. Well, start with the website, um, just because I'm very excited about it.
Gaurav Shah:  Um, and I'm glad that you were too—oh my gosh, that message was so sweet. I really appreciated that email from you.
Suhanya Ketheeswaran:  Oh, I—everybody had the same reaction. I saw my board chair—not Megan. We have two board co-chairs.
Suhanya Ketheeswaran:  We have Megan and Rachel. And I saw Rachel on Thursday morning, and she was just, like, didn't even start with hello.
Suhanya Ketheeswaran:  She came on the GoBeat and she was just like, "Suhanya, the website."
Gaurav Shah:  Yeah.
Suhanya Ketheeswaran:  She's like, "It's a real website, and it looks so modern." And I was like, "I know. It makes us look so legit."
Gaurav Shah:  I'm so glad. I'm so glad. I know it's not—it's not near the final website just yet.
Gaurav Shah:  I mean, I'm sure there's changes that we want to make, but I'm happy that we have a foundation running. And if you have changes to suggest, like, we're—we're all ears.
Gaurav Shah:  Um, but yeah, I tried to copy the Figma as closely as I could, um, and make the features work as closely as I could. But yeah, let me know if, um, initial thoughts or reactions.
Suhanya Ketheeswaran:  Okay. Yeah. I mean, I think, first of all, there's just a ton of gratitude, Gaurav.
Suhanya Ketheeswaran:  Like, everybody is just so grateful that this has happened, and it—like, they can't believe that we actually have a functioning website that we can build from. This is huge for us.
Suhanya Ketheeswaran:  It really has not—like, we've applied for grants in the past and been unsuccessful, um, and then tried to see if we could work through, like, different work placement programs, was unsuccessful, and we just thought at some point if, like, we could just grow Ride for Refuge to a point where we have enough money to support operations and then some, then we can start, like, putting money aside for a website in the future. So to have this and to have it support, like, our membership drive in
Suhanya Ketheeswaran:  the new year is huge. Because that was, like, another thing is, like, we're going to recruit members, and then they're going to go to our website, and how many of them are we going to lose? Because they just aren't going to understand what it is we do and how to organize it.
Suhanya Ketheeswaran:  Um, so yeah, I think there's just so much gratitude from our end for this. Um, I think that it also, for us, it highlighted how much work we need to do on a strategic level to really get clear on how we talk about who we are.
Suhanya Ketheeswaran:  Like, I think that we were able to just park those discussions because it felt like, well, what's the point of having that discussion now when we won't even be able to have it live anywhere online because our website is on its last legs? Let's just wait and do both things together.
Suhanya Ketheeswaran:  And now that you've, like, already created the website, it's like now we need to play catch up and have those strategic conversations. There's, like, so many of us on the team have now been there.
Suhanya Ketheeswaran:  Hi, Sarah. Oh my God, look at your sweater.
Suhanya Ketheeswaran:  It's so beautiful.
Gaurav Shah:  Yeah.
Sarah Ranco:  I got this at a vintage market, like, that was happening on the flat over the summer. It was great.
Suhanya Ketheeswaran:  Oh my God. I love it. And it looks like you have Smarties on there, which is, like, my favorite brand.
Sarah Ranco:  Yeah, it's like all over.
Gaurav Shah:  Whoa. Oh my God. I need to find this market that you're talking about then.
Sarah Ranco:  Yeah, they had, like, it was Vintage Fest or something. It was, like, a two-day market or something. It happened on Gokul every summer.
Gaurav Shah:  Whoa. Okay.
Sarah Ranco:  Good to know.
Gaurav Shah:  I'll check it out next summer.
Sarah Ranco:  No problem.
Gaurav Shah:  Or just check out the website.
Sarah Ranco:  Oh, so cool. I love this. Like, very exciting.
Gaurav Shah:  I'm so glad.
Suhanya Ketheeswaran:  Yeah, now you get to see it from someone else on the team. I was like, this is literally how everybody has been reacting since you left.
Sarah Ranco:  We were like, it was so cool. Loved it very much. I think it's so well done.
Sarah Ranco:  I think I got very excited when I first clicked it. I'm like, we look professional.
Sarah Ranco:  Just like, it's so nice. Um, I don't know if you—like, I had taken a couple of notes.
Sarah Ranco:  We had some folks from, like, uh, the staff go through it. Um, people, like, really love it, um, and all that type of stuff.
Sarah Ranco:  So I'm going to find the notes that I took, uh, during the staff meeting so we can pull them out because I didn't really have—there wasn't really a lot of feedback. I don't know if Suhanya, if you have a different perspective of that, but it seemed like people were just stoked.
Gaurav Shah:  Yeah.
Suhanya Ketheeswaran:  Yeah. I think we might need a little bit of time to, like, for people to actually go back in now and actually look at the functionality of it because I think the initial reaction was just, like, clicking through the pages and being like, "Oh my God. Oh my God.
Suhanya Ketheeswaran:  We have a real Nevada stage, and we have, like, a real ticker, and we have a slider, and we have, like, impact data." So I think, um, I think that once people start clicking through, we'll have more feedback.
Suhanya Ketheeswaran:  And, uh, Sarah was already compiling it in a Google Doc, so what we'll do is we'll just send you the doc, Gaurav, and then you can take it with the team. And then if you have questions about it, then maybe we can take time to go over it one by one.
Suhanya Ketheeswaran:  But, uh, to save time, we can just send it to you and you can let us know, uh, what of this you're able to support and what you might not be able to do. Um, because we appreciate that not everything will be doable because you're doing this as an aside on top of what you're already doing with the CRM.
Suhanya Ketheeswaran:  Um, the one thing that felt like a big piece was, like, the archive page, like, the functionality of that. And I was just curious to know what you need from us in order to, like, what are the things that we need to think through in order to actually fully populate that page and transfer over anything from the current website that we think needs to live in the archives.
Suhanya Ketheeswaran:  Um, because I guess we're going to treat a lot of the content on our current website the way that, like, a library would create a catalog of pages and reports and videos and things like that. So any advice that you have for us on, like, pre-work that we need to do in order for that part of the website to become functional, we will take away and do.
Suhanya Ketheeswaran:  And then, um, the next piece was just wanting some support to understand the CMS so that we can familiarize ourselves with it. Like, Sarah and I both would like to learn.
Suhanya Ketheeswaran:  We have a colleague, David, who also wants to learn, so that we have multiple people on the team who can potentially go in and make changes when necessary.
Gaurav Shah:  Yeah.
Suhanya Ketheeswaran:  Um, because I think in terms of making the website live, we won't do it until we've had an opportunity internally to make sure that we review all of the content on the pages that you've created and vetted them, rewritten them where necessary, um, potentially add additional pages if we want to break what are currently individual program areas into, like, multiple pieces, for example, and have multiple links. Um, so we just want to learn. We want to feel comfortable in being able to create those things within the
Suhanya Ketheeswaran:  room that you've created.
Gaurav Shah:  Absolutely. Absolutely. And, um, I think for that, to answer your archives question, to be honest, I, um, haven't really seen an archives page on, um, on platforms before.
Gaurav Shah:  Like, it's probably a new thing to me, so I don't know if I have anything that I'm thinking of particularly. If there's any at any point you want to, um, update the archives page or you notice that certain pages or certain documents you want to add to that, there's you can always update it via the CMS.
Gaurav Shah:  So I think, like, less stress on the pre-work. Um, from your end, like, those are always up you can always update them.
Gaurav Shah:  On the CMS side, um, I'm happy to, like, have a training session if that's helpful or something like that where we can walk through the CMS together, all do a certain exercise together, and get comfortable with each and every page. Um, maybe create some new pages on the website together, and then, you know, like, we can always discard those changes if we don't want to, um, have them on the final website.
Gaurav Shah:  But the idea is everything is editable, so, like, um, take your time editing things and looking through the pages. Um, and then whatever feels like a realistic timeline to you, we can, you know, we can launch at that point.
Suhanya Ketheeswaran:  Okay. Perfect.
Gaurav Shah:  Yeah.
Suhanya Ketheeswaran:  Is there no—
Gaurav Shah:  Is the CMS—uh-huh. Sorry.
Suhanya Ketheeswaran:  There's no time constraint from our end on when you need to launch. So you can take your time. As in, you can—
Gaurav Shah:  Okay.
Gaurav Shah:  As in, because everything for the website is done. Like, the build is done. So you can take your time editing the content, and then whenever you're done, just let me know.
Gaurav Shah:  Like, send me an email and I'll just switch over the domain. Um, and then we're done.
Sarah Ranco:  I have one quick question. If we do go around and we dink around and, like, are adding—
Gaurav Shah:  Oh, shoot.
Sarah Ranco:  I guess if the my one thing is, what is the closest thing of undoing if we have if we have fucked up royally? Because I'm like, we've just deleted a page, and I feel like I have confidence in being able to go back and find those things if we need to, but just in case something has gone very wrong.
Gaurav Shah:  Yes. So if things have gone wrong, let me let me just share my screen really quickly. Um, so you have version history on things, right?
Gaurav Shah:  So if you have a page, you, um, will will always have a version history on it that you can always revert back to at a certain—so in this case, it does this doesn't have a version history. Let's see if I can find something with an actual version history.
Gaurav Shah:  Um, okay.
Gaurav Shah:  Anyways, if there is a version history, you will be able to revert back to the version. So let's say I accidentally deleted the summary.
Gaurav Shah:  Oh, sorry about that. Oh, okay.
Gaurav Shah:  Sorry. I got to move.
Gaurav Shah:  Um, apologies. Give me one second.
Gaurav Shah:  Um, sorry.
Gaurav Shah:  Parts of me are going to campus.
Sarah Ranco:  No worries.
Suhanya Ketheeswaran:  No worries at all.
Gaurav Shah:  Okay. Let's see. So I'll publish this.
Gaurav Shah:  Um, actually, or maybe, you know what, I added some gibberish. Um, it's going to it's going to help me publish it.
Gaurav Shah:  Okay. That's live.
Gaurav Shah:  Let's refresh this page. It should show me a different version history now.
Gaurav Shah:  And I can always go back go back to this version history. And then restore as draft, and you can always publish publish this version.
Gaurav Shah:  Um, so that's that's option number one. Um, option number two is if you haven't published things.
Gaurav Shah:  And, like, I highly recommend that you, um, you know, you don't publish things from the page itself if it's not a if it's a if it's larger changes that you're making, right? Make all the changes that you need to.
Gaurav Shah:  Um, so what I'm going to do, for example, is I'm going to, uh, accidentally maybe delete someone from the page, right?
Gaurav Shah:  And then let's say you do that. Immediately, there's an undo option, right?
Gaurav Shah:  So you have that option there. Um, but on the home, you're able to, uh, you're able to see sorry.
Gaurav Shah:  If there's certain things that if there's certain changes that were made, um, you'll be able to discard those changes here. Make sure that functionality makes sense.
Gaurav Shah:  Um, I was thinking about, you know, honestly, like, deletes might be something I need to think through a little bit further. And I'm glad that you called that out too.
Gaurav Shah:  Um, if you make edits, those are easier to revert back because there's a version history on the page. But if you delete a page, then how do you revert it back?
Gaurav Shah:  That, I will think through a little bit further. Yeah.
Gaurav Shah:  We might just have, like, a version history for the entire site that you're able to, like, go and restore a page from from the trash. Yeah.
Suhanya Ketheeswaran:  Awesome.
Gaurav Shah:  Um, fantastic. Yeah. And then from the pages, you're always able to create a new page on the main website.
Gaurav Shah:  So just, like, new page, uh, or you're able to create a new menu menu. Um, so for context, like, our programs would be a menu group, and then they're the pages within them are these.
Gaurav Shah:  Um, you're always able to create new, um, pages, and there's options for layouts and things like that in here, which we can talk through in the in the if we want to do, like, a training session, if that's helpful.
Sarah Ranco:  Yeah.
Suhanya Ketheeswaran:  Amazing. Yeah. Sure.
Suhanya Ketheeswaran:  Booking a training session would be great, Gaurav. And then knowing that, yeah, the I think that was one of the bigger questions is if we're going to go in and we need to build additional pages, can we add blocks?
Suhanya Ketheeswaran:  Can we move blocks around as we get more clear on how we want to talk about different parts of the organization? So it sounds like all of that flexibility exists.
Gaurav Shah:  Yes. Absolutely. And as we're going through the training session, if we realize that certain functionality does not exist, I'm also happy to take that back as feedback and edit it.
Gaurav Shah:  Um.
Suhanya Ketheeswaran:  Oh my goodness, Gaurav. Thank you.
Gaurav Shah:  Of course. Of course.
Suhanya Ketheeswaran:  This is such a gift and such a contribution.
Gaurav Shah:  I'm so glad. I'm so glad. Um, the last thing on the website, you might notice, like, squares like these.
Gaurav Shah:  These are just placeholders for images. Um, just to clarify.
Gaurav Shah:  Even, like, back here, all those. Okay.
Gaurav Shah:  Um, awesome. So that was the website.
Gaurav Shah:  Let's talk about the CRM. Um, but I'm excited to see when the training session is booked.
Gaurav Shah:  Um, from my end, all days from 12:00 to 1:00 work except for the Thursdays, um, block. So whatever works for SDC internally, let me know.
Gaurav Shah:  Or Mondays and Wednesdays, I'm free the the full day. So if there's a specific day on Monday or specific time on Mondays and Wednesdays that works for you for the stuff, I'm happy to do that.
Suhanya Ketheeswaran:  Okay. All right.
Gaurav Shah:  Awesome. All right. Let's talk through, um, the next thing then.
Gaurav Shah:  So you might remember looking at automatic emails a few weeks ago, um, and how you were able to set up templates, um, for people. So, for example, if they are a $1,000-plus donor, that you could set up a template so that they receive this email when they when they join or when the tag is added to the member.
Suhanya Ketheeswaran:  Mm-hmm.
Gaurav Shah:  For example, right? Now, let's talk about actually reviewing these emails. So now, you know, you've set this up.
Gaurav Shah:  This is your automatic emails have been set up and your people have joined and, you know, your program has been running for a little bit. And you want to make sure that, you know, you mark certain emails like these as for review.
Gaurav Shah:  So especially the ones with, uh, high-value donors, you're probably marking them as, you know, as an admin. I want to review them before they get sent out to make sure that there's no mistakes.
Gaurav Shah:  I may want to add a personal touch of my own before I, um, send these out. And so what happens is let me introduce you to a new feature called the Outbox.
Gaurav Shah:  We talked about this a little earlier, but designs are finally done, so we can walk through it together. Um, the Outbox is where you see all the emails that will be sent out from this platform over the next 30 days, right?
Gaurav Shah:  And so you're able to go in and say, for example, uh, Chloe Martin. Let's say that she is a, um, you know, she's a very valuable donor.
Gaurav Shah:  You want to add a little personal touch before it actually sends out. You can always just go ahead and, you know, looking forward to seeing you at XYZ event.
Gaurav Shah:  For example, add that personal touch, save edits, and approve the email, right? Which means that it's approved.
Gaurav Shah:  It will now get sent out on the date that it was supposed to get sent out at. That's how you add a little personal touch to the email.
Gaurav Shah:  Um, or if this just looks good and you don't have anything to add to it, you can also just approve it. Most of the times, the emails, like, if you haven't select wait for approval, then they will just end up in the all section, and you'll be able to see all of the emails that will be getting sent out over the next, um, over the next 30 days.
Gaurav Shah:  Certain emails sometimes don't. Uh, so there's a few possible errors that can happen.
Gaurav Shah:  One is if, um, the email wasn't approved in time. So let's say it was supposed to get sent out on November 15th, but, you know, you're seeing this today.
Gaurav Shah:  What will happen? Well, you can approve it now and it'll it'll send now.
Gaurav Shah:  Basically, it'll send with the next batch of emails. Emails will always be sent at the at 10:30 a.m. slot as research shows that that's kind of when, um, people tend to open their emails the most.
Gaurav Shah:  And so the way that we do it is we run, like, a daily job that'll send emails at 10:30. It'll check all the emails that need to get sent at 10:30, and it'll send them.
Gaurav Shah:  Um, so there's no functionality to send an email immediately. If if you really want to do that, then I would just say that copy the person's email address and you have the members at your at Waterloo Region email that you can send an email from immediately.
Gaurav Shah:  But let's say you approve it. It'll just get sent with the next batch of emails, essentially.
Gaurav Shah:  So we we as a platform, we batch send to save costs and things like that as well. Uh, another possible mistake is the address bounced.
Gaurav Shah:  So maybe the email address is wrong. Um, and so we could not send an email to that email address.
Gaurav Shah:  In that case, we'll let you know and your call to action is just, um, check in with them, update the email address, and then we can send the, um, send the email. Or lastly, like, an an error might happen on our side.
Gaurav Shah:  So, um, let's say the platform that we're using to send emails is down or, um, we tried to send too many emails in one day. We'll just retry the next day.
Gaurav Shah:  Um, that's all. And we'll let you know that it could not send.
Gaurav Shah:  So that's the Outbox. Um, it might take a little bit of getting used to.
Gaurav Shah:  It's one of the most complex features on on the platform. But the whole point of it is to, you know, before an email sends out, remove that black box of what is this platform even sending out.
Gaurav Shah:  So you have some, you know, some visibility into what will be sent out over the next 30 days and, um, the ability to approve/edit emails before they go out. So that's the Outbox.
Gaurav Shah:  I'll pause here for any reactions or questions.
Suhanya Ketheeswaran:  This is so cool.
Gaurav Shah:  It's really funny watching it.
Suhanya Ketheeswaran:  I wouldn't have been able to, like, conceive of this as, like, something that would make our life better. And so I don't know how the four of you came up with it, Gaurav, but thank you.
Gaurav Shah:  I'm glad.
Suhanya Ketheeswaran:  Did you see this somewhere else? How did this come to you as an idea?
Gaurav Shah:  I think this came to us because we wanted to give you the ability to edit an email. And so before it got sent out, and we were like, okay, well, an email typically just sends as soon as the trigger is met. So how do we how do we let you know?
Gaurav Shah:  Uh, and then we started thinking about patterns that we've seen in email, and we looked at schedule sends, right? Like, essentially, what you're doing for this platform is schedule sending a bunch of emails.
Gaurav Shah:  And typically, in the send tab on your Gmail or Outlook, you're able to go and edit the email. That's where this came from.
Gaurav Shah:  And then the the specific idea of putting a calendar here and giving you the ability to, like, look at couldn't send and why and, like, looking at the sidebar was all our designers' idea. Um, so Justin, to thank for that.
Suhanya Ketheeswaran:  Yes. Thank you, Justin, because this is so much better than what Mailchimp offers. Um, like, I just the interface of it is so nice and being able to see all of the information about the email and the person and the tags and why they're getting the email and what else is going out all on one page is incredible.
Suhanya Ketheeswaran:  Like, I've never seen that before in anything I've worked with. So this really feels like something like meeting a user need that isn't being met elsewhere.
Gaurav Shah:  Yay. I'm so happy to hear that. I know Justin will be over the moon to hear that too.
Gaurav Shah:  Um.
Suhanya Ketheeswaran:  Absolutely. And the calendar is so funny to me because that's the kind of thing that I would create a spreadsheet for. Like, when things get over the moon, I immediately go and I open a spreadsheet and I, like, put it all into a bunch of columns so I could just see everything laid out concretely and visibly.
Suhanya Ketheeswaran:  And so this calendar feature is beautiful.
Gaurav Shah:  I'm so glad. I'm so glad. That was that was fully Justin.
Gaurav Shah:  I'm very excited to let him know that that was helpful. Because I know we were internally, we were like, is this really the most useful way to show this?
Gaurav Shah:  Is this is this not? And, like, it's very helpful to know that.
Gaurav Shah:  Okay. It's helping.
Suhanya Ketheeswaran:  Clara, what do you think? I mean, you're you're very much a project manager at heart, and you're always creating all kinds of documents.
Sarah Ranco:  I think this is very cool. Um, I also think it makes a lot of sense. I like being able to, like, look in.
Sarah Ranco:  I really like the figuring out why something has not gone through. Um, and I also like the opportunity of knowing that, like, if it's not being reviewed, then it's not going out yet so that you we're not worried about an unfinished thing going out.
Sarah Ranco:  So, like, yeah, this is very cool. Um, also just I just emailed you the website feedback.
Sarah Ranco:  It's very little, but, um, I just wanted you to know that that happened. Um, but yeah, this is I'm I've got no nothing to change on this one.
Sarah Ranco:  This is very neat.
Gaurav Shah:  Yeah. I really appreciate it. Awesome.
Gaurav Shah:  Okay. And then let's talk about, um, one of the other big features.
Gaurav Shah:  It's the, uh, CRM, right? The actual, like, list of people on the platform.
Gaurav Shah:  Um, this was created by our junior designers. So, like, I'm looking forward to, um, thoughts here and, like, sharing feedback on where we can improve.
Gaurav Shah:  Okay. So we'll start with this is just your people tab.
Gaurav Shah:  You can see all the people that you have on the platform here, and you're able to filter by specific things. So, like, specific tags.
Gaurav Shah:  Um, so let's say they have the the board member tag, for example, and you're able to see them. Uh, when you click into someone, you're able to see, um, notes that you've added for them.
Gaurav Shah:  So, uh, you know, last updated and by whom. Um, what is their membership like?
Gaurav Shah:  So it's it's paid and it ends in a certain date. If they're not a member, for example, if you're planning to add other members, sorry, other folks to the platform, like staff or volunteers, um, then this section would not exist for them.
Gaurav Shah:  Payments, how much have you earned from them in total? And you're able to manually record a payment.
Gaurav Shah:  Most likely, you know, I want to talk through how we could integrate with PayPal directly. Um, then there's the activity.
Gaurav Shah:  So the all the activity that has existed. And of course, if there's, like, more than 15 or 20, then we'll have a load more.
Gaurav Shah:  You can see the rest. Um, you can specifically load emails or member activity.
Gaurav Shah:  Um, and you can look at the intake form answers as well. So, like, analytics from from the intake form that they've done.
Gaurav Shah:  So that's the member directory. Um, just a list of all the members on your platform and, like, what have they seen up to this point.
Gaurav Shah:  Yeah. And you're able to, for example, let's say you want to search for specific, like, leadership donors and you're able to email all of them.
Gaurav Shah:  So or you can copy the email address, um, from from here and and stuff like that as well. Yeah.
Sarah Ranco:  And what were the filter options?
Gaurav Shah:  Yes. Let's let's walk through those. So there's, um, a filter by name, which I assume is just search.
Gaurav Shah:  So I should probably remove those. Um, you can just search for the the person.
Gaurav Shah:  You can search by, uh, first name or email or tag. Um, you can filter by their status, though.
Gaurav Shah:  So, like, are they, uh, member? Are they waiting for payment?
Gaurav Shah:  Membership has ended? Uh, things like that.
Gaurav Shah:  So I remember one of your big needs was to be able to pull a list of members, um, from the platform, right? Like, when you're having your annual general meeting.
Gaurav Shah:  Um, and so you can always filter by member and then pull up this list. So you can export directly from here.
Gaurav Shah:  Um, and that should give you your updated list of members who have voting rights.
Suhanya Ketheeswaran:  Perfect. Yeah, that was a request specifically from the board.
Gaurav Shah:  Mm-hmm.
Suhanya Ketheeswaran:  So they'll be very happy to see that. Um, and then I saw on at some point, oh, yes. What does tag all mean?
Gaurav Shah:  So let's say that you all of these folks here attended a specific event or you want to or all of them are donating above $1,000 and you can add a tag to all of them. So you can say, like, $1,000-plus donor. So you can create that tag and now all of them will have that tag on them.
Gaurav Shah:  So now let's say you're sending out an email to $1,000-plus donors, they will have that tag.
Suhanya Ketheeswaran:  Okay. Got it.
Gaurav Shah:  Yeah. You can think of tags as just categories, right, that we're using to send automatic emails.
Suhanya Ketheeswaran:  Sure.
Gaurav Shah:  Yeah.
Suhanya Ketheeswaran:  Yeah.
Sarah Ranco:  Is there a way to, um, manually, like, 'cause if you've got a tag and for example, I'm just thinking of maybe, I don't know, maybe I want to tag people who identified homelessness as their interest or something that they're in there. Um, and I know that that's not it's in the notes, but it's not necessarily in the, um, tags. So, I mean, I could do this manually and go through, see what everyone's intake form is.
Sarah Ranco:  And then my question is right now to get that list, you kind of have to do a filter or you have to do a manual search. It's going to probably just get you one person or something.
Sarah Ranco:  Is there a way to, like, make your own, um, tailored list and then be able to put a tag onto it? Or would the thing be that I individually tag people first and then at that point I can search for all those people by looking for a tag?
Gaurav Shah:  I see. Um, so a couple of answers to that. One is, um, let's say that they selected homelessness as one of their things in the intake form specifically, um, right?
Gaurav Shah:  In which case we will automatically tag them. So intake form responses will become auto tags.
Gaurav Shah:  But let's say that you want to, you know, this form happened outside of the platform. You can always select all the folks that responded to it, right?
Gaurav Shah:  And you can, like, search for them as well. So, um, uh.
Suhanya Ketheeswaran:  When I search, does it untag the people that I tagged on the previous screen?
Gaurav Shah:  Unselect, yeah. I I think it which we will fix. I think it shouldn't do that.
Gaurav Shah:  Um, but let's say you select all of these folks, you can you can just tag them with a certain tag. So, yeah.
Gaurav Shah:  Um, that's an option. But let me think about that use case a little bit more and, like, maybe we can come up with a better design for it.
Sarah Ranco:  Yeah. This is phenomenal already, so.
Gaurav Shah:  Yeah. I'm glad. This one is, uh, one of the things that I also hadn't had the time to review before our meeting today.
Gaurav Shah:  Um, but, uh, yes, we'll be updated soon with that use case.
Suhanya Ketheeswaran:  Okay. And then how what I see two flags here. Are those the only two flags that you've built into the system or are there additional ones that we need to know about?
Gaurav Shah:  Uh, that's a good question. So flags are primarily payment-related things. So if their payment, um, we can actually walk through what the flags would look like from on the payment structure in a side, uh, in a second.
Gaurav Shah:  Um, but it's it's primarily just, like, important things that you need to know. So there's payments and then there's also, like, if they've been receiving too many emails, um, we will flag that for you as well.
Gaurav Shah:  So, like, if this person has received more than three emails in a month, um, then we will let you know that, hey, this this person might be receiving too many. And, like, you might want to just check in on, like, reducing the certain emails that they might that might be going out to this person.
Gaurav Shah:  Um, which you can always go do in the Outbox by going here and searching up for their name. So, like, let's say it's it's Kai and Kai's been receiving too many emails.
Gaurav Shah:  I'll just search up for Kai and, like, maybe certain emails, I will just delete them, right? Or, like, look into them, click into them, and then probably delete them.
Gaurav Shah:  Um, there's also, uh, payment-related. There is if they if their membership is, um, ends ends isn't the right word because they renew automatically, but if their payment failed, then we will we will add a flag for that.
Gaurav Shah:  So there's two ways two reasons a payment can fail. There's the, um, involuntary reason as in the card expired and the the member doesn't know about it and so their payment failed.
Gaurav Shah:  In which case we will flag that for you and and your responsibility there would be to, like, email them and let them know, hey, your card expired. Do you want to update your card on file?
Gaurav Shah:  And, like, here's the way that you do that and we'll set you up with instructions for that. And then there's the voluntary, they canceled their membership and therefore, like, no longer payments are no longer going through.
Gaurav Shah:  Um, in which case we will add a flag for, uh, you know, like, they canceled their membership. They might also have unsubscribed and so there might be an unsubscribed flag, uh, on the person from so no longer.
Suhanya Ketheeswaran:  Okay. I was going to ask about that. If they could if canceling the the payment wise canceling their membership would show up via the payment notification, but if, uh, uh, unsubscribing from emails could show up as a flag as well, that would be great.
Gaurav Shah:  Yep. Sorry, I don't know what happened. Uh, let me just run that again.
Suhanya Ketheeswaran:  No problem.
Gaurav Shah:  Um, okay. While that loads, um, yes, we can add we'll let you know for unsubscribed. And then regardless of you would basically if someone unsubscribes, you wouldn't have to do anything on our platform.
Gaurav Shah:  We will always respect unsubscribes before they head out. So anything in the Outbox for that person will be deleted and, uh, they will no longer receive any emails from this platform even if they match the tags.
Gaurav Shah:  If they have an unsubscribe tag, that supersedes everything.
Suhanya Ketheeswaran:  Okay. Perfect.
Gaurav Shah:  Yeah. Um, yeah. So those are the flags right now.
Gaurav Shah:  Um, and if there's any others that you would like, um, you know, as you're using the platform or, like, what I'm hoping to do actually in the next hopefully by next work session is to put this in your hands, give you a link where you can actually play around with this and, like, click around through it. And if you start to think, okay, maybe there's certain tags that we need now, um, then you have the opportunity to let me know at the next meeting.
Gaurav Shah:  Yeah.
Suhanya Ketheeswaran:  Sounds good.
Gaurav Shah:  Awesome. Uh, so those are the two features to demo. Um, I also want to take a second and talk about, um, payments and, like, some of the questions that I had in the document.
Gaurav Shah:  Um, but I just need to use the washroom before that really quickly, so I will be right back.
Suhanya Ketheeswaran:  No problem.
Gaurav Shah:  Hey, would you mind looking after my
Sarah Ranco:  Are you coming to the board tomorrow to talk about this?
Suhanya Ketheeswaran:  I am. I am. I had, like, booked I wanted the board to give me the opportunity.
Suhanya Ketheeswaran:  I don't know exactly what I'm bringing to them because they've been creative and responding to things as I need it. Um, so I I don't know how much time I'll need and I haven't like I said, I haven't decided what to bring, but I wanted to make sure that I had the time protected.
Sarah Ranco:  Yeah, but let me fill that out.
Suhanya Ketheeswaran:  If these came up and I need decisions made by them, then I could get that. I, like, I created some questions for the finance team and for Nathan and Megan and I'm there and I just went in there now so I can share with Gaurav and I see that Nathan's in there right now which so I might get some of those questions even before tomorrow's meeting.
Sarah Ranco:  That's phenomenal.
Suhanya Ketheeswaran:  Isn't this amazing, Sarah?
Sarah Ranco:  That's very cool. I was like I know that, like, um, hello.
Jesse Huang:  Hello. Sorry about that. I was logging in another meeting, but just finished.
Sarah Ranco:  No, that's okay. Taking a quick one-minute break.
Jesse Huang:  Do you guys have excellent time?
Sarah Ranco:  I see everything you're building.
Jesse Huang:  All of us are really just, like, spreading this out, putting our hearts into it. I mean, we've been having fun along with Sal.
Sarah Ranco:  Extremely.
Suhanya Ketheeswaran:  Amazing. And you you meet twice a week to work on this and that's it? Or do you also individually then go off and build things?
Jesse Huang:  We also reflect between those meetings. Oh, yeah. Like, it depends on the person.
Jesse Huang:  I think personally, I mainly get most of my work done through those, like, I guess, total of four hours a week. Um, we also have devs, designers that maybe put in more time.
Jesse Huang:  I know Gaurav puts in, like, way too much time than he needs. Like, a lot of time.
Jesse Huang:  But yeah, I think all of us put in as much effort as we can.
Sarah Ranco:  I appreciate it. Oh, just joined. I'm just, like, fill out everyone's CVs, I'm assuming.
Jesse Huang:  Sort of. I think this is, like, um, on our CVs, we have, like, our main, like, experiences and then this is, like, within our projects. So, like, shows a bit of our, like, extra side, the extra things we do.
Jesse Huang:  It's a good.
Sarah Ranco:  It's a good portfolio.
Jesse Huang:  Really nice. Hey, man.
Gaurav Shah:  Hello. What you guys talking about?
Jesse Huang:  Just random things. Like, uh, like how we work during work sessions, how, like, it helps our resume. Ah.
Gaurav Shah:  At this point, I've, like, stopped putting blueprint on my resume. It's like a it's like a one-line thing, you know? Um.
Jesse Huang:  Oh, I have it as, like, a whole, like, four bullet point long thing. To be fair, I've been, like, part of multiple teams, so.
Sarah Ranco:  Yeah.
Jesse Huang:  Breath.
Gaurav Shah:  That's true.
Sarah Ranco:  I think it's also, like, I don't know if you have portfolios that you need to create or something like that, but this also is a really great, like, addition for that, man.
Gaurav Shah:  Oh, yeah, for sure. Our our designers do a lot of that. Trying to, like, find, uh, Justin's portfolio, but he has our old work with extended family on on there.
Gaurav Shah:  I think most of us, like, when we join blueprint, it's mostly for the portfolio. Um.
Jesse Huang:  That sounds better, right?
Sarah Ranco:  That makes sense.
Gaurav Shah:  It's so funny. Justin and I were talking about this last term, I think. We're like, we all joined blueprint for the wrong reasons and then we ended up, like, loving the work that we did with nonprofits and we actually stayed.
Jesse Huang:  True. I joined for my resume.
Gaurav Shah:  Yeah. Me too. Me too.
Gaurav Shah:  I think.
Suhanya Ketheeswaran:  I don't think there's anything wrong with that. I mean, you know.
Sarah Ranco:  I don't think that's a wrong reason.
Suhanya Ketheeswaran:  Yeah.
Sarah Ranco:  I think, like. Yeah. So go for it, Suhanya.
Suhanya Ketheeswaran:  No, I was just going to say it's mutually beneficial. Like, you get to to build a portfolio and add stuff to your resume and, um, hone your skills and then nonprofits get these incredible tools that they otherwise wouldn't have access to. So to me, it feels like, yeah, a beautiful symbiotic outcome.
Suhanya Ketheeswaran:  Yeah.
Gaurav Shah:  Definitely.
Jesse Huang:  Very good.
Gaurav Shah:  Yeah. Okay. Let's talk about, um, the questions that I had then.
Gaurav Shah:  Uh.
Suhanya Ketheeswaran:  Sure.
Gaurav Shah:  Specifically about payments. I'm wondering if you had the opportunity to have that conversation internally, if there were any updates there. Um.
Suhanya Ketheeswaran:  I do. I do. I mean, if you don't mind, if you can indulge me, I'll try and, like, walk through what I the feed I'll try and summarize what I heard back.
Suhanya Ketheeswaran:  Um, and then you can let me know if there's anything that I missed. So the first thing is I just asked our finance team if we're comfortable allowing PayPal integration with the custom CRM.
Suhanya Ketheeswaran:  And I shared the notes that you had prepared or that Carolyn had prepared that just walked through all of the, um, the considerations, how it works, what is an API key, what the platform would get access to, what it can't do. Um, and what I heard back from our finance coordinator is that she is comfortable with allowing PayPal integration to CRM as it is described in the document that you shared.
Suhanya Ketheeswaran:  Um, so that is, like, a great, like, green light for us to move forward with that.
Gaurav Shah:  Awesome. I'm very, very happy to hear that. Um, okay.
Gaurav Shah:  So I think that's kind of what we're going to continue to build from then. Um, yeah.
Gaurav Shah:  Okay.
Suhanya Ketheeswaran:  Can I share a couple more things in case it affects what you're building? I don't know if it does, but I'll share it anyway. So the other question I asked is because we for the last little while, I don't know exactly when this change was made, we've been accepting, um, payment via EMT with this sort of, like, where people can, like, choose how much they want to give between $5 and $60 a year.
Suhanya Ketheeswaran:  Um, I asked if the team had any concerns with giving members both an annual option and a monthly option for paying their dues. Um, I explained that regardless of whether someone chooses annual or monthly, we're still going to build it in that at the the 12-month mark, their payment will auto-renew.
Suhanya Ketheeswaran:  So if they choose to do a lump sum one-time annual payment, then 30 days before, uh, the end of the year, they'll get an email to say your your, uh, membership is about to expire. For your convenience, we will automatically renew it.
Suhanya Ketheeswaran:  If you have questions about that, email us here. If you wish to cancel, you can do so by or before this date.
Suhanya Ketheeswaran:  Um, if they choose the monthly option, then we're offering that just so that they don't have to make a lump sum payment. It's for their convenience so they can split the payments up over a period of months.
Suhanya Ketheeswaran:  And again, we'll say, um, you know, in month 13, we're going to auto-renew. If you have concerns, you can cancel it by this date.
Suhanya Ketheeswaran:  And again, the finance team had no problem or concerns with that. So we can build both of those options in, um, on the payment page itself.
Suhanya Ketheeswaran:  Um, we still have to decide what the the new payment amount is. Like, a lot of us on the team, on the staff team, feel like $60 is too little.
Suhanya Ketheeswaran:  Um, but we're we're we'll have a discussion about how we want that to look. And as you know, we want to be able to create the option that when somebody becomes a member, there's a tick box that asks them, would you like to also sponsor someone else's membership?
Suhanya Ketheeswaran:  And if they do, then we want them to be able to double the amount that they give so that that money goes into, like, a pot that we have available for people who need their membership to be sponsored.
Gaurav Shah:  Right.
Suhanya Ketheeswaran:  Um, then I asked, uh, what is the process that we follow if a member wishes to cancel their membership partway through a 12-month period? And I think that I did not ask that question clearly. Um, so what I got was, uh, just more of, like, from a customer relations perspective, the feedback was it would be great if someone could actually reach out to that member and ask them why they canceled so that we have a little bit of data, um, and we can see if there's
Suhanya Ketheeswaran:  an opportunity to maybe try and re-engage them in the future if there's a way to address their concern or a bad experience or what they're looking for that we're currently not able to fulfill. But I think what I also wanted to know was if they cancel their membership, um, does that are we obligated to provide a refund? When I did, like, a cursory search online of the legislation that governs nonprofits, it looked like the legislation doesn't require us to provide a refund.
Suhanya Ketheeswaran:  All it does is that it immediately, like, cancels any membership benefits that the person may have been entitled to, including voting rights. Um, it and it means that we can no longer treat them as a member who has certain obligations to the organization.
Suhanya Ketheeswaran:  Um, but it said that the although the legislation doesn't mandate that we have to provide a refund, we might have, like, internal bylaws or governing documents that say that we would issue that. And I was like, that might create a messy situation.
Suhanya Ketheeswaran:  So I will rearticulate that question a little bit more clearly and let you know what the team comes back with.
Gaurav Shah:  Sounds good.
Suhanya Ketheeswaran:  Um, and then the the finance team said that they read the whole document and they're comfortable with the security as described and they appreciate your level of disclosure. So thank you for that. Um, I said at handoff, SDCs makes a new secret.
Suhanya Ketheeswaran:  Blueprints copy stops working. They understand.
Suhanya Ketheeswaran:  They like that. And yeah, that was it.
Suhanya Ketheeswaran:  They had no no questions or concerns.
Gaurav Shah:  Okay. I'm very glad. Um, and I'm glad that we could get informed consent on this.
Gaurav Shah:  Um, so seems like we're good to build. Um, the monthly and the yearly option makes sense.
Gaurav Shah:  Do we still want to do tiers of membership as we were thinking earlier?
Suhanya Ketheeswaran:  What does that do for you? Like, if we say yes or no, what what are the implications for your your team?
Gaurav Shah:  Oh, that's a good question. It's not big. It is just the the design of the page.
Gaurav Shah:  Um, primarily, like, how do we show things? I think something that we're kind of struggling with, um, now that we're thinking about so Justin's working on the join page, right?
Gaurav Shah:  So, like, how does a member, uh, like, when they click on a join link, what do they see? And I think I apologize for the background noise.
Gaurav Shah:  Let me know if it's too much. Um.
Suhanya Ketheeswaran:  No, it's fine.
Gaurav Shah:  So the wait, sorry. Give me I was just going to move. Give me one second.
Gaurav Shah:  I really thought.
Suhanya Ketheeswaran:  It might be harder for you than it is for us, right? Because sometimes when there's background noise, other people are like, "We can't hear it." But I'm like, "I literally can't hear my own brain."
Gaurav Shah:  Oh, really? No, no. I think, um, it's lunchtime, right?
Gaurav Shah:  So I think everyone on campus is really excited and having a great time. Um, okay.
Gaurav Shah:  Let's see if I can find yeah. Okay.
Gaurav Shah:  I think I might have to just be on the stairs. It's fine.
Gaurav Shah:  Um.
Suhanya Ketheeswaran:  It's got real quiet. I was like, "Are you in a closet? Where are you?"
Gaurav Shah:  Oh my gosh. No, I've been walking through the hallways of Stratford.
Sarah Ranco:  I mean, I don't know about UW, but Laurie's got, like, these little, like, meeting pods, like, that are literally just these glass they look like telephone booths in the middle of a public space that you can just go in and close the door.
Suhanya Ketheeswaran:  Does it evoke out all the sound outside, Sarah?
Sarah Ranco:  It does. Like, it's meant to do for, like, call studies, meetings, things like that. And I was like, "It's where people can watch you cry."
Gaurav Shah:  Oh my gosh. Oh, wait. No, it's um, unfortunately, Stratford doesn't have those.
Gaurav Shah:  Our our, like, our campus on Stratford, but it's still pretty good. Um, I love the atmosphere unless I'm taking a meeting.
Gaurav Shah:  Um, but yes. Okay.
Gaurav Shah:  Let's talk through, uh.
Suhanya Ketheeswaran:  Tiers. I think that ideally for us, having the flexibility to do tiered membership would be great. Like, when I look at other nonprofits that have membership-based models, they sometimes have, like, um, they'll have tiers of pricing based on age.
Suhanya Ketheeswaran:  Like, so if you're a student, there's this pricing that's available to you, um, versus if you're not. And if you're low income, for example, or, um, if if cost is a barrier, there is, like, a low tier that's available.
Suhanya Ketheeswaran:  And then there could be, like, what we talked about, which was, like, I'm not able to pay and I would like to request sponsorship of my membership. And that would come through to us as a request.
Suhanya Ketheeswaran:  And we would look at, like, the pool of money that we have set aside for sponsorships. And then we would be able to grant the sponsorship or not to somebody because we didn't want to offer, like, a completely free opportunity because this is part of, like, trying to to do a revenue generation for SDC.
Suhanya Ketheeswaran:  And at the same time, we didn't want to make cost a barrier. So giving the opportunity for sponsorship feels like a way to address both of those needs.
Suhanya Ketheeswaran:  Um, so the flexibility to do tiered would be ideal, but I also know that that means you probably require from us some decisions around what those tiers are going to be. And then I want to be also fair in terms of what that does to your workload in the last five sessions that you have.
Gaurav Shah:  Yeah, absolutely. I think it's so for some context, Justin is working on the the join page designs, right? And I think what he's struggling with is what the messaging should be on the page, right?
Gaurav Shah:  Like, what is the value of a membership? Um, what are the tiers?
Gaurav Shah:  What do you get in return? Um, and so getting it's it's like a key part of the flow where you, like, understand the benefits, now you're interested, and then you click on pay.
Gaurav Shah:  And, um, so, like, for now, we can leave that page blank. Um, and then once Suhanya, if you're able to get back to us with a Google Doc, and I'll send you a message afterward after this meeting with, uh, that request, uh, for a Google Doc, that would be very, very helpful on, like, what do we write there, right?
Gaurav Shah:  And we can if it's if it's helpful, we can make it editable from your admin, um, side so that, you know, you can always edit the text two years down the line if if things change. Um, but I think if it's a tiered membership model, then that we would kind of need to know that now.
Gaurav Shah:  You can edit the text and the amount later, but, um, we just need to know if yes or no for tiered.
Suhanya Ketheeswaran:  Yeah. If that's the case, then yes, let's definitely do tiered because it just gives us more flexibility in terms of what we're able to offer. And if you can make that page editable by us, that would also be really helpful.
Suhanya Ketheeswaran:  Not just the the actual words and the content, like where we describe what membership and what the benefits are, but if we could actually edit the amounts that we're asking people to pay. Um, and that integrates with, like, PayPal and, like, the the amounts that, like, go through on the payment page and what the tiers are, that would all be very helpful because we're, like, building this from scratch.
Suhanya Ketheeswaran:  And so I feel like our process as a team is often very iterative and things become clear after we have we have a little bit of time to actually use it. Um, so having that editable, uh, function would be great.
Gaurav Shah:  Okay. Awesome. We can do that.
Gaurav Shah:  Um, all right. The other thing I wanted to talk to you through is, uh, our cancel and subscribe flows, but I just want to check in on payments.
Gaurav Shah:  Are we good with moving on from payments then? Yeah.
Gaurav Shah:  Okay. Fantastic.
Gaurav Shah:  I'll update you as we as we continue building this week. Um, if it's okay with you, I'd still love to keep our Friday client meeting.
Gaurav Shah:  I know it's, like, a little bit soon from now, but we'd have we would have had two work sessions at that point. And I think there's going to still be updates, so.
Suhanya Ketheeswaran:  Sure. That works.
Gaurav Shah:  Okay. Awesome. All right.
Gaurav Shah:  Let's walk through this flow, um, together. So this is the cancel and unsubscribe flows.
Gaurav Shah:  So let's say a member has from the from the footer of an email clicked on unsubscribe. So what what would that look like?
Gaurav Shah:  Uh, oh, sorry. Let's see.
Gaurav Shah:  Why is this not moving? Nope.
Gaurav Shah:  There we go. Sorry.
Gaurav Shah:  Um, okay. Unsubscribe from emails.
Gaurav Shah:  We're going to ask them why they're unsubscribing. So whether that is too many emails and irrelevant, you know, they're receiving irrelevant emails or they no longer want to be involved with SDC.
Gaurav Shah:  And based on their intent, we're going to point them in the right direction. So if they say that they've received too many emails, then we can give them the opportunity to receive less emails.
Gaurav Shah:  What this does, we will just tag them with, um, a a tag that says less emails, right? Um, and then as an admin, you when you're creating your automatic emails, you can choose to exclude people with this tag from certain less important emails, right?
Gaurav Shah:  This is just an opportunity to retain the user without having them fully leave, but giving them, like, addressing their concern of too many emails. It's also feedback for you, um, if you're noticing a lot of people unsubscribing because of this reason, right?
Gaurav Shah:  You know what you need to edit in your strategy. Um, and we'll save that preference.
Gaurav Shah:  If they're, uh, if they're receiving irrelevant emails, then, um, we will show them the intake. So this is going in with the assumption that the emails are primarily related to the interests that they've expressed in the intake form.
Gaurav Shah:  Uh, if they say they're receiving irrelevant emails, we'll just give them the intake form again. Hey, tell us your interests again, right?
Gaurav Shah:  Maybe they've changed and or maybe you didn't fill it out in the first place. And now based on that, we'll send you emails.
Gaurav Shah:  Uh, and if they, uh, no longer want to be involved with SDC, um, then we'll give them the opportunity to unsubscribe from all of the emails. Sorry.
Gaurav Shah:  Um, and, um, I mean, regardless, this will be available at all stages, but if they if they click on unsubscribe from all, then we will just tag them as unsubscribed and they will no longer receive any emails, right? Um, most so we would expect that people just don't if they don't want to be involved with SDC, then we will let them know that they can also their subscription will continue and they'd have to, like, cancel their membership separately.
Gaurav Shah:  And that'll bring them to the cancel membership flow. But that's the unsubscribe flow for now.
Gaurav Shah:  It's we will ask them what is wrong and then based on that, we will provide a retention opportunity. Um, and they can always choose to still unsubscribe from everything regardless.
Gaurav Shah:  How do we feel about that? I'll just pause for initial reactions.
Suhanya Ketheeswaran:  Um, so I I love the flow and, um, like, being able to actually think through this is really helpful. Um, I love that you've built in, like, a retention opportunity. So we're just not just completely letting people go.
Suhanya Ketheeswaran:  We're still saying, like, "Okay, but what if what if we did this instead? Like, would you consider staying?"
Suhanya Ketheeswaran:  Love that because I feel like that's not often what's built into unsubscribe processes. Um, I'm wondering with the less with the if the too many emails is the reason and we say, "Okay, would you consider staying if we sent you less emails?"
Suhanya Ketheeswaran:  I wonder if we should specify. Like, if we said, like, "What if we just sent you emails that are absolutely, like, mandatory?"
Suhanya Ketheeswaran:  Um, for example, we have to invite you to members-only meetings. We're required by law to do that.
Suhanya Ketheeswaran:  What if we sent you only those emails? Or should we just say, like, to me, less emails feels like a bit arbitrary.
Suhanya Ketheeswaran:  And it feels like if someone's decided, like, I know that when I'm I unsubscribe because I'm getting too many emails, it's usually I'm in a state of overwhelm and I'm like, I'm in, like, a purge that I'm doing.
Gaurav Shah:  Yes.
Suhanya Ketheeswaran:  And so even the thought of getting less emails, I'm just like, "Nope, I've already made my decision that I'm out." So I don't know how many people will retain through that. But that's just my initial thought.
Suhanya Ketheeswaran:  Sarah, do you have any thoughts?
Sarah Ranco:  Yeah. Because I'm thinking about how they're only in this one, this is about unsubscribing from emails. That's not canceling the membership.
Sarah Ranco:  And so I I think it's less about, well, what if we only send you the mandatory? And, like, the mandatory ones are mandatory.
Sarah Ranco:  So I think it would be, like, less like, so it's I think it's less of a question about that and more it's like, we will unsubscribe you from, like because I think about, like, for example, um, when I buy a ticket or something at, like, an event, right? I can unsubscribe from receiving anything else, but, like, the mandatory thing is they have to send me the email with my ticket.
Sarah Ranco:  They have to send me an email if there's been a cancellation. Like, those things are not not like, those are non-negotiable.
Sarah Ranco:  So I think as long as there's just an explanation there that we will unsubscribe you from all, like, non-mandatory emails, you will still be a part like, you will still receive emails as a current member around, like, the AGM or something like that. Like, I think that's probably that makes sense to me.
Suhanya Ketheeswaran:  Perfect. Perfect. Because, yeah, we we have to be able to still send those as long as they remain a member.
Suhanya Ketheeswaran:  We're just obligated to do that. So I like that.
Suhanya Ketheeswaran:  Instead of saying, like, if would you consider staying subscribed if that's all we're doing? The truth is, like, they they don't have an option.
Suhanya Ketheeswaran:  Like, they can't choose to unsubscribe from the mandatory emails. So just disclaimer makes sense.
Gaurav Shah:  Okay. That's very helpful context to have. I didn't realize that there were certain emails that were required by law.
Gaurav Shah:  Um, so, okay. I'll take that into consideration and and back to, uh, Shallot, our designer on this.
Gaurav Shah:  Okay. Uh, let's also take a second to talk about canceling a membership.
Gaurav Shah:  And so if you do that, uh, again, we're we're always giving them the option to cancel. Like, the button is always visible.
Gaurav Shah:  Um, but we're asking them why they would like to cancel. Again, if it's, like, too many emails, then we give them the opportunity to unsubscribe instead.
Gaurav Shah:  If they no longer want to be involved, then we thank them for their contribution. Like, thank you.
Gaurav Shah:  We appreciate the help so far. And, like, maybe a little celebration of, like, here's all the amount that you've donated up to this point, which we really appreciate.
Gaurav Shah:  Um, if it's a budgetary reason, like, if it's a budget-related reason, then we give them the option to pause their membership. This is where I want to kind of bring this up as a new concept.
Gaurav Shah:  Um, you can say, "I want to pause this for three months. I don't want to be billed for the next three months, but maybe after that, I'm okay with being billed."
Gaurav Shah:  Um, or they choose to discontinue it completely, right? Uh, this is typically what you'll see in platforms like Netflix or Prime Video if you're trying to unsubscribe.
Gaurav Shah:  Um, and then if you want to pause, then for how long, um, you know, or, you know, maybe we we set a predetermined amount of three months, and then we thank them for their membership. And we'll let them know that it'll automatically be reactivated.
Gaurav Shah:  Through all of this, like, one of our big design principles is, like, transparency. We want to make sure that they understand exactly what's happening.
Gaurav Shah:  So if they're if they're canceling their membership or if it's being paused, when will they start getting charged again? Um, if they're unsubscribing, what are they unsubscribing from?
Gaurav Shah:  Uh, and, like, giving them the option. We it's trying to we're trying to find a balance between, like, we want to retain them as much as possible, but also, like, we shouldn't make canceling hard.
Gaurav Shah:  Um, you know, it should be as easy as signing up, basically. So, yeah.
Suhanya Ketheeswaran:  Yeah. Love that. Love that because it also, I think, ensures that for us, that the people who continue to stay involved, other than those who just, like, sign up and forget about it, are people who are, like, voluntarily staying involved, right?
Suhanya Ketheeswaran:  And they feel like an investment or an interest in SDC. And it addresses, like, what we the issue we have now where people are just so peripherally connected to us that we have no way of really knowing who our real community is.
Gaurav Shah:  Yeah. Absolutely. Okay.
Gaurav Shah:  Awesome. Um, oh, yes.
Suhanya Ketheeswaran:  And when I no, I was just going to say, I guess once I go back to the finance team and the board and clarify my question around what happens, what are our obligations once they cancel memberships, then you'll have some verbiage that you can add to that response in the box that you have here around no more charges, no refund, voting rights end today, whatever. Yeah. Just to get some clarity from the board.
Gaurav Shah:  Awesome.
Sarah Ranco:  So, like, Suhanya, I'm currently just trying I'm trying to I'm as doing this, I'm going through what, like, the Onco websites because I'm trying to figure out, like, if there's a requirement that membership has to be one year versus a month or something like that. And then that way, if the AGM because I feel like it's a requirement of a year because we have an AGM. And so, like, the AG and, like, that would be whoever it is at that one point.
Sarah Ranco:  But I'm like, but if it is months like, if you could have theoretically monthly membership and the AGM is just whoever is in that month at that time, this gets confusing. Part of me just wonders about if the membership is structured as, like, this might be a board question.
Sarah Ranco:  Never mind. I'm not going to go off on a topic here.
Sarah Ranco:  I think it might be a board question, so.
Suhanya Ketheeswaran:  No problem. The one thing I can say about monthly membership versus annual membership, when I asked Megan about that, she did say it has to be an annual membership because it would just create too much of a nightmare if someone could sign up as a member for a month and then leave and whatever. Like, she understands that anyone can cancel at any point.
Suhanya Ketheeswaran:  So they wanted the ability to pull a members list at any time. For example, if they're going to, like, host a members meeting, like the one that's happening at the end of this month, then they want to know if anybody has canceled or anybody new has joined from when they last checked.
Suhanya Ketheeswaran:  Um, so they want to be able to get that real-time data. But paying monthly does not mean that you're choosing to be a member from month to month.
Suhanya Ketheeswaran:  You're still choosing an annual membership. Monthly payments just allows you to break up the payments over the course of 12 months instead of paying lump sum upfront.
Sarah Ranco:  I think if it's just structured as, like, it is a non-refundable membership fee. And then if you, um, and, like, you can choose to parse it out across, say, payment plan because with Onco, like, if you are if you stop paying your membership dues, you are automatically removed as a member. So I think that would be what happens if someone chooses to cancel.
Sarah Ranco:  And then if for them to cancel their, like, the payment, they'd have to go to their bank and be like, "I am no longer doing this payment," in which case they automatically get removed from the membership. Like, so that might actually be a bit of a moot point then.
Gaurav Shah:  Um, yeah. One thing I wanted to flag as well is, you know, people on PayPal might dispute their charge, which will cost you like, PayPal charges you $20 for any dispute that you lose. Um, and so and so, like, I preferably, you give them an easy way to to leave, right?
Gaurav Shah:  Otherwise, they might dispute and try to leave that way. Um, something to consider.
Gaurav Shah:  But, yeah, just let me know what the payment structure should look like, whether it is, like, you know, one year that is split up into months or whether that is, you know, you subscribe and you're paying month by month and, you know, you can cancel at any time. Um, which would kind of be my preferred approach just because, um, again, charge charges getting disputed, things like that.
Gaurav Shah:  But, yeah.
Suhanya Ketheeswaran:  That's right. Because now, as you say that, Gaurav, I think what I'm wondering is, like, let's say that I sign up for an annual membership and I know that it's non-refundable, but I choose to pay monthly and in month eight, I cancel. Like, it's very often that they need a message and they go like, "Right, it just worked."
Suhanya Ketheeswaran:  And so trying to get them to adopt something new is not always easy. Yeah.
Jesse Huang:  A lot of it's easy.
