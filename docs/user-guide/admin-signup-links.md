# Signup links

A signup link is a link to SDC's join page made for one event or campaign. Share it, or print its QR code, and Potluck counts how many people opened it and how many joined. Select **Signup links** in the sidebar to open it.

![The Signup links list, with clicks, joins and conversion for each link](img/admin-signup-links/overview.png "Each signup link shows how well it did.")

| Column | What it means |
|---|---|
| **Clicks** | This is how many times the link was opened. Every opening counts, including the same person twice. |
| **Joins** | This is how many people joined and paid through it. Each person counts once. |
| **Conversion** | This is joins as a share of clicks. |

:::dev
- **Screen:** `src/features/signup-links/SignupLinksPage.tsx`
- **Data:** view `signup_link_counts` (`supabase/migrations/20261103000000_signup_links.sql`); clicks via `record_signup_link_click` (`src/features/join/actions.ts`)
:::

## Make a link for an event
<!-- search: create link, new link, event link, campaign, qr code, poster -->

1. Select **Create link** at the top right.
2. Type the **Event name**, like "Ride for Refuge 2026".
3. Select **Create link**.

The link and its QR code appear right away.

![The Create link window, asking for the event name](img/admin-signup-links/make-a-link-for-an-event.png "Name the link after the event.")

> **Heads up:** Links can't be deleted, so their numbers stay in your records. Check the name before you create it. Include the year if the event repeats.

:::dev
- **Action:** `createSignupLink(name)` → RPC `create_signup_link` (a readable slug; a repeat name gets `-2`). Link: `<join url>/join?source=<slug>`, from `NEXT_PUBLIC_JOIN_URL`
:::

## Share a link or its QR code
<!-- search: copy link, qr code, download qr, print, share link -->

1. Select a link's name.
2. Select **Copy link** to paste it into an email or post, or **Download QR code** to print it.

To copy a link without opening it, select the copy button at the end of its line.

![A link opened, with its QR code, Download QR code and Copy link](img/admin-signup-links/share-a-link-or-its-qr-code.png "Each link has a QR code that is ready to download.")

## Download the numbers
<!-- search: export, csv, download, report -->

Select **Export CSV** at the top right for a spreadsheet of every link with its clicks and joins.

## Troubleshooting

### Clicks went up but joins didn't
<!-- search: no joins, clicks but no joins, conversion low -->

People opened the link but didn't finish paying, or joined later from the main join page (which doesn't count for the link). Compare **Joins**, not clicks, between events.

### Someone joined at the event but the link shows 0 joins
<!-- search: joined but not counted, joins zero -->

They may have paid cash (add them in **People** instead) or used a different link. Joins only count once PayPal confirms the payment, which can take a few minutes.

### I want to tag everyone who joined through a link
<!-- search: tag joins, who joined, joined through link, filter by link, signup source, people from event -->

Potluck counts who joined through each link, but it doesn't show their names yet, so you can't filter **People** by link. If you collected names at the event, [import them with a tag for the event](./admin-people.md#import-people-from-a-spreadsheet).

### I made a link with the wrong name
<!-- search: wrong name, rename link, delete link, typo -->

Links can't be renamed or deleted. Make a new one with the right name and use that.

## Related guides

:::related
- [Run a signup drive at an event](./admin-common-jobs.md#run-a-signup-drive-at-an-event) — This covers the whole job, including paper sign-up sheets.
- [Join page](./admin-join-page.md) — This shows what people see when they open the link.
:::
