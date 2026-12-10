# Settings

**Settings** holds the email alerts each admin gets, the reply-to address and the footer of every email SDC sends, and your own account. Select **Settings** near the bottom of the sidebar to open it.

![The Settings page: email alerts at the top, then email sending and your account](img/admin-settings/overview.png "Settings holds alerts, email sending and your account.")

Changes save when you select **Save** at the bottom of the screen. If your change affects every admin (like the footer), the button says **Save for all admins**. Theme saves as soon as you change it.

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

Each alert below says what it means, who should get it, and why.

**Outbox**

- **Email waiting for review.** An automatic email set to need approval is waiting in the Outbox. Whoever approves emails should get this, because the email won't go out until someone approves it.
- **Email past due.** An email waiting for approval has passed its send day and still won't go out until someone approves it. Give this to the same people as **Email waiting for review**, plus a backup. It means that alert was missed.
- **Emails couldn't send.** An email failed 3 times, often because the address is wrong or the email account has a problem. The person who looks after Potluck should get this, because the email won't retry by itself after that.

**Payments**

- **Card declined.** A member's card was declined when their membership renewed. PayPal tries again, but a quick note from SDC asking them to update their card often saves the membership. Give this to whoever looks after members.
- **Payments stopped.** PayPal stopped charging someone after their card was declined twice. They stay a member in Potluck, but no more payments come in until they update their card. Whoever looks after members should get this, so they can ask the person to update it.
- **Payment not matched.** A payment came in that Potluck couldn't link to a person, usually because they paid from a different email. Until someone links it in **Payments**, it doesn't count toward that person's membership or lifetime contribution. Give this to whoever handles payments.
- **Chargeback.** A member's bank took a payment back, usually because the member disputed the charge. Whoever handles finance should get this, because the money is gone and it may need a conversation with the member.
- **Payment received.** Any payment comes in. Most admins don't need this. It suits someone who reconciles every payment for finance.

**Members**

- **Someone joins.** Someone becomes a member. Give this to whoever welcomes new members, so they can say hello personally on top of any automatic email.
- **Membership cancelled.** Someone cancels. Whoever looks after members should get this, so they can thank the person and, if it fits, ask why.
- **Unsubscribes from emails.** Someone stops getting SDC's emails, but they're still a member. A few now and then is normal. Give this to whoever writes the automatic emails, because several in a row can mean emails are going out too often.
- **Referral joins.** Someone joins from a member's invite. Give this to whoever looks after members, so they can thank the member who invited them.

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
