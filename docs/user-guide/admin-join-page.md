# Join page

The **Join page** section controls the public page where people become SDC members: the heading, the benefits, the membership options and prices (tiers), and what people see after they pay. Select **Join page** in the sidebar to open it.

![The Join page editor: the heading and subheading at the top, then benefits, next steps and tiers](img/admin-join-page/overview.png "This is the top of the Join page editor.")

Nothing you change here goes live until you select **Publish**, which appears once you've made a change. Once you publish, the join page changes straight away for anyone who opens or reloads it. If you leave the page before publishing, your changes are dropped. Press **Ctrl Z** (**⌘ Z** on a Mac) to undo a change before you publish.

:::diagram join-flow
This diagram shows how someone joins online and what happens if they cancel on PayPal, are already in Potluck, or PayPal is slow.
:::

:::dev
- **Screen:** `src/features/join-page/JoinPageEditor.tsx` (real data: `src/app/admin/join-page/JoinPageLive.tsx`; demo: `JoinPageDemo.tsx`)
- **Data:** `getJoinPage` → RPC `get_join_page`; saved with `publishJoinPage` → RPC `publish_join_page` (content and tiers in one go; `supabase/migrations/20261128000400_join_page.sql`)
- **Public page:** `/join` (`src/app/join/page.tsx`, content in `src/features/join-page/JoinContent.tsx`); thank-you page `src/app/join/thank-you/page.tsx`
- **More:** `docs/backend/join.md`, `docs/launch/backend-needed.md`
:::

## Heading and subheading
<!-- search: heading, title, subheading, intro text, headline, join page text, wording -->

**What it does:** It sets the large title and the sentence under it, at the top of the join page.

**Why it matters:** it's the first thing someone reads when they open a signup link or QR code. Say why joining matters in one sentence, and the price range in the subheading.

1. Change the **Heading** or **Subheading**.
2. Select **Publish**.

**Watch out for:** if you change prices in **Tiers**, update any amounts you wrote in the subheading too. Potluck doesn't change your words for you.

## Community photo
<!-- search: photo, image, picture, community photo, referral page photo, banner -->

**What it does:** It sets the photo at the top of the page members see when they invite a friend from an email.

**Status:** changing the photo from Potluck isn't available yet, so this section doesn't show. The current photo stays in place. To change it, ask the person who looks after Potluck.

:::dev
- **Hidden in production:** only `JoinPageDemo` passes the editor's `photo` prop. Needs photo storage: `docs/launch/backend-needed.md`, "Community photo"
:::

## Membership benefits
<!-- search: benefits, why join, perks, membership benefits, icons, what members get -->

**What it does:** It lists what members get (like voting for the board), each with an icon, a name and a one-line description.

**Why it matters:** it helps someone decide to join. Keep each to a few words people can scan.

Benefits are the same for every tier. A few things work well:

- Lead with what only members get, like a vote at the annual meeting.
- Say what their money makes possible for the community.
- Leave out anything you can't promise every member all year.

1. Change a benefit's name or description. Select its icon to choose a different one.
2. To add one, select **Add benefit**. To remove one, select the **×** at the end of its line.
3. Select **Publish**.

You can have 3 to 5 benefits. Benefits show in the order you added them.

![The Membership benefits section, each with an icon, a name and a description](img/admin-join-page/change-the-heading-or-benefits.png "Each benefit has an icon, a name and a short description.")

## What happens next
<!-- search: thank you page, after paying, next steps, confirmation page, receipt -->

**What it does:** It shows up to 3 steps people see on the thank-you page right after paying, like "Check your email" or "Come to an event".

**Why it matters:** it tells new members what to expect, so they don't wonder whether it worked.

Keep the steps true for everyone who joins, whatever the date. Give them something to look forward to, like "Watch your inbox for a welcome from Suhanya" or "Come to our next community event". Leave out dates, because a step stays up until you change it.

1. Change a step's name or description, or select **Add step**.
2. Select **Publish**.

Remove every step to leave this part off the thank-you page.

## Tiers: membership options and prices
<!-- search: tiers, prices, pricing, amount, membership options, yearly, change price, add tier, remove tier, sliding scale -->

**What it does:** It sets the options people choose from on the join page, each with a name and a yearly amount in dollars. PayPal charges that amount once a year until they cancel.

**Why it matters:** this is what members pay. A change affects everyone who joins after you publish.

1. Scroll down to **Tiers**.
2. Edit a tier's name or **Yearly amount**. Type the amount in dollars, like 25. "$25" and "25.00" work too.
3. To add one, select **Add tier**. To remove one, select the **×** at the end of its line.
4. Select **Publish**.

![The Tiers section, with each tier's name and yearly amount](img/admin-join-page/change-membership-options-and-prices.png "Each tier has a name and a yearly amount.")

**What happens to existing members:**

| You… | People already on that tier |
|---|---|
| Change its price | They keep paying their old price. New members pay the new one. |
| Rename it | They show the new name in People. Their PayPal receipt keeps the old name. |
| Remove it | They keep it until they cancel. New people can't pick it. You can't bring a removed tier back, so add a new one instead. |

:::dev
- **Database:** `tiers`; removing archives the tier (rules applied inside `publish_join_page`), so People still shows it for those on it
- **PayPal:** a yearly plan per tier and price is made the first time someone joins on it, then reused (`createYearlyPlan` in `src/features/payments/paypal.ts`); a rename doesn't rename its PayPal plan
:::

## Troubleshooting

### My changes aren't on the join page
<!-- search: changes not showing, not live, didn't update, publish didn't work -->

You need to select **Publish**. If you left the page before publishing, your changes were dropped: make them again. If you did publish, reload the join page; your browser may be showing an older copy.

### There's no way to gift a membership on the join page
<!-- search: gift, gifted membership, donate a membership, pay for someone else -->

Gifting a membership isn't available yet, so the join page doesn't offer it.

### "Someone else published changes. Reload to view them."
<!-- search: someone else published, reload, conflict, two admins -->

Another admin published while you had the page open. Reload the page to see their changes, then make yours again. This stops you from overwriting their work.

### "Another tier already has this name"
<!-- search: tier name taken, duplicate tier, same name -->

Two tiers can't have the same name. Rename one. If you're swapping two tiers' names, rename one to something temporary first, publish, then rename both.

### Publish isn't showing
<!-- search: no publish button, can't publish, publish missing -->

It only shows once you've changed something. If a photo is still uploading, it waits until that's done.

## Related guides

:::related
- [Help a cash member start paying online](./admin-common-jobs.md#help-a-cash-member-start-paying-online) — Send someone the join page when they're already in Potluck.
- [Payments](./admin-payments.md) — See what people paid on each tier.
- [Signup links](./admin-signup-links.md) — These links and QR codes open this page and count who joins.
:::
