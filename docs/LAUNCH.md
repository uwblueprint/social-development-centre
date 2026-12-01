# Launch checklist

Everything that has to be true before the admin portal goes live for SDC. Handoff is Wed 2 Dec 2026. Tick items off in the PR that does them. Backend details are in [backend/BACKEND-NEEDED.md](./backend/BACKEND-NEEDED.md); this page is the short list.

## Remove review-only tools

- [ ] **Notifications lab.** Remove the lab, not the notifications feature. Delete `src/app/admin/_components/notifications/` (NotificationsLab, lab, demo) and its use in `src/app/admin/_components/AdminShell.tsx`. The bell then always reads `serverNotifications`.
- [ ] **State lab.** Delete the floating State lab, the "Review tools" button and `MovablePill`: `StateLabProvider` and `MovablePill` in `src/app/design/_state-lab/`. Keep `StateLabOff`, or swap `useStateLab` for a no-op, so screens still compile. It's already hidden in production (`SHOW_LABS`), but it shouldn't ship.
- [ ] **Bug bash comment tool.** Delete `src/features/bug-bash/`, the `<BugBash />` line in `src/app/layout.tsx`, `keepOpenForBugBash` / `keepOpenForBugBashPointer` and their calls in `src/components/ui/`, and the `modern-screenshot` dependency.
- [ ] **Developer mode.** Once the three tools above are gone, delete the Developer mode row on Settings (`src/app/admin/settings/SettingsPage.tsx`) and `src/lib/developerMode.ts`. It's off by default and only shows those tools.
- [ ] **Demo data switch.** `NEXT_PUBLIC_DEMO_DATA` must not be set in production. A production build with Supabase keys ignores it anyway, but leave it unset.
- [ ] **Shareable demo.** Take down or keep, your call: https://potluck-admin-demo.vercel.app, on the UW Blueprint team. It has no keys and no real data.
- [ ] **Remaining design screens.** Decide on `src/app/design/` (member-facing screens: membership, cancel, referrals, intake) and `src/app/prototypes/`. Both 404 in production; delete them once their real pages exist.

## Backend and data (blockers)

From [backend/BACKEND-NEEDED.md](./backend/BACKEND-NEEDED.md), section "Order of work":

- [ ] **Migrations.** Rename the version clashes, then apply every migration in order (section 14 there).
- [ ] **Email.** Set the SMTP settings in production: without them every email is only logged but marked sent. Set the mailing address in the email footer.
- [ ] **PayPal.** A yearly plan per tier, the webhook fixes (pending cancel, fee back-fill), and live keys with Meagan.
- [ ] **Delete.** `delete_people` and `people.deleted_at`, so Delete does what the dialog says.
- [ ] **Manual payments.** Manual payments with a tier, and membership end dates kept up to date.
- [ ] **Joining and cancelling** work without signing in (join, cancel by link).
- [ ] **Cancel rule.** One rule, decided by the PM and the same everywhere. Undecided: the client meeting (`docs/product/client-meeting-2026-11-27-implications.md`) says cancelling ends membership and voting immediately; main's #91 migration (`20261127000000_payments_cancel_at_period_end.sql`) says "Cancelling stops payment, not membership (decision, 27 Nov 2026)" and pauses billing until `cancel_at` (status `cancelling`). The code does what #91 does until the PM decides; see BACKEND-NEEDED.md, section 6.
- [ ] **Join page address.** Signup links and QR codes use this site's own address until `NEXT_PUBLIC_JOIN_URL` is set. Pick SDC's address (e.g. `join.waterlooregion.org`), point its DNS at the Vercel project, add the domain there, set the variable, and only then print QR codes. `join.socialdevelopmentcentre.ca` doesn't exist.
- [ ] **Cron.** The daily email run is scheduled, with `CRON_SECRET` set.

## Product decisions to close

- [ ] The 10 open questions in BACKEND-NEEDED.md, section 22.
- [ ] Every "Copy to confirm" item in the launch-gaps files (`docs/backend/launch-gaps/*.md`).

## Content

- [ ] **Documentation tab.** Fill in the task-based user guides in `docs/user-guide/`, which the Documentation page shows. Cover at least: adding and importing people, tags, automatic emails, the Outbox, cancel vs unsubscribe vs delete, renewal reminders and AGM notices.
- [ ] **Join page content.** Publish the real benefits and next steps on `/admin/join-page`.
- [ ] **Old Square page.** Take down the old Square membership page SDC found still live.

## Verify

- [ ] **Checks pass:** `pnpm check` (typecheck, lint, accessibility). Update tests that still expect old demo numbers (e.g. `tests/community-survey.spec.ts`).
- [ ] **Smoke test:** run the 30-minute smoke test in [qa/admin-portal-test-plan.md](./qa/admin-portal-test-plan.md) against production data, signed in as an admin.
- [ ] **Real-data walkthrough:** every admin page loads with real data, with no "We couldn't load this page" errors and no demo-only control visible.
- [ ] **Member flows end to end:** a real join through PayPal sandbox, then the welcome email, unsubscribe, resubscribe and refer.
- [ ] **Admin access:** at least two SDC admins can sign in, and the last admin can't leave.

## Handoff

- [ ] Merge `gaurav/admin-launch` to `main`, after review.
- [ ] Hand the backend list to the backend engineer.
- [ ] The QA plan and this checklist are shared with SDC (Suhanya, Sarah).
