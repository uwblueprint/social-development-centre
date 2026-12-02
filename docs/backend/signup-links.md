# Signup links: backend

How `/admin/signup-links` and the join steps at `/join` store links and count what they bring in.
Decisions and their rationale: [docs/decisions/signup-links.md](../decisions/signup-links.md). PRD:
Automatic Tags & Signup Links (Notion).

A link is made for one event. People open `/join?source=<slug>`, fill in the form, pay through PayPal and
land on `/join/thank-you` ([join.md](./join.md)). Each link counts how many opened it (clicks) and how many
paid and became members (joins).

The screens use `SignupLink` from `src/features/signup-links/links.ts`.

## Storage
`supabase/migrations/20261103000000_signup_links.sql`.

`public.signup_links`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` primary key | |
| `name` | `text not null` | The event name as typed, trimmed, 1–500 characters. Can be corrected from the dashboard; the app has no rename. |
| `slug` | `text not null unique` | Lowercase letters and digits joined by single hyphens. **Never changes:** a trigger (`signup_links_keep_slug`) refuses any update to `slug` or `id`, dashboard included, because printed QR codes carry it. |
| `created_at` | `timestamptz not null` | Newest first on the screen. |
| `created_by` | `uuid` → `people` | The admin who made it. |

`public.signup_link_events`: one row per click or join.

| Column | Type | Notes |
|---|---|---|
| `id` | `bigint` identity | |
| `link_id` | `uuid not null` → `signup_links` | |
| `kind` | `text not null` | `click` or `join`. |
| `visit_id` | `uuid not null` | A random id the join page makes on each load. `startJoin` saves it in `join_requests`, so the join is tied to the same visit. Not a person. Unique per `(link_id, kind, visit_id)`, so a retried request adds nothing. |
| `person_id` | `uuid` → `people`, nullable | Set on joins by `complete_join`. A partial unique index counts one join per person per link. |
| `at` | `timestamptz not null` | So a date range can be added later. |

`public.signup_link_counts` (view, security invoker): every link with `clicks` and `joins`. The
screen computes conversion (joins ÷ clicks) itself and shows "–" when `clicks` is 0.

**Row-level security:** admins (`is_admin()`) can read both tables and the view. Nobody can insert,
update or delete directly; every write goes through the functions below.

## Reading
`listSignupLinks()` in `src/features/signup-links/queries.ts`: every link, newest first,
`{ id, name, slug, clicks, joins }`.

## Creating
Server action `createSignupLink(prevState, formData)` in `src/features/signup-links/actions.ts`,
returning `ActionState<SignupLink>`. One field, `eventName` (required, trimmed, at most 500 characters);
a missing or too-long name comes back as `fieldErrors.eventName`.

It makes the slug with `slugify()` (accents stripped, lowercased, anything else collapsed to `-`, or
`link` if nothing is left) and calls `public.create_signup_link(p_name text, p_slug text)`, which is
admin-only, takes a lock so two admins can't race, adds `-2`, `-3` and so on when the slug is taken,
and returns the new row. The dialog then shows the URL and QR code; the QR image is drawn in the
browser (`qrcode`).

The URL is built from the slug with `signupLinkUrl()` (`links.ts`). Its base is `NEXT_PUBLIC_JOIN_URL`. Unset, it's
the address the admin has the portal open on (links are only built in the browser), not the domain Vercel reports
for the project. A slug made from a name is at most 60 characters, cut at a word. Set `NEXT_PUBLIC_JOIN_URL` once SDC's own domain points at this app: printed
QR codes carry the address.

## Counting
`/join` is public: no sign-in.

- **Click:** after the join page (`/join?source=<slug>`) has shown, `SignupLinkClick`
  (`src/features/join/SignupLinkClick.tsx`) calls the `recordSignupLinkClick` server action, which calls
  `public.record_signup_link_click(p_source text, p_visit_id uuid)`, so link previews aren't counted and a failed write never
  stops anyone joining. An unknown, missing or malformed `source` records nothing. Each load makes a new
  visit id, so reloads count as clicks.
- **Join:** counted on the server by `complete_join` once the person has paid, with their `person_id`,
  so it counts once per person per link and the page can't claim one ([join.md](./join.md)).
  `record_signup_link_join` still exists but nobody can call it (`20261130000000_join.sql` revokes it).

**Not protected against:** someone scripting fake clicks with made-up visit ids. The counts are a
guide for which events to repeat, not an audit; rate limiting can come later if it matters.
