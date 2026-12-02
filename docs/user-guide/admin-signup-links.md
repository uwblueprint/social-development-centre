# Signup links

A signup link is a link to SDC's join page, made for one event or campaign. Print its QR code on a poster or share the link, and Potluck counts how many people opened it and how many joined. Select **Signup links** in the sidebar to open it.

![The Signup links list, with clicks, joins and conversion for each link](img/admin-signup-links/overview.png)

The list shows, for each link:

- **Clicks**: how many times the link was opened.
- **Joins**: how many people joined and paid through it.
- **Conversion**: joins as a share of clicks.

:::dev
- **Screen:** `src/features/signup-links/SignupLinksPage.tsx`; page `src/app/admin/signup-links/page.tsx`
- **Data:** `listSignupLinks` in `src/features/signup-links/queries.ts` → view `signup_link_counts` (`supabase/migrations/20261103000000_signup_links.sql`)
- **Clicks:** `recordSignupLinkClick` in `src/features/join/actions.ts` → RPC `record_signup_link_click` (every page load counts, including reloads)
- **Joins:** counted once PayPal confirms, once per person
- **More:** `docs/backend/signup-links.md`
:::

## Make a link for an event

1. Select **Create link** at the top right.
2. Type the **Event name**, like "Ride for Refuge 2026".
3. Select **Create link**.

The link and its QR code appear right away.

![The Create link window, asking for the event name](img/admin-signup-links/make-a-link-for-an-event.png)

> **Heads up:** Links can't be deleted once they're made, so their counts stay in your records. Check the name before you create it.

:::dev
- **Screen:** `src/features/signup-links/CreateLinkDialog.tsx`; `?create=1` opens it
- **Action:** `createSignupLink(name)` in `src/features/signup-links/actions.ts` → RPC `create_signup_link` (makes a readable slug; a repeat name gets `-2`)
- **Link:** `<join url>/join?source=<slug>`; the join address comes from `NEXT_PUBLIC_JOIN_URL`
:::

## Share a link or its QR code

1. Select a link's name in the list.
2. Select **Copy link** to paste it into an email or social post, or **Download QR code** to print it.

To copy a link without opening it, select the copy button at the end of its line.

![A link opened, with its QR code, Download QR code and Copy link](img/admin-signup-links/share-a-link-or-its-qr-code.png)

:::dev
- **Screen:** `src/features/signup-links/LinkDialog.tsx`; QR drawn in the browser (`qrcode` package, `src/features/signup-links/useLinkActions.ts`)
:::

## Download the numbers

Select **Export CSV** at the top right for a spreadsheet of every link with its clicks and joins.

:::dev
- **In the browser:** `src/features/signup-links/csv.ts`
:::

## Common questions

**Does reloading the page count as another click?**
Yes. Clicks count every time the link is opened, so use **Joins** to see how many people it really brought in.

**Someone opened the link but joined later from the main join page. Does it count?**
Only joins made through the link itself count.

## Related guides

- [Join page](./admin-join-page.md)
- [Payments](./admin-payments.md)
