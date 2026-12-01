# Launch

Start here. Everything needed to take the admin portal live is in this folder.

## Read in this order

1. [checklist.md](./checklist.md): what has to be true before launch, with items to tick off, and what was promised on the 1 Dec call.
2. [backend-needed.md](./backend-needed.md): every backend piece still missing, page by page, with what's already built. It wins wherever another file disagrees.
3. [migrations.md](./migrations.md): the database migrations to apply, in order, which ones sdc-dev has, and what fails without each.
4. [gaps/](./gaps/README.md): one file per admin section, with what is wired, what is hidden in production and the copy to confirm.
5. [qa-test-plan.md](./qa-test-plan.md): the test plan for the handoff, including the 30-minute smoke test.

## Background

- [client-meeting-2026-11-27.md](./client-meeting-2026-11-27.md): what SDC decided on 27 Nov and what each decision changes.
- [gifted-memberships-scope.md](./gifted-memberships-scope.md): the research behind gifted memberships, tier plans in PayPal and payments not linked to a person.

## The gaps folder

- [gaps/README.md](./gaps/README.md): the index, and the blockers in short.
- [gaps/people.md](./gaps/people.md): People.
- [gaps/tags.md](./gaps/tags.md): Tags.
- [gaps/outbox.md](./gaps/outbox.md): Outbox.
- [gaps/payments.md](./gaps/payments.md): Payments.
- [gaps/payments-connections.md](./gaps/payments-connections.md): how payments and tiers connect to the rest of the product, and the edge cases.
- [gaps/gifted-memberships.md](./gaps/gifted-memberships.md): the checklist for gifts (People, Automatic emails, PayPal plans, the webhook) and for payments not linked to a person.
- [gaps/automatic-emails.md](./gaps/automatic-emails.md): Automatic emails.
- [gaps/signup-links.md](./gaps/signup-links.md): Signup links.
- [gaps/join-page.md](./gaps/join-page.md): the Join page and tiers.
- [gaps/settings-admins.md](./gaps/settings-admins.md): Admins and Settings.
- [gaps/notifications.md](./gaps/notifications.md): Notifications (the bell).

The public join flow is [docs/backend/join.md](../backend/join.md).
