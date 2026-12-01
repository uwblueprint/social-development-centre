# Launch checklist

Everything that has to be true before the admin portal goes live for SDC. Handoff is Wed 2 Dec 2026. Tick items off in the PR that does them. Backend details are in [backend-needed.md](./backend-needed.md); this page is the short list.

## Remove review-only tools

- [ ] **Notifications lab.** Remove the lab, not the notifications feature. Delete `src/app/admin/_components/notifications/` (NotificationsLab, lab, demo) and its use in `src/app/admin/_components/AdminShell.tsx`. The bell then always reads `serverNotifications`.
- [ ] **State lab.** Delete the floating State lab, the "Review tools" button and `MovablePill`: `StateLabProvider` and `MovablePill` in `src/app/design/_state-lab/`. Keep `StateLabOff`, or swap `useStateLab` for a no-op, so screens still compile. It's already hidden in production (`SHOW_LABS`), but it shouldn't ship.
- [ ] **Bug bash comment tool.** Delete `src/features/bug-bash/`, the `<BugBash />` line in `src/app/layout.tsx`, `keepOpenForBugBash` / `keepOpenForBugBashPointer` and their calls in `src/components/ui/`, and the `modern-screenshot` dependency.
- [ ] **Developer mode.** Once the three tools above are gone, delete the Developer mode row on Settings (`src/app/admin/settings/SettingsPage.tsx`) and `src/lib/developerMode.ts`. It's off by default and only shows those tools.
- [ ] **Demo data switch.** `NEXT_PUBLIC_DEMO_DATA` must not be set in production. A production build with Supabase keys ignores it anyway, but leave it unset.
- [ ] **Shareable demo.** Take down or keep, your call: https://potluck-admin-demo.vercel.app, on the UW Blueprint team. It has no keys and no real data.
- [ ] **Remaining design screens.** Decide on `src/app/design/` (member-facing screens: membership, cancel, referrals, intake) and `src/app/prototypes/`. Both 404 in production; delete them once their real pages exist.

## Backend and data (blockers)

From [backend-needed.md](./backend-needed.md), section "Order of work":

- [ ] **Migrations.** Rename the version clashes, then apply every migration in order (section 14 there).
- [ ] **Email.** Set the SMTP settings in production: without them every email is only logged but marked sent. Set the mailing address in the email footer.
- [ ] **PayPal.** A yearly plan per tier, the webhook fixes (pending cancel, fee back-fill), and live keys with Meagan. Tier edits must keep PayPal in step (add, rename, new price = new plan, delete = deactivate): [gaps/gifted-memberships.md](./gaps/gifted-memberships.md), section 1.
- [ ] **Delete.** `delete_people` and `people.deleted_at`, so Delete does what the dialog says.
- [ ] **Manual payments.** Manual payments with a tier, and membership end dates kept up to date.
- [ ] **Joining and cancelling** work without signing in (join, cancel by link).
- [x] **Cancel rule.** Decided: cancelling ends the membership at once, as SDC asked on 27 Nov. Jesse's #104 (`20261129000000_cancel_membership.sql`) does this everywhere: the cancel link, an admin's cancel, and PayPal's own cancel.
- [ ] **Join page address.** Signup links and QR codes use this site's own address until `NEXT_PUBLIC_JOIN_URL` is set. Pick SDC's address (e.g. `join.waterlooregion.org`), point its DNS at the Vercel project, add the domain there, set the variable, and only then print QR codes. `join.socialdevelopmentcentre.ca` doesn't exist.
- [ ] **Cron.** The daily email run is scheduled, with `CRON_SECRET` set.

## From the 1 Dec call with Suhanya

What we promised SDC, what exists today, and how each missing piece gets built.

### When someone cancels, the member gets an email (BLOCKER)

**Owners:** Shallot owns what the email looks like and says. Jesse builds the sending. They work on it together with the technical leads.


- **Exists:** nothing yet. The email is specced in [backend/system-emails.md](../backend/system-emails.md), section 4, "Your membership is cancelled", and marked Not built.
- **What it is:** a fixed email the platform sends once per cancellation. It is not an automatic email trigger, and admins can't switch it off or edit it in Automatic emails. If SDC wants to say more, an admin writes a follow-up later themselves.
- **How to build it (S):**
  - Send it from all three places a membership is cancelled: `cancel_by_token` (the cancel link), an admin's cancel, and PayPal's `CANCELLED` webhook when the member cancels in PayPal.
  - Use the same key as the admin notification (`cancels:<subscription id>`), so a cancel and PayPal's echo of it send one email.
  - Send it even to people who unsubscribed, because it's about their money, not marketing (system-emails.md, "Rules for all of them").
  - The subject, heading and body are in the spec: "Your SDC membership is cancelled… You won't be charged again." The PM confirms that copy before it ships.
- **Blocked by:** SMTP set in production (see Email, above). Nothing else: cancelling already works, from #104.

### When someone cancels, admins get an email (exists, verify)

- **Exists:** the "Membership cancelled" alert in Settings, on real data. #104's cancel writes the `cancels` notification, and the 10:30 digest emails it to the admins chosen for it.
- **To verify in the smoke test:** an admin picked for "Membership cancelled" in Settings gets it in the next 10:30 digest after a test cancel.

### Gifted members show in the person panel (partly built, needs backend)

- **Exists:** on demo data, the panel's Payments tab shows a member who also paid for a gifted membership as one line, "Paid $50", with the gift's share in the detail. The Join page has the "Support gifted memberships" checkbox, behind `giftEnabled`.
- **Missing:** on real data, gifts are off. #106 left them off on purpose ("Gifted memberships stay off"), so no real payment is ever marked as a gift. Turning them on needs everything under "Before gifts go live" in [gaps/gifted-memberships.md](./gaps/gifted-memberships.md): a PayPal plan per tier with and without the gift (`tier_plans.includes_gift`), and the gift recorded on the payment.
- **How to build the panel part (S, frontend, once gifts are recorded):** an Activity line beside the join line, "Gifted a membership", from the same payment. Copy to confirm.

### Gifted members get a tag, so they can get their own automatic email (doesn't exist, needs backend)

- **Plan:**
  - When a join includes a gift, `complete_join` adds a tag to the person, for example "Gifted a membership" (name to confirm with SDC).
  - Automatic emails can already start when a tag is added ("a tag is added to a member"), so SDC then writes a gift-givers' email there. Nothing new is needed in Automatic emails.
- **Decide first:**
  - The tag's name.
  - Whether admins may rename or delete it. If someone deletes it, the next gift should make it again rather than fail. Find the tag by a fixed key, not by its name.
- **Blocked by:** gifts being on (previous item). Size S on the backend once gifts are recorded.

### PayPal integration with Meagan

Already on this list (PayPal, above). Also: #106's join flow has never run against PayPal sandbox (`createYearlyPlan`, `createSubscription` and the webhook are only typechecked). Do one sandbox join before live keys.

## Product decisions to close

- [ ] The 10 open questions in backend-needed.md, section 22.
- [ ] Every "Copy to confirm" item in the gaps files (`docs/launch/gaps/*.md`).

## Content

- [ ] **Documentation tab.** Fill in the task-based user guides in `docs/user-guide/`, which the Documentation page shows. Cover at least: adding and importing people, tags, automatic emails, the Outbox, cancel vs unsubscribe vs delete, renewal reminders and AGM notices.
- [ ] **Join page content.** Publish the real benefits and next steps on `/admin/join-page`.
- [ ] **Old Square page.** Take down the old Square membership page SDC found still live.

## Verify

- [ ] **Checks pass:** `pnpm check` (typecheck, lint, accessibility). Update tests that still expect old demo numbers (e.g. `tests/community-survey.spec.ts`).
- [ ] **Smoke test:** run the 30-minute smoke test in [qa-test-plan.md](./qa-test-plan.md) against production data, signed in as an admin.
- [ ] **Real-data walkthrough:** every admin page loads with real data, with no "We couldn't load this page" errors and no demo-only control visible.
- [ ] **Member flows end to end:** a real join through PayPal sandbox, then the welcome email, unsubscribe, resubscribe and refer.
- [ ] **Admin access:** at least two SDC admins can sign in, and the last admin can't leave.

## Handoff

- [ ] Merge `gaurav/admin-launch` to `main`, after review.
- [ ] Hand the backend list to the backend engineer.
- [ ] The QA plan and this checklist are shared with SDC (Suhanya, Sarah).
