# Launch checklist

Everything that has to be true before the admin portal goes live for SDC. Handoff is Wed 2 Dec 2026. Tick items off in the PR that does them. This page is the short list: the backend detail is in [backend-needed.md](./backend-needed.md), and the tests in [qa-test-plan.md](./qa-test-plan.md).

## Remove review-only tools

- [ ] **Notifications lab.** Remove the lab, not the notifications feature. Delete `NotificationsLab.tsx`, `lab.ts` and `demo.ts` in `src/app/admin/_components/notifications/` and their use in `src/app/admin/_components/AdminShell.tsx`. The bell then always reads `serverNotifications`.
- [ ] **State lab.** Delete the floating State lab and `MovablePill` (`StateLabProvider` and `MovablePill` in `src/app/design/_state-lab/`). Keep `StateLabOff`, or swap `useStateLab` for a no-op, so screens still compile: most admin screens import `useStateLab`. It's already off in production (`SHOW_LABS` in `src/app/admin/layout.tsx`), but it shouldn't ship.
- [ ] **Bug bash comment tool.** Delete `src/features/bug-bash/`, the `<BugBash />` line in `src/app/layout.tsx`, `keepOpenForBugBash` / `keepOpenForBugBashPointer` and their calls in `src/components/ui/`, and the `modern-screenshot` dependency.
- [ ] **DialKit.** The "Doodle pattern" and "Panel gradient" panels on the join page (`DoodlePattern.tsx`, `PhotoShade.tsx` in `src/app/design/membership/`, which `/join` uses). Keep their default values, remove the panels and the `dialkit` dependency.
- [ ] **Developer mode.** Once the tools above are gone, delete the Developer mode row on Settings (`src/app/admin/settings/SettingsPage.tsx`) and `src/lib/developerMode.ts`. It's off by default and only shows the comment tool, the State lab, the notifications lab and DialKit.
- [ ] **Demo data switch.** `NEXT_PUBLIC_DEMO_DATA` must not be set in production. A production build with Supabase keys ignores it anyway, but leave it unset.
- [ ] **Shareable demo.** Take down or keep, your call: https://potluck-admin-demo.vercel.app, on the UW Blueprint team. It builds `gaurav/admin-launch` with `NEXT_PUBLIC_DEMO_DATA=1` and no Supabase keys, so it shows demo data only.
- [ ] **Remaining design screens.** `src/app/design/` and `src/app/prototypes/` 404 in production. The product still imports from `src/app/design/`: `membership/` is the real `/join` and `/join/thank-you`, `email-editor/` is the editor in Automatic emails and the Outbox, and `_state-lab/` holds hooks most admin screens call. Move those into `src/features/` before deleting anything there. `prototypes/` can go.

## Backend and data (blockers)

- [ ] **Migrations.** Apply every migration in order: [backend-needed.md, section 14](./backend-needed.md#14-migrations-to-apply-in-order). That list now runs to `20261202001200`. Rename #143's `20261202000800_survey_intro.sql` before it merges, because main already has a file with that version. sdc-dev was last checked on 1 Dec and production's state is unknown; #129 says production recorded the payment update links migration as `20261202033603`.
- [ ] **Email.** Set the SMTP settings in production: without them the daily run stops with an error (#104). Set the mailing address in the email footer ([backend-needed.md](./backend-needed.md), section 16).
- [ ] **PayPal.** Live keys with Meagan; one sandbox join first (#106 has never run against PayPal); the fee back-fill; `memberships.ends_at` moved by payments ([backend-needed.md](./backend-needed.md), sections 8 and 17).
- [x] **Delete.** Done on 1 Dec (#115). Delete takes the person off People and keeps their record and payments, as designed. `remove_member` also deletes their tags and notes, as the dialog says ([backend-needed.md](./backend-needed.md), section 2, item 1).
- [ ] **Manual payments.** Manual payments with a tier and a method (cash, cheque or e-transfer), counted on Payments ([backend-needed.md](./backend-needed.md), sections 2 and 6).
- [x] **Joining without signing in.** #106: Pay with PayPal on `/join`, a yearly plan per tier made the first time it's picked, membership once PayPal confirms. Not yet tried against PayPal (see PayPal, above).
- [x] **Cancel rule.** Decided: cancelling ends the membership at once, as SDC asked on 27 Nov. #104 (`20261129000000_cancel_membership.sql`) does this everywhere: the cancel link (`/cancel/<token>`), an admin's cancel from People, and PayPal's own cancel.
- [ ] **Join page address.** Signup links and QR codes use this site's own address until `NEXT_PUBLIC_JOIN_URL` is set. Pick SDC's address (e.g. `join.waterlooregion.org`), point its DNS at the Vercel project, add the domain there, set the variable, and only then print QR codes. `join.socialdevelopmentcentre.ca` doesn't exist.
- [ ] **Cron.** The daily email run is scheduled, with `CRON_SECRET` set.

## From the 1 Dec call with Suhanya

What we promised SDC, what exists today, and how each missing piece gets built.

### When someone cancels, the member gets an email (BLOCKER)

**Owners:** Shallot owns what the email looks like and says. Jesse builds the sending. They work on it together with the technical leads.

- **Exists:** nothing yet. The email is specced in [backend/system-emails.md](../backend/system-emails.md), section 4, "Your membership is cancelled", and marked Not built.
- **What it is:** a fixed email the platform sends once per cancellation. It is not an automatic email trigger, and admins can't switch it off or edit it in Automatic emails. If SDC wants to say more, an admin writes a follow-up themselves.
- **How to build it (S):**
  - Send it from all three places a membership is cancelled: `cancelByToken` (the cancel link), `cancelMemberships` (an admin's cancel from People) and PayPal's `CANCELLED` webhook when the member cancels in PayPal. All three end in `end_membership()`, which acts only the first time, so a cancel and PayPal's echo of it send one email.
  - Use the same key as the admin notification, `cancels:<person id>:<joined_at>`.
  - Send it even to people who unsubscribed, because it's about their money, not marketing (system-emails.md, "Rules for all of them").
  - The subject, heading and body are in the spec: "Your SDC membership is cancelled… You won't be charged again." The PM confirms that copy before it ships.
- **Blocked by:** SMTP set in production (see Email, above). Nothing else: cancelling already works, from #104.

### When someone cancels, admins get an email (exists, verify)

- **Exists:** the "Membership cancelled" alert in Settings, on real data. `end_membership()` (#104) writes the `cancels` notification when a member cancels by link or in PayPal, and the 10:30 digest emails it to the admins chosen for it. An admin's own cancel from People doesn't notify.
- **To verify in the smoke test:** an admin picked for "Membership cancelled" in Settings gets it in the next 10:30 digest after a test cancel from a `/cancel/<token>` link.

### Gifted members show in the person panel (built on demo data, needs backend)

- **Exists:** on demo data, gifted membership works like a tier: a grey "Gifted membership" tag beside the person's tier, a Tier filter option, and in Activity "Paid $25" followed by "Gifted $25" on the same day. The Join page has the "Support gifted memberships" checkbox, behind `giftEnabled`.
- **Missing:** on real data it's hidden. #106 left gifts off on purpose, so no real payment is ever a gift. Turning them on needs everything in [backend-needed.md, Gifted memberships](./backend-needed.md#gifted-memberships), including what People reads once gifts are recorded.

### Gifted members can get their own automatic email (built on demo data, needs backend)

- **Exists:** on demo data, "Gifted membership" is one more choice wherever an automatic email's tiers are picked (Tier, Exclude tier). No tag to keep in sync: whether someone gifted is read from their payments.
- **Missing:** tier conditions for automatic emails don't exist on real data yet ([backend-needed.md](./backend-needed.md), section 5, item 1), and gifts aren't recorded (previous item). The SQL for the "gifted" value is in [backend-needed.md, Gifted memberships](./backend-needed.md#gifted-memberships), item 4.

### PayPal integration with Meagan

Already on this list (PayPal, above). #106's join flow has never run against PayPal sandbox (`createYearlyPlan`, `createSubscription` and the webhook are only typechecked). Do one sandbox join before live keys.

## Product decisions to close

- [ ] The 8 open questions in [backend-needed.md](./backend-needed.md#22-decisions-to-confirm-with-the-pm), section 22.

## Content

- [ ] **Join page content.** Publish the real benefits, next steps and tiers on `/admin/join-page`. The subheading shows exactly as written, price sentence included (PM, 1 Dec), so it must name the real price range: today's default says "$10 to $50 a year".
- [ ] **Old Square page.** Take down the old Square membership page SDC found still live.

## Verify

- [ ] **Checks pass:** `pnpm check` (typecheck, lint, accessibility). Update tests that still expect old demo numbers (e.g. `tests/community-survey.spec.ts`).
- [ ] **Smoke test:** run the 30-minute smoke test in [qa-test-plan.md](./qa-test-plan.md) against production data, signed in as an admin.
- [ ] **Real-data walkthrough:** every admin page loads with real data, with no "We couldn't load this page" errors and no demo-only control visible.
- [ ] **Member flows end to end:** a real join through PayPal sandbox, then the welcome email, unsubscribe, resubscribe, refer and cancel by link.
- [ ] **Admin access:** at least two SDC admins can sign in, and the last admin can't leave.

## Handoff

- [ ] Merge `gaurav/admin-launch` to `main` (PR #101), after review.
- [ ] Hand the backend list to the backend engineer.
- [ ] The QA plan and this checklist are shared with SDC (Suhanya, Sarah).

## Documentation (the last step)

Done after everything else on this list, so the guides describe what shipped.

- [ ] **User guides.** The twelve task-based guides in `docs/user-guide/` (`admin-*.md`) are written on #126 and #142 and are not on `main`; merge them, then check that they cover the list that follows. Cover at least: adding and importing people, recording a payment, tags (including an Organisation tag), automatic emails (including renewal reminders and AGM notices), the Outbox (approve and edit), signup links, admins, email alerts, and cancel vs unsubscribe vs delete.
- [ ] **File tracing.** Not written on any branch. Run `pnpm docs:screenshots` and add the `next.config.ts` tracing in [backend-needed.md](./backend-needed.md#1-shell), section 1, item 3. Check on a preview deploy.
