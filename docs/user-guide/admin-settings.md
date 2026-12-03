# Settings

**Settings** holds the email alerts each admin gets, the reply-to address and the footer of every email SDC sends, and your own account. Select **Settings** near the bottom of the sidebar to open it.

![The Settings page: email alerts at the top, then email sending and your account](img/admin-settings/overview.png "Settings holds alerts, email sending and your account.")

Changes save when you select **Save** at the bottom of the screen. If your change affects every admin (like the footer), the button says **Save for all admins**. Theme and Developer mode save as soon as you change them.

:::dev
- **Screen:** `src/app/admin/settings/SettingsPage.tsx` (rows in `parts.tsx`, `HintedRow.tsx`)
- **More:** `docs/backend/settings.md`, `docs/launch/backend-needed.md`
:::

## Choose your email alerts
<!-- search: alerts, email alerts, notifications by email, digest, vacation, cover, who gets told, board -->

Email alerts tell admins about important things by email, so nobody has to keep checking Potluck. They arrive once a day at about 10:30 am, with everything new since the last one. Things still waiting on someone, like an email to review or a payment that isn't matched, are listed again under **To do** until they're done. No email is sent on a day with nothing new.

1. Find the alert, like **Someone joins** or **Card declined**.
2. Select the box beside it and pick the admins who should get it. Select **×** beside a name to remove them.
3. Select **Save**.

![The email alerts, each with the admins who get it](img/admin-settings/choose-your-email-alerts.png "Each alert lists the admins who get it.")

| Alert | Sent when |
|---|---|
| **Email waiting for review** | An email is waiting for approval in the Outbox. |
| **Email past due** | An email waiting for approval has passed its day. It won't send until someone approves it. |
| **Emails couldn't send** | An email failed 3 times. |
| **Card declined** | A member's card was declined at renewal. |
| **Payments stopped** | PayPal stopped someone's membership after 2 declined cards. |
| **Payment not matched** | A payment came in that Potluck couldn't link to a person. |
| **Chargeback** | A member's bank took a payment back. |
| **Payment received** | Any payment comes in. |
| **Someone joins** | Someone becomes a member. |
| **Membership cancelled** | Someone cancels. |
| **Unsubscribes from emails** | Someone unsubscribes. |
| **Referral joins** | Someone joins from a member's invite. |

> **Good to know:** Alerts only go to admins. When you go on holiday, add the admin covering for you; see [Cover for someone who's away](./admin-common-jobs.md#cover-for-someone-whos-away).

:::dev
- **Action:** `saveAlerts` in `src/features/notifications/alertActions.ts` → RPC `set_admin_alerts`; read with `admin_alert_settings` (`supabase/migrations/20261128000200_admin_alerts.sql`; recipients reference `admins`)
- **Sending:** in the daily run: `admin_alert_digests` → email → `record_admin_alert_sent` (`src/features/notifications/digest.ts`)
- **Alert list:** `src/features/notifications/alerts.ts`; "Tier changed" is hidden in production
:::

## Change where replies go
<!-- search: reply-to, reply to, replies, who gets replies, reply address, member replied -->

When a member replies to an email from SDC, the reply goes to the **Reply-to address**. Every email Potluck sends uses it.

1. Under **Email sending**, change the **Reply-to address**.
2. Select **Save for all admins**.

Emails sent from then on use the new address. If you see **Enter an email address like name@example.org.**, check the address for typos.

:::dev
- **Action:** `saveReplyTo` in `src/features/reply-to/actions.ts` → RPC `set_reply_to` (table `app_settings`, `supabase/migrations/20261202002100_app_settings.sql`)
- **Used by:** `savedReplyTo` in `src/features/automatic-emails/replyTo.ts`, read when emails go out
:::

## Change the email footer
<!-- search: footer, email footer, address, signature, unsubscribe link, invite a friend link -->

The footer is the text at the bottom of every email: SDC's name and address, and the links members use to manage their membership.

1. Under **Email sending**, edit the **Email footer**. Use the toolbar for bold, italic or underline.
2. To reword the **Refer a friend** link, select it, type new words and select **Save for all emails**.
3. Select **Save for all admins**.

Every email sent from then on uses it, including emails already waiting in the Outbox.

![The email footer editor](img/admin-settings/change-the-email-footer.png "This is the footer. The links at the end can be reworded but not removed.")

> **Good to know:** **Unsubscribe from emails**, **Cancel membership** and the refer link can't be removed. The law requires a way to unsubscribe, and members need a way to cancel.

:::dev
- **Action:** `saveEmailFooter(doc)` → RPC `set_email_footer` (table `email_footer`); read when each email goes out (`src/app/api/automatic-emails/run/route.ts`)
:::

## Change your name or theme
<!-- search: my name, change name, dark mode, theme, light mode -->

- **Your name:** under **Account**, change **Your name** and select **Save**. Other admins see it, for example on notes you write. Your email can't be changed here.
- **Theme:** pick **Light**, **Dark** or **System** (matches your computer). It's remembered on this computer.

:::dev
- **Action:** `updateName` → RPC `update_own_name`
:::

## Turn on Developer mode
<!-- search: developer mode, dev mode, technical details, backend reference, debug -->

**Developer mode** is for the people who build and support Potluck. Turn it on under **Account** to show extra tools, including a developer reference under each task in Documentation. It only affects your browser.

![Developer mode in Settings](img/admin-settings/turn-on-developer-mode.png "Developer mode only changes what you see.")

:::dev
- **Stored in:** `localStorage` key `potluck-developer-mode` (`src/lib/developerMode.ts`)
- **Documentation:** `:::dev` blocks render as `.doc-dev`, shown only when this is on; how to write guides: `.claude/skills/user-docs/SKILL.md`
:::

## Delete your account
<!-- search: delete account, close account, leave potluck -->

Under **Account**, select **Delete**, type "I acknowledge", then select **Delete account**. You're signed out and lose access. If it's greyed out, you're the only admin: [invite another admin](./admin-admins.md#invite-a-new-admin) first.

## Troubleshooting

### I didn't get an alert email
<!-- search: no alert, alert missing, didn't get notified -->

Check your email is listed beside that alert, and look in spam. Alerts come once a day, at about 10:30 am, and only when something happened.

### "We couldn't save the footer. Try again."
<!-- search: couldn't save footer, footer error -->

Your other changes were saved; the footer stayed as your draft. Select **Save for all admins** again.

## Related guides

:::related
- [Cover for someone who's away](./admin-common-jobs.md#cover-for-someone-whos-away) — Move alerts to whoever is covering.
- [Admins](./admin-admins.md) — This shows who can be added to alerts.
:::
