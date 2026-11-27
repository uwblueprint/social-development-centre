# Signup links: launch gaps

Route `/admin/signup-links`. Page: `src/app/admin/signup-links/page.tsx`; UI: `src/features/signup-links/`.
The built, wired page stayed (PM approved it). The design's 24 Nov UX fixes were ported onto it.

## Wired
- List: `listSignupLinks()` (`queries.ts`) reads the view `signup_link_counts` (id, name, slug, clicks, joins), newest first. A failed read throws to the admin error boundary (Try again).
- Create: `createSignupLink` (`actions.ts`) calls RPC `create_signup_link(p_name, p_slug)`, then `revalidatePath`. The dialog shows the new link's URL and QR code.
- `?create=1` opens the create dialog (People's "Create sign-up link" goes there); closing it drops the param.
- QR codes, Copy link and Export CSV run in the browser.
- With `NEXT_PUBLIC_DEMO_DATA=1` the page runs on `src/features/signup-links/demo.ts` (new links are kept in the browser; `?state=empty` and `?state=loading` preview those states).

## Needs backend
- **Raised column** (design only): what the people who joined through a link have paid, after PayPal fees, in whole dollars. Hidden in production and absent from the CSV. Needs `signup_link_counts.raised` (or a `signup_link_raised(link_id)` RPC) summing net payments of people whose join `source` is the link's slug. The design's version is in git at 31cdecd, `src/app/design/(admin)/signup-links/SignupLinksPage.tsx`; re-add the column and the CSV field there.

## Wiring to check
- Links can't be deleted (the create dialog says so); there is no delete action or RPC, matching the design.
- `NEXT_PUBLIC_JOIN_URL` must be unset in production so QR codes point at `https://join.socialdevelopmentcentre.ca/join`.

## Migrations this section needs
None beyond those already applied (`signup_link_counts`, `create_signup_link`).

## Copy to confirm
- QR drawing failed: "Couldn’t draw the QR code." with a Try again button (new; the design has no failed-QR state).
- Download QR code, disabled while the code draws: "The QR code is still drawing." (new). If drawing failed: "The QR code couldn’t be drawn." (new).
- Export CSV on an empty list is disabled with no reason (`disabledReason` null): no existing copy fits. Needs a reason from the PM.
