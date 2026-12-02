# Settings

**Settings** holds your own account details, the email alerts each admin gets, and the footer at the bottom of every email SDC sends. Select **Settings** near the bottom of the sidebar to open it.

![The Settings page: email alerts at the top, then email sending and your account](img/admin-settings/overview.png)

Changes are saved when you select **Save** at the bottom of the screen. If your change affects every admin (like the email footer), the button says **Save for all admins**.

:::dev
- **Screen:** `src/app/admin/settings/SettingsPage.tsx` (rows in `parts.tsx`, `HintedRow.tsx`); page `src/app/admin/settings/page.tsx`
- **Search:** each row has an id so Ctrl K can jump to it (`src/features/search/settings.ts`)
- **More:** `docs/backend/settings.md`, `docs/launch/gaps/settings-admins.md`
:::

## Choose your email alerts

Email alerts tell admins about important things by email, once a day at about 10:30 am, so nobody has to keep checking Potluck. Each alert has its own list of admins.

1. Find the alert, for example **Someone joins** or **Card declined**.
2. Select the box beside it and pick the admins who should get it. Select the **×** beside a name to remove them.
3. Select **Save**.

The alerts are grouped into **Outbox alerts**, **Payment alerts** and **Member alerts**. If nothing happened that day, no email is sent.

![The email alerts, each with the admins who get it](img/admin-settings/choose-your-email-alerts.png)

:::dev
- **Action:** `saveAlerts(recipients)` in `src/features/notifications/alertActions.ts` → RPC `set_admin_alerts`; read with `admin_alert_settings` (`supabase/migrations/20261128000200_admin_alerts.sql`)
- **Sending:** in the daily run: `admin_alert_digests` → email → `record_admin_alert_sent` (`src/features/notifications/digest.ts`)
- **Alert list:** `src/features/notifications/alerts.ts`; "Tier changed" is hidden in production (nothing creates it yet)
:::

## Change the email footer

The footer is the text at the bottom of every email SDC sends: SDC's name, address and the links members use to manage their membership.

1. Under **Email sending**, edit the **Email footer**. Use the toolbar for bold, italic or underline.
2. To reword the "Invite a friend" link, select it and type new words.
3. Select **Save for all admins**.

Every email sent from then on uses the new footer, including emails already waiting in the Outbox.

![The email footer editor](img/admin-settings/change-the-email-footer.png)

> **Good to know:** The **Unsubscribe from emails**, **Cancel membership** and invite links can't be removed. The law requires a way to unsubscribe, and members need a way to cancel.

:::dev
- **Screen:** `src/features/email-footer/FooterEditor.tsx`, refer link `ReferLinkEditor.tsx`
- **Action:** `saveEmailFooter(doc)` in `src/features/email-footer/actions.ts` → RPC `set_email_footer` (table `email_footer`, `supabase/migrations/20261124000000_email_footer.sql`, `20261127000100_footer_refer_link.sql`)
- **Used:** read when each email goes out (`src/features/automatic-emails/footer.ts`), so queued sends get the new footer
:::

## Change your name

1. Under **Account**, change **Your name**.
2. Select **Save**.

Your name shows to other admins, for example on notes you write. Your email can't be changed here.

:::dev
- **Action:** `updateName` in `src/features/account/actions.ts` → RPC `update_own_name` (`supabase/migrations/20261110000000_update_own_name.sql`)
:::

## Switch to dark mode

Under **Account**, pick **Light**, **Dark** or **System** (matches your computer) in **Theme**. It changes right away and is remembered on this computer.

## Turn on Developer mode

**Developer mode** is for the people who build and support Potluck. Turn it on under **Account** to show extra tools, including a developer reference under each task in this Documentation page. It only affects your browser.

![Developer mode in Settings](img/admin-settings/turn-on-developer-mode.png)

:::dev
- **Where it's kept:** browser `localStorage` key `potluck-developer-mode` (`src/lib/developerMode.ts`); no backend
- **Documentation:** `:::dev` blocks in `docs/user-guide/admin-*.md` render as `.doc-dev`, shown only when this is on (`src/features/documentation/DocumentationTabs.tsx`)
- **How to write these guides:** `.claude/skills/user-docs/SKILL.md`
:::

## Delete your account

Under **Account**, select **Delete**, then **Delete account** to confirm. You're signed out and lose access to Potluck.

If the button is greyed out, you're the only admin. [Invite another admin](./admin-admins.md#invite-a-new-admin) first.

:::dev
- **Action:** `deleteAccount` in `src/features/account/actions.ts` (refuses `last_admin`; redirects to `/goodbye`)
:::

## Common questions

**Why didn't I get an alert email?**
Check that your email is listed beside that alert. Alerts go out once a day at about 10:30 am, and only if something happened.

**Does changing the footer change emails already sent?**
No. Only emails sent after you save.

## Related guides

- [Getting started](./admin-getting-started.md)
- [Outbox](./admin-outbox.md)
- [Admins](./admin-admins.md)
