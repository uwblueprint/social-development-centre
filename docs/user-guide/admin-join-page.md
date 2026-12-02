# Join page

The **Join page** section is where you change what people see when they join SDC: the heading, the membership benefits, what happens after they pay, and the membership options and prices (tiers). Select **Join page** in the sidebar to open it.

![The Join page editor: the heading and subheading at the top, then benefits, next steps and tiers](img/admin-join-page/overview.png)

Nothing you change here goes live until you select **Publish**. If you leave the page before publishing, your changes are dropped.

![How joining works: someone opens the join page or a signup link, picks a tier, pays with PayPal, and appears in People](img/diagrams/how-someone-joins.svg)

:::dev
- **Screen:** `src/features/join-page/JoinPageEditor.tsx` (real data: `src/app/admin/join-page/JoinPageLive.tsx`; demo: `JoinPageDemo.tsx`)
- **Data:** `getJoinPage` in `src/features/join-page/queries.ts` → RPC `get_join_page`; model in `src/features/join-page/model.ts`
- **Public page:** `/join` (`src/app/join/page.tsx`, content in `src/features/join-page/JoinContent.tsx`)
- **More:** `docs/backend/join.md`, `docs/launch/backend-needed.md`
:::

## Change the heading or benefits

1. Change the **Heading** or **Subheading** at the top.
2. Under **Membership benefits**, change a benefit's name or description. Select the icon beside it to pick a different one.
3. To add a benefit, select **Add benefit**. To remove one, select the **×** at the end of its line. Keep between 3 and 5.
4. Select **Publish**.

People who open the join page from now on see your changes.

![The Membership benefits section, each with an icon, a name and a description](img/admin-join-page/change-the-heading-or-benefits.png)

> **Tip:** Press **Ctrl Z** to undo a change before you publish (**⌘ Z** on a Mac).

:::dev
- **Action:** `publishJoinPage(content)` in `src/features/join-page/actions.ts` → RPC `publish_join_page` (content and tiers in one go; `supabase/migrations/20261128000400_join_page.sql`)
- **Stale editor:** a publish from an editor opened before someone else's publish is refused (`supabase/migrations/20261202000700_join_page_version.sql`)
:::

## Change what happens after someone pays

Under **What happens next**, list up to 3 steps people see on the thank-you page after paying, like "Check your email" or "Come to an event".

1. Change a step's name or description, or select **Add step**.
2. Select **Publish**.

If you remove every step, this part is left off the thank-you page.

:::dev
- **Shown on:** `/join/thank-you` (`src/app/join/thank-you/page.tsx`)
:::

## Change membership options and prices

Tiers are the membership options people choose from, each with a yearly price.

1. Scroll down to **Tiers**.
2. To change one, edit its name or **Yearly amount**. Type the amount in dollars, like 25.
3. To add one, select **Add tier**. To remove one, select the **×** at the end of its line.
4. Select **Publish**.

![The Tiers section, with each tier's name and yearly amount](img/admin-join-page/change-membership-options-and-prices.png)

> **Good to know:** A new price only applies to people who join from now on. People already paying keep their price. People on a tier you remove keep it until they cancel.

:::dev
- **Database:** `tiers` table; removing a tier archives it (`archive_tier` rules applied inside `publish_join_page`), so People still shows it for those on it
- **PayPal:** a yearly plan per tier and price is made the first time someone joins on it, then reused (`createYearlyPlan` in `src/features/payments/paypal.ts`); renaming a tier doesn't rename its PayPal plan
- **Errors:** two tiers with the same name show a field error and nothing publishes
:::

## Common questions

**Where's the join page people see?**
It's the public SDC join address. Signup links and QR codes from [Signup links](./admin-signup-links.md) open it too.

**Is membership monthly or yearly?**
Yearly. People pay once a year and it renews automatically. Cancelling ends it right away, with no refund.

**Two of us changed the join page at the same time. What happens?**
The second person to publish sees **Someone else published changes. Reload to view them.** Reload the page, then make your change again. Nobody's changes are overwritten without warning.

## Related guides

- [Payments](./admin-payments.md)
- [Signup links](./admin-signup-links.md)
