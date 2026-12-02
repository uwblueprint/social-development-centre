# Connecting the backend to the admin UI

The UI is built so the backend plugs in at a few fixed seams. Nothing in `src/components/` fetches data.

## 1. Who is signed in
`src/features/auth/session.ts`: `getSignedInPerson()` and `requireAdmin()`. The admin layout uses `getCurrentAdmin()` (`src/app/admin/_data/session.ts`), which wraps them. `requireMember()` is left from the old member area, which nobody can sign in to any more ([../auth.md](../auth.md)).
- Being an admin is decided by the database's `is_admin()`: a row in `public.admins` and a sign-in less than 7 days old. Pages, server actions and row-level security all use it, so they always agree. See [../auth.md](../auth.md).
- Reading the session makes every admin route dynamic, so no admin page is prerendered or cached.

## 2. Reading data
Each admin page (`src/app/admin/<section>/page.tsx`) is a Server Component. Fetch there, usually through a `queries.ts` in `src/features/<feature>/`, and pass plain, serializable props to client components. The types the screens are written against are the contract: `src/features/<feature>/model.ts` or `types.ts`, or a mapping file next to the screen (People's `real.ts`, Automatic emails' `_real.ts`).

## 3. Writing data: forms and server actions
- Every kit control submits a native form value by its `name`, so a server action receives a normal `FormData`. See `/components/form-contract`: submit it to see exactly what an action receives (test: `tests/form-contract.spec.ts`).
  - Range sliders submit `name[]` twice (min, max). Multi-select toggle groups submit one `name` per value. Unchecked checkboxes and switches submit nothing.
  - Dates submit as `YYYY-MM-DD`.
- Form server actions return `ActionState` from `src/lib/forms.ts`: `{ status, message?, fieldErrors?, data? }`.
  - `fieldErrors` are keyed by control `name`; the UI shows them under the matching field with `fieldError(state, "email")`.
  - `message` is user-facing: what happened and what to do next.
- `SubmitButton` shows the pending state automatically while the action runs (`useFormStatus`).
- Reference implementation: `src/app/components/form-contract/actions.ts` and `ContractForm.tsx`.

## 4. Local development and demo data
`NEXT_PUBLIC_DEMO_DATA=1` runs the admin screens on demo data with the State lab (`src/lib/demoData.ts`). `pnpm dev`
without Supabase credentials does the same, skips the sign-in redirect (`src/lib/supabase/proxy.ts`), and
`getCurrentAdmin()` returns a placeholder admin. With credentials set, local development behaves like production: you
sign in for real, and only an address in `public.admins` reaches the admin portal. A production build with credentials
always shows real data. With demo data off, anything that has no backend yet is hidden, never faked; the list is in
[backend-needed.md](../launch/backend-needed.md).

## 5. Accounts
Only admins sign in. Members never do: everything they see is behind a link in an email that identifies them
(unsubscribe, cancel, refer, survey) or the public join page ([../auth.md](../auth.md)). An admin can change their own
name and delete their own account on **Settings** (`/admin/settings`; owner decision, 10 Nov 2026). See
[Settings](./settings.md) and [../decisions/account.md](../decisions/account.md). The sidebar footer has
**Documentation** (`/admin/documentation`, rendered from `docs/user-guide/`), the notifications bell and **Sign out**.

## Dates and times (owner, 28 Sep 2026)
Every timestamp and date-time the backend sends or stores is UTC, as ISO 8601 with a `Z` (e.g. `2026-10-02T21:30:00Z`). The UI converts to the person's own time zone for display and converts their input back to UTC before saving. Date-only values with no time (e.g. a petition deadline) are plain `yyyy-mm-dd` and mean "until the end of that day in Waterloo Region" (America/Toronto). To avoid server/browser mismatches, the time zone should come from the browser (saved in a cookie on first visit) so server-rendered pages format in the same zone.

## Duplicate submits (owner, 28 Sep 2026)
The UI blocks a second click or Enter while a save is pending (`SubmitButton`: busy state, aria-busy, repeat clicks ignored). The backend should still be idempotent: each form render gets a one-time token sent with the save, and a repeated token returns the first result instead of creating a second record.

## Offline (owner, 28 Sep 2026)
No backend work. When there's no connection, what's on screen stays readable; submits and page changes are stopped with the "Goose stole your wifi." screen; route errors while offline show the same screen.

## Feature requirements
What each feature stores, the functions it calls and what is still to build. Launch status, what is hidden in
production and the migrations to apply live in [../launch/backend-needed.md](../launch/backend-needed.md), not here.

**Members and joining**
- [People (member directory)](./member-directory.md): people, memberships, cancelling, email subscription, tags,
  the timeline, and specs for what People still needs.
- [Join](./join.md): the public join page, signed out, paid through PayPal (`begin_join`, `complete_join`).
- [Membership tiers](./tiers.md): tiers and their PayPal plans, edited on the Join page.
- [Signup links](./signup-links.md): one link per event, with clicks and joins.
- [Referrals](./referrals.md): the refer page and how a join is credited.
- [Unsubscribe and cancel](./unsubscribe.md): the member pages behind the links in every email.
- [Intake form](./intake-form.md): public, no sign-in.
- [Community survey](./community-survey.md): versions, personal links from automatic emails, answers and insights;
  intake submissions are version 1.

**Payments**
- [Membership payments](./payments.md): PayPal subscriptions, webhooks, sandbox setup and go-live.
- [Payments insights](./payments-insights.md): the Payments page.

**Emails**
- [Automatic emails](./automatic-emails.md): storage, lifecycle, conditions, the daily run and the sender.
- [Outbox](./outbox.md): what the Outbox reads and does.
- [Email editor](./email-editor.md): the stored format, backup text, files and rendering.
- [Potluck and membership emails](./system-emails.md): the sign-in link, the admin invite, the alerts digest and the
  member emails: copy, triggers and what's left. The prototype's jobs list is
  `src/app/prototypes/emails/jobs.md`.
- [Emails engine (prototype)](./emails-engine.md) and [One-off emails (prototype)](./emails-one-off.md): what the
  `/prototypes/emails` prototype would need. One-off emails aren't built.

**Admin portal**
- [Notifications](./notifications.md): the bell, payment and Outbox notifications, and the daily email alerts.
- [Settings](./settings.md): your name, the email footer, email alerts, delete account, Developer mode.
- [Search palette (Ctrl K)](./command-k.md): the search route and highlighting.

## Support address
`BSF_SUPPORT_EMAIL` (`src/lib/contact.ts`) is where admins escalate a page that keeps failing to load. It is info@blueprintsoftware.org; the load-error page turns it into a mailto link automatically.
