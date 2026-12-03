# Getting started

Potluck is where SDC staff keep track of members, send them emails and see how memberships are going. This guide covers signing in, finding your way around, and getting help.

![The Potluck admin portal: the sidebar on the left lists every section, and the People list fills the rest of the screen](img/admin-getting-started/overview.png "Potluck is open on People. The sidebar lists every section.")

## Sign in
<!-- search: sign in, log in, login, password, magic link, sign-in link, can't log in -->

You sign in with a link sent to your email. There's no password.

1. Go to the Potluck sign-in page.
2. Type your work email and select **Send me a link**.
3. Open the email from SDC and select the link inside. It works for 1 hour.
4. On the page that opens, select **Take me to SDC**.

You land on **People**. You stay signed in on that browser for about a week.

:::dev
- **Screen:** `src/app/login/admin/page.tsx` → `src/features/auth/SignIn.tsx`; the emailed link opens `src/app/auth/confirm/page.tsx` (a button, so email scanners can't use up the link)
- **Action:** `sendSignInLink` / `confirmSignIn` in `src/features/auth/actions.ts`; limit in `supabase/migrations/20261202000100_sign_in_link_limit.sql`
- **Session check:** `getCurrentAdmin` in `src/app/admin/_data/session.ts`
:::

## Find your way around
<!-- search: sidebar, menu, navigation, sections, where is, pages -->

The sidebar lists every section, grouped by how often you'll use them:

| Section | What it's for |
|---|---|
| **People** | Find, add, tag and look after everyone in SDC's community. |
| **Outbox** | Check emails before they go out. |
| **Automatic emails** | Write emails that send themselves when something happens. |
| **Tags** | Group people with labels. |
| **Join page** | Change what people see when they join, including prices. |
| **Payments** | See what SDC has raised from memberships. |
| **Community survey** | Read members' answers and change the survey questions. |
| **Signup links** | Make links and QR codes for events. |
| **Admins** | Control who can use Potluck. |
| **Settings** | Change your email alerts, the email footer and your account. |

Hover over a sidebar item to see what it's for. On a phone, select the menu button at the top.

![The sidebar, with People selected](img/admin-getting-started/find-your-way-around.png "The sidebar shows every section.")

## Search for anything
<!-- search: search, ctrl k, command k, find person, jump to, quick search -->

1. Select the search button at the top of the sidebar, or press **Ctrl K** (**⌘ K** on a Mac).
2. Type a name, an email, a page or a setting.
3. Select a result, or press **Enter**.

![The search box, listing pages you can jump to](img/admin-getting-started/search-for-anything.png "Search jumps to a person, page or setting.")

:::dev
- **Screen:** `src/features/search/SearchPalette.tsx`; data `getSearchIndex` via `src/app/api/admin-search/route.ts`
:::

## See what needs you
<!-- search: bell, notifications, what's new, alerts, red number -->

The bell at the top of the sidebar shows what happened while you were away: someone joined, a payment came in, emails are waiting for review. A red number shows how many are new.

1. Select the bell.
2. Select an item to go to it. "Jordan Lee joined" opens Jordan in **People**.
3. Select the check mark beside an item to mark it done. Select **Undo** if you didn't mean to.

To get some of these by email too, see [Choose your email alerts](./admin-settings.md#choose-your-email-alerts).

![The notifications panel, listing new joins, payments and emails waiting for review](img/admin-getting-started/see-what-needs-you.png "The notifications panel lists what is new.")

:::dev
- **Screen:** `src/features/notifications/NotificationsPanel.tsx`; RPCs `admin_notifications_new_count`, `open_admin_notifications`, `admin_notifications_page`, `set_admin_notification_done`, written by `notify_admins`
:::

## Share a link to any part of this documentation
<!-- search: share docs, copy link, link to section, send to admin -->

Select any heading in a guide. Potluck copies a link to it, ready to paste into a message to another admin.

## Troubleshooting

### My sign-in link says it expired
<!-- search: link expired, sign in link expired, old link -->

Each link works once, for 1 hour. On the page that opens, ask for a new link and use the newest email.

### I didn't get the sign-in email
<!-- search: no sign in email, didn't get link, login email missing -->

Check spam and your email's promotions folder. Make sure you typed the address an admin invited. If you ask for many links in a row, Potluck may make you wait a little before sending another.

### It says I'm not an admin
<!-- search: not an admin, no access, can't access -->

Only admins can sign in. Ask an existing admin to [invite you](./admin-admins.md#invite-a-new-admin).

### A page says "Couldn't load"
<!-- search: couldn't load, error, page broken, try again -->

Select **Try again**. The rest of Potluck keeps working. If it keeps happening, tell the person who looks after Potluck.

### I was signed out in the middle of something
<!-- search: signed out, session expired, logged out -->

Your sign-in lasts about a week. Sign in again; anything you hadn't saved needs redoing.

## Related guides

:::related
- [Common jobs](./admin-common-jobs.md) — This covers the jobs staff do most, start to finish.
- [People](./admin-people.md) — This is where you'll spend most of your time.
:::
