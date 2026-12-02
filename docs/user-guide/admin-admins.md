# Admins

**Admins** lists everyone who can sign in to Potluck. Any admin can invite or remove other admins. Select **Admins** near the bottom of the sidebar to open it.

![The Admins page: one card per admin, showing whether they're Active or Invited](img/admin-admins/overview.png)

Each card shows the person's name, email and a status: **Active** (they've signed in) or **Invited** (they haven't signed in yet).

:::dev
- **Screen:** `src/app/admin/admins/AdminsPage.tsx`; page `src/app/admin/admins/page.tsx`
- **Data:** `listAdmins` in `src/features/admins/queries.ts` (table `admins`)
:::

## Invite a new admin

1. Select **Invite admin** at the top right.
2. Type their **Full name** and **Email address**. Any email works, not only SDC addresses.
3. Select **Send invite**.

They get an email with a sign-in link and show as **Invited** until they use it.

![The Invite admin form](img/admin-admins/invite-a-new-admin.png)

If the invite email doesn't arrive, select **Resend invite** on their card. It sends a fresh link.

:::dev
- **Action:** `addAdmin` in `src/features/admins/actions.ts` → RPC `add_admin`, then emails a sign-in link; **Resend invite** → `resendSignInLink` in `src/features/people/actions.ts`
- **Errors:** "Already an admin" on the email field; an address that can't be emailed is refused (`supabase/migrations/20261202000500_usable_email.sql`)
- **If the email fails:** the admin is still added and a message says so; Resend fixes it
:::

## Remove an admin

1. On their card, select **Remove**.
2. Select **Remove admin** to confirm.

They lose access right away. If they're signed in, their next click sends them to the sign-in page.

:::dev
- **Action:** `removeAdmin(personId)` → RPC `remove_admin` (refuses to remove the last admin)
:::

## Leave Potluck yourself

1. On your own card (marked **(you)**), select **Leave**.
2. Confirm.

You're signed out and can't sign back in unless another admin invites you again.

If **Leave** is greyed out, you're the only admin. Invite someone else first, so SDC never loses access.

:::dev
- **Action:** `removeAdmin` with your own id → signs out and redirects to `/goodbye`
- **Disabled reason:** "You're the only admin. Add another admin before you leave."
:::

## Common questions

**Can an admin see everything?**
Yes. Every admin can see and change everything in Potluck, so only invite people who need it.

**Someone left SDC. What should I do?**
Remove them as an admin the same day.

## Related guides

- [Getting started](./admin-getting-started.md)
- [Settings](./admin-settings.md)
