# Signup links: launch gaps

Route `/admin/signup-links`. Page: `src/app/admin/signup-links/page.tsx`; UI: `src/features/signup-links/`.
The built, wired page stayed (PM approved it). The design's 24 Nov UX fixes were ported onto it.

## Wired
- List: `listSignupLinks()` (`queries.ts`) reads the view `signup_link_counts` (id, name, slug, clicks, joins), newest first. A failed read throws to the admin error boundary (Try again).
- Create: `createSignupLink` (`actions.ts`) calls RPC `create_signup_link(p_name, p_slug)`, then `revalidatePath`. The dialog shows the new link's URL and QR code.
- `?create=1` opens the create dialog (People's "Create sign-up link" goes there); closing it drops the param.
- Clicks: `/join?source=<slug>` records one per page open (`record_signup_link_click`).
- Joins: counted on the server once someone pays, with the person (`complete_join`, #106). The page can't claim one: `record_signup_link_join` is revoked.
- QR codes, Copy link and Export CSV run in the browser.
- With `NEXT_PUBLIC_DEMO_DATA=1` the page runs on `src/features/signup-links/demo.ts` (new links are kept in the browser; `?state=empty` and `?state=loading` preview those states).

## Needs backend
- **Raised column** (design only): what the people who joined through a link have paid, after PayPal fees, in whole dollars. Hidden in production and absent from the CSV. Needs `signup_link_counts.raised` (or a `signup_link_raised(link_id)` RPC) summing net payments of the people on the link's `join` events (`signup_link_events.person_id`). The design's version is in git at 31cdecd, `src/app/design/(admin)/signup-links/SignupLinksPage.tsx`; re-add the column and the CSV field there.

## Wiring to check
- Links can't be deleted (the create dialog says so); there is no delete action or RPC, matching the design.
- Set `NEXT_PUBLIC_JOIN_URL` in production to SDC's own join address once its DNS points at this app, before any QR code is printed. Unset, links use this site's own address: the Vercel project's production domain, or the page's own origin (`joinUrl` in `src/features/signup-links/links.ts`; PM, 1 Dec). `join.socialdevelopmentcentre.ca` doesn't exist.

## Migrations this section needs
`20261103000000_signup_links` (`signup_link_counts`, `create_signup_link`). Joins are counted by `20261130000000_join`.

## Copy to confirm
- QR drawing failed: "Couldn’t draw the QR code." with a Try again button (new; the design has no failed-QR state).
