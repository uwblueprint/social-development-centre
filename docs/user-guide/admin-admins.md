# Admins

**Admins** lists everyone who can sign in to Potluck. Every admin can see and change everything, including inviting and removing other admins. Select **Admins** near the bottom of the sidebar to open it.

![The Admins page: one card per admin, showing whether they're Active or Invited](img/admin-admins/overview.png "Each card shows one admin, with Active or Invited.")

Each card shows a status: **Active** (they've signed in) or **Invited** (they haven't yet).

:::dev
- **Screen:** `src/app/admin/admins/AdminsPage.tsx`; data `listAdmins` in `src/features/admins/queries.ts` (table `admins`)
:::

## Invite a new admin
<!-- search: invite admin, add admin, give access, new staff, board member access -->

1. Select **Invite admin** at the top right.
2. Type their **Full name** and **Email address**. Any email works, not only SDC addresses.
3. Select **Send invite**.

They get an email saying you added them to Potluck, with a **Sign in to Potluck** button that opens the sign-in page. They show as **Invited** until they sign in.

![The Invite admin form](img/admin-admins/invite-a-new-admin.png "Use this form to invite an admin.")

:::dev
- **Action:** `addAdmin` → RPC `add_admin`, then emails the invite (`sendAdminInvite` in `src/features/auth/links.ts`; it links to the sign-in page, not a sign-in link); **Resend invite** → `resendSignInLink` in `src/features/people/actions.ts`
:::

## Remove an admin
<!-- search: remove admin, revoke access, someone left, take away access -->

1. On their card, select **Remove**.
2. Select **Remove admin**.

They lose access right away. If they're signed in, their next click takes them to the sign-in page. They're also taken off every email alert.

:::dev
- **Action:** `removeAdmin(personId)` → RPC `remove_admin` (refuses to remove the last admin)
:::

## Leave Potluck yourself
<!-- search: leave, remove myself, quit admin -->

On your own card (marked **(you)**), select **Leave** and confirm. You're signed out and can't sign back in unless another admin invites you again.

## Troubleshooting

### Their invite email didn't arrive
<!-- search: invite not received, didn't get invite, resend invite, sign in link missing -->

Ask them to check spam. Then select **Resend invite** on their card to send it again. If you see a message that the email couldn't be sent, check the address for typos; remove them and invite them again if it's wrong.

### "This person is already an admin."
<!-- search: already an admin, duplicate admin -->

That email already has access. Look for their card.

### Leave is greyed out
<!-- search: can't leave, only admin, leave disabled -->

"You're the only admin. Add another admin before you leave." SDC always needs at least one admin. Invite someone first.

### A board member wants email alerts but not access
<!-- search: board member alerts, alerts without access, notify non-admin -->

Email alerts only go to admins. To send alerts to someone, they need to be an admin, which also lets them see and change everything. Otherwise, forward the alert emails to them yourself.

## Related guides

:::related
- [Hand Potluck over to a new staff member](./admin-common-jobs.md#hand-potluck-over-to-a-new-staff-member) — Invite, move alerts, then remove the old admin.
- [Choose your email alerts](./admin-settings.md#choose-your-email-alerts) — This shows who gets told about what.
:::
