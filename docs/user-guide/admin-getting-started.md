# Getting started

Potluck is where SDC staff keep track of members, send them emails and see how memberships are going. This guide shows you how to sign in, find your way around and get help.

![The Potluck admin portal: the sidebar on the left lists every section, and the People list fills the rest of the screen](img/admin-getting-started/overview.png)

## How Potluck fits together

Everything starts when someone joins. They open SDC's join page (often from a signup link or QR code at an event), pay through PayPal and land in **People**. From there, automatic emails reach them on a schedule, and you can check each one in the **Outbox** before it goes.

![How it works: someone joins from the join page or a signup link, pays with PayPal, appears in People, and automatic emails reach them through the Outbox](img/diagrams/how-potluck-works.svg)

:::dev
- **Join:** `/join` (`src/app/join/page.tsx`) → `startJoin` in `src/features/join/actions.ts` → RPC `begin_join` → PayPal → webhook `src/app/api/webhooks/paypal/route.ts` (`handleEvent` in `src/features/payments/webhook.ts`)
- **People:** tables `people`, `memberships`, `member_tags`, `payments`
- **Emails:** `automatic_emails` → `email_sends` → daily run `src/app/api/automatic-emails/run/route.ts` (Vercel cron in `vercel.json`)
- **Demo vs real data:** `src/lib/demoData.ts` (`NEXT_PUBLIC_DEMO_DATA=1` shows demo data; never in production)
:::

## Sign in

You sign in with a link sent to your email. There's no password to remember.

1. Go to the Potluck sign-in page.
2. Type your work email and select **Send me a link**.
3. Open the email from SDC and select the link inside. It works for 1 hour.
4. On the page that opens, select **Take me to SDC**.

You land on **People**. If the link has expired, ask for a new one from the same page.

> **Good to know:** Only admins can sign in. If you aren't an admin yet, ask an existing admin to invite you from **Admins**.

:::dev
- **Screen:** `src/app/login/admin/page.tsx` → `src/features/auth/SignIn.tsx`; the emailed link opens `src/app/auth/confirm/page.tsx` (a button, so email scanners can't use up the link)
- **Action:** `sendSignInLink` / `confirmSignIn` in `src/features/auth/actions.ts`
- **Database:** `admins` table; sign-in link limit in `supabase/migrations/20261202000100_sign_in_link_limit.sql`
- **Session check:** `getCurrentAdmin` in `src/app/admin/_data/session.ts` (the admin layout sends signed-out visitors to `/login/admin`)
- **More:** `docs/auth.md`
:::

## Find your way around

The sidebar on the left lists every section. It's grouped by how often you'll use it:

| Section | What it's for |
|---|---|
| **People** | Everyone in SDC's community: add, find, tag and look after people. |
| **Outbox** | Check emails before they go out. |
| **Automatic emails** | Emails that send themselves when something happens, like someone joining. |
| **Tags** | Labels that group people, like "Volunteer" or "Board". |
| **Join page** | What people see when they join, including membership prices. |
| **Payments** | How much SDC has raised through PayPal. |
| **Community survey** | The questions new members answer, and what they said. |
| **Signup links** | Links and QR codes for events, so you can see which events bring people in. |
| **Admins** | Who can use Potluck. |
| **Settings** | Your name, email alerts and the footer on every email. |

Select a section to open it. On a phone, select the menu button at the top to show the sidebar.

![The sidebar, with People selected](img/admin-getting-started/find-your-way-around.png)

:::dev
- **Sidebar:** `src/app/admin/_components/adminNav.ts` (sections, groups, tooltips) and `src/app/admin/_components/AdminShell.tsx`
- **Layout:** `src/components/patterns/Sidebar.tsx`
:::

## Search for anything

Search jumps straight to a person, a page or a setting.

1. Select the search button at the top of the sidebar, or press **Ctrl K** (**⌘ K** on a Mac).
2. Start typing a name, an email or a page.
3. Select a result, or press **Enter** to open the top one.

A person opens in **People** with their details showing.

![The search box, listing pages you can jump to](img/admin-getting-started/search-for-anything.png)

:::dev
- **Screen:** `src/features/search/SearchPalette.tsx`, opened from `src/app/admin/_components/AdminSearch.tsx`
- **Data:** `getSearchIndex` in `src/features/search/queries.ts` (reads `memberships` and `automatic_emails`, in pages of 1,000); served by `src/app/api/admin-search/route.ts`
- **Ranking:** `src/features/search/rank.ts`; settings rows in `src/features/search/settings.ts`
- **Recents:** browser only, `src/features/search/recent.ts`
:::

## See what needs you

The bell at the top of the sidebar shows things that happened while you were away: someone joined, a payment came in, or emails are waiting for your review. A red number shows how many are new.

1. Select the bell.
2. Select an item to go to it. For example, "Jordan Lee joined" opens Jordan in **People**.
3. Select the check mark beside an item to mark it as done. Select **Undo** in the message at the bottom if you didn't mean to.

To get some of these by email too, select **Email alerts** in the bell's panel. See [Choose your email alerts](./admin-settings.md#choose-your-email-alerts).

![The notifications panel, listing new joins, payments and emails waiting for review](img/admin-getting-started/see-what-needs-you.png)

:::dev
- **Screen:** `src/features/notifications/NotificationsPanel.tsx`
- **Actions:** `loadNewCount`, `openPanel`, `loadPage`, `setDone` in `src/features/notifications/actions.ts`
- **Database:** RPCs `admin_notifications_new_count`, `open_admin_notifications`, `admin_notifications_page`, `set_admin_notification_done`; written by `notify_admins` (`supabase/migrations/20261128000000_admin_notifications.sql`, `20261128000100_payment_notifications.sql`)
- **Copy per type:** `src/features/notifications/copy.ts`
:::

## Get help

- Each section has its own guide in this Documentation page. Use the tabs at the top to switch.
- Hover over a sidebar item to see what it's for.
- If a button is greyed out, hover over it to see why.
- If a page says it couldn't load, select **Try again**. The rest of Potluck keeps working.

## Common questions

**Do I need a password?**
No. Every time you sign in, Potluck emails you a link.

**Can I use Potluck on my phone?**
Yes. Every page works on a phone. The sidebar folds into a menu button at the top.

**Will I break anything by looking around?**
No. Opening pages and panels never changes anything. Anything permanent asks you to confirm first.

## Related guides

- [People](./admin-people.md)
- [Outbox](./admin-outbox.md)
- [Settings](./admin-settings.md)
