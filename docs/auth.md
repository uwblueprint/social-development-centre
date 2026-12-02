# Sign-in

Admins sign in with a link emailed to them. There are no passwords. Members don't sign in: everything they do is behind a link in an email (unsubscribe, cancel, refer, survey), and `/login` goes to the admin sign-in page.

| Who | Sign-in page | After signing in |
|---|---|---|
| Admins | `/login/admin` | the admin page they asked for, or `/admin/people` |

## How it works

1. The sign-in form calls `sendSignInLink` (`src/features/auth/actions.ts`). It asks the database whether the email may use that page (`can_sign_in`) and only then has Supabase email a link. The admin page answers "If this email has access, a sign-in link is on its way." either way, so it doesn't reveal who the admins are. Each address gets at most five links an hour (`sign_in_link_allowed`, counted in `sign_in_link_requests`); past that nothing is sent and the answer is the same. The check needs `SUPABASE_SECRET_KEY`; if it fails, the link is sent anyway.
2. The link opens `/auth/confirm`, a page with one button. Opening it changes nothing, however often: email security scanners (e.g. Outlook Safe Links) open every link, and the link works once. Pressing the button (`confirmSignIn`, `src/features/auth/actions.ts`) verifies the link, links the Supabase login to the person (`record_sign_in`, in `finishSignIn`, `src/features/auth/finish.ts`) and sends them straight to the app. There is no code to type: the email has the link only. While **Check your inbox** is open it asks the server every 5 seconds (`isSignedIn`) whether the link was opened in another tab, and says "You're in!" when it was.
3. `src/proxy.ts` sends signed-out visitors to `/login/admin`, except on the pages open to anyone with the link (`signInPathFor` in `src/features/auth/portals.ts`: the intake form, `/join`, `/refer`, `/survey`, `/unsubscribe`, `/cancel`, `/goodbye`, and the cron and PayPal webhook routes). Admins come back to the page they asked for (`?next=`, admin paths only). Pages check roles themselves with `requireAdmin()` (`src/features/auth/session.ts`).
4. Being an admin is decided by the database's `is_admin()`: a row in `admins` **and** a sign-in less than 7 days old (the session's `amr` sign-in time). Pages, server actions and row-level security all use it, so a week-old admin session stops working everywhere at once and the admin signs in again.

Link problems come back to the sign-in page as `?error=`: `expired` (used, or older than an hour; Supabase can't tell those apart), `broken` (the token is missing, e.g. half a copied link), `no-access` (the admin was removed after the link was sent; they're signed out again) or `failed`. `?reason=signed-out` comes from Sign out, and `?reason=expired` from `requireAdmin` when someone still on the admin list hits the 7-day limit. The sign-in page says why in one line above the field.

## Data

`supabase/migrations/`. Types generated from the database are in `src/lib/supabase/database.types.ts`; regenerate them after changing the schema.

- `people`: one row per email SDC knows, whether or not they've signed in. `user_id` links to the Supabase login after the first sign-in; `first_signed_in_at` and `last_signed_in_at` record sign-ins.
- `admins`: everyone here can sign in at `/login/admin` and add or remove admins, themselves included. All admins are equal, and the last one can't be removed.
- `memberships`: who is a member now, with their tier (`tier_id`). A cancelled membership moves to `membership_cancellations`. Payments are in `subscriptions` and `payments` ([backend/payments.md](backend/payments.md)).

The browser can only read rows (row-level security). Every write goes through a database function, e.g. `add_admin`, `remove_admin`, `add_member`, `remove_member`, `record_sign_in`.

The intake form is not part of sign-in: it lives at `/intake-form`, is open to anyone with the link, and stores its own rows (`intake_submissions`). Nothing here gates on whether someone has filled it in.

### Adding a member

Admins add them on **People** (`/admin/people`; `/admin/members` redirects there). It adds them to SDC's list if they're new. No sign-in link is sent: members don't sign in.

## Setup

In the Supabase dashboard:

1. **SQL editor:** run the files in `supabase/migrations/` in order (already done for SDC DB).
2. **Authentication → URL Configuration:** Site URL is the production URL. Add `http://localhost:3000/**` and the production URL with `/**` to Redirect URLs. A link whose redirect isn't listed falls back to the Site URL and won't work.
3. **Authentication → Emails → Templates:** paste `supabase/templates/sign-in.html` into both **Magic link** and **Confirm signup**, with the subject "Sign in to Potluck". The template links to `/auth/confirm` with a token, so links work on any device or browser, and shows the same link as text to copy. The sign-in page's **Open Gmail** button (`src/features/auth/emailHints.ts`) searches for that subject, so change both together.
4. **Authentication → Emails → SMTP:** set up custom SMTP. Supabase's built-in sender only emails members of the Supabase team and only a few emails an hour.
5. **Authentication → Providers → Email:** keep **Confirm email** on. Sign-in links people to the `people` row with their email, which is only safe when every login has proven it owns its address.
6. **Vercel → Environment Variables:** set `SUPABASE_SECRET_KEY` (Supabase → Project Settings → API Keys → Secret keys) for Production and Preview, redeploy, then apply `20261023000200_can_sign_in_server_only.sql`. The server checks sign-in access with it, so nobody can ask the database directly who the admins are.

## Decisions

- Every admin signs in with their own email. This replaces the shared admin password in the earlier designs.
- The first admin is seeded by the migration. Admins add and remove admins at `/admin/admins`. The invite is "You're now a Potluck admin" from Potluck (`sendAdminInvite`, `src/features/auth/links.ts`; [backend/system-emails.md](backend/system-emails.md), section 2): it has no sign-in link, only a button to `/login/admin`, where they ask for one. Sending it also makes their Supabase login (`auth.admin.createUser`, needs `SUPABASE_SECRET_KEY`), already confirmed, so they can ask for a link even with new sign-ups turned off; opening a link is still what proves the address. If the login can't be made, the invite isn't sent and Admins says so. See [decisions/admins.md](decisions/admins.md).
- One kind of member. Membership renews until it's cancelled, and cancelling ends it at once. Members pay through PayPal on a tier (this replaced "the platform doesn't track payments" in [decisions/members.md](decisions/members.md)).
- Changing email: members contact SDC. When someone's login email changes, a trigger updates `people.email` to match. When an admin changes a `people.email` directly, also clear its `user_id` so the new address can sign in.
- Links last 1 hour (Supabase's default). Invites carry no link, so they never expire.
- Admin sessions last 7 days from signing in.

## Not built yet

- Self-service email change.
- Retiring the old member area. `/` and `/membership/thanks` still call `requireMember()`, and nobody can sign in as a member. See [launch/backend-needed.md](launch/backend-needed.md), section 12.
- Supabase's "Before User Created" hook, to stop people creating logins by calling Supabase directly with an email that has no access. Such logins can't see or do anything today, but the hook would keep them out of `auth.users`.
