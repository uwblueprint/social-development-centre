# Join page: backend

Admins edit what the member join page says and the tiers it offers: the heading and subheading, the membership benefits, the "What happens next" steps on the thank-you page, and the tiers (name and yearly amount). One version for everyone: no channels.

- Editor: the **Join page** section in the sidebar, `/admin/join-page` (`src/app/admin/join-page/`). Old `/admin/signup-links?tab=join` and `/admin/payments?tab=tiers` links redirect there. UI: `src/features/join-page/` (`JoinPageEditor.tsx`; `model.ts` has the types, limits and checks).
- Readers: `/join` (heading, subheading, benefits), `/join/thank-you` (steps), and Justin's design at `/design/membership` (also the tier choices and the price range), `/design/membership/paypal` and `/design/membership/welcome`. All read through `getJoinPage()` in `src/features/join-page/queries.ts`.

## Status

**Built, not applied.** `supabase/migrations/20261128000000_join_page.sql`. Tests: `supabase/tests/join_page.test.sql` (written in the style of the others; not run here, since this machine has no local Postgres: run `supabase/tests/run.sh supabase/tests/join_page.test.sql`). Apply it after the migrations before it (README, "Migrations to apply"), then `notify pgrst, 'reload schema';`. Until it's applied, `/admin/join-page` shows "Couldn't load the join page" on real data and the join pages show today's copy.

On demo data, Publish keeps everything in the dev server's memory (`store.ts`) and the join pages show it straight away.

## Database

### Table `public.join_page` (one row)

| Column | Type | Notes |
|---|---|---|
| `id` | `boolean primary key default true check (id)` | Only ever one row. |
| `content` | `jsonb not null` | `JoinPageContent` in `model.ts`, stored trimmed. |
| `published_at` | `timestamptz not null default now()` | |
| `published_by` | `uuid references public.people (id) on delete set null` | `current_person_id()` |

No row means nothing has been published: readers show today's copy (`DEFAULT_JOIN_PAGE`). RLS on and no policies: everything goes through the functions below. The last publish wins; there's no history.

Tiers stay in `public.tiers` (`20261117000000_membership_tiers.sql`).

### `get_join_page() returns jsonb` (public)

`{ "content": <the row's content or null>, "published_at": <or null>, "tiers": [{ "id", "name", "price_cad" }] }`, tiers being every tier still offered, in their stored order. `security definer`, granted to anon and authenticated: the join pages are signed out. Tiers carry only what the page shows.

### `publish_join_page(p_content jsonb, p_tiers jsonb default null) returns timestamptz` (admins)

1. `is_admin()` or `42501`.
2. `join_page_content_valid(p_content)` or `22023`.
3. If `p_tiers` isn't null: 1 to 6 tiers, each `{ "id": an offered tier's id or null for a new one, "name": 1–60 characters, "price_cad": whole dollars 1–100,000 }`, names unique ignoring case and spaces, ids not repeated; otherwise `22023`. Then, in the same transaction:
   - offered tiers left out of the list: `archive_tier` (people on them keep them);
   - each tier: `update_tier` (with an id) or `add_tier` (without, which puts it last); a clash raises `23505`.
   - No reordering: nothing on the page moves (PM, 28 Nov). Tiers keep their stored order, so the editor, `/join` and the design pages show the same order. Benefits and steps are published in the editor's order, which is the order they were added.
4. Upserts the row, trimmed, with `published_by`. Returns `published_at`.

Anything that fails rolls the whole publish back: content and tiers change together or not at all.

### Rules (the same as `validate()`, `validateTiers()` and `LIMITS` in `model.ts`)

| Field | Required | Max |
|---|---|---|
| `heading` | yes | 50 |
| `subheading` | yes | 160 |
| `benefits` | 3 to 5 items | |
| `steps` | 0 to 3 items | |
| item `name` (benefits and steps) | yes | 40 |
| benefit `description` | yes | 100 |
| step `description` | yes | 120 |
| item `id` | yes, unique within its list | 64 |
| item `icon` | yes, matches `^[A-Z][A-Za-z0-9]*$` | 64 |
| tiers | 1 to 6 | |
| tier `name` | yes, unique among the list | 60 |
| tier `price_cad` | whole dollars, at least 1 (the editor accepts "$25", "25" and "25.00", People's `parseAmount`) | 100,000 |

Icons are lucide-react names. The database only checks the format; the publish action also checks the name exists (`isIconName`), and readers draw an unknown name as a plain dot, so a removed icon never breaks the page. No other keys are allowed in `content` or in an item.

## The app

- `loadJoinPage()` (`queries.ts`): calls `get_join_page`. The admin page shows "Couldn't load the join page" with Try again if it fails (editing today's copy and publishing it would overwrite what's live).
- `getJoinPage()`: the same for the member-facing pages, but never fails: on an error it returns today's copy and no tiers, and the design page then shows its placeholder plans.
- `publishJoinPage(content, tiers)` (`actions.ts`): checks again, `requireAdmin()`, calls `publish_join_page`. `42501` → signed out, `23505` → "Another tier already has this name", `22023` → "Some fields can't be published yet". Then revalidates `/join`, `/design/membership`, `/admin/join-page` and `/admin/payments`.
- After a publish the page reloads, so new tiers get their ids, and the editor starts again from them (so they aren't added twice).

## How the join pages use it

- **Welcome** (`/join`, design `/design/membership`): the heading and subheading. On Justin's design they're the website's welcome; the price sentence ("Join for $5 to $60 a year, whatever you can afford.") follows the subheading, from the lowest and highest tier. Referral and event links keep their personal greeting; social keeps its own heading over the subheading.
- **Benefits:** on the welcome and beside the form, in the order published.
- **Tiers:** the form's tier choices, in the order published; the PayPal stand-in and the thank-you page look the chosen one up by id.
- **What happens next** (`/join/thank-you`, design `/design/membership/welcome`): the steps in order. With 0 steps the section, and the line under it, is left out. On the design's thank-you page, today's first step names the email they typed; an edited step shows as written.

## Tier rules (Payments' rules, kept)

- Removing a tier archives it: new members can't choose it; people on it keep it.
- A new name or amount applies to new members only. Today `update_tier` changes the price in place; existing subscribers keep paying what their PayPal plan charges. Price history for Payments' breakdowns is BACKEND-NEEDED section 6, item 8.
- There's no way to bring back a removed tier yet (no `unarchive_tier`).
- Swapping two tiers' names in one publish fails with the name-clash message (`update_tier` meets the unique index half-way); publish twice instead.

## Wiring to check

- Leaving the page (the sidebar, Back, closing the browser tab) drops unpublished changes without asking. Nothing is saved until Publish. Ctrl+Z and Ctrl+Y undo and redo.
- Two admins publishing at once: the last publish wins.

## Copy to confirm

- Info tooltip, the PM's words as given: "When a member joins, edit the membership benefits and memberships when they try to join." ("and memberships" may have meant "and what happens next".)
- Sidebar: "Join page", tooltip "What people see when they join SDC."
- Buttons: "Publish" / "Publishing…", "Add benefit", "Add step", "Add tier". Icon-only with a tooltip: "Remove".
- Field labels "Heading", "Subheading". Rows have no visible labels: placeholders "Name", "Description" and "Amount", and screen-reader names like "Name of benefit 1", "Yearly amount of tier 1".
- Section: "Tiers".
- Errors: "Write a heading", "Write a subheading", "Name the benefit", "Describe the benefit", "Name the step", "Describe the step", "Keep it to {n} characters", "Couldn't publish. Your changes are still here", "Couldn't load the join page", "Some fields can't be published yet. Check the ones marked", and the session message from the State lab rules. Tier errors reuse Payments': "Enter a name up to 60 characters", "Enter a whole dollar amount above 0", "Another tier already has this name".
- Toast: "Published the join page", "People who join from now see it".
- Icon picker: "Search icons", "Suggested", "All icons", "No icons match “{query}”".
- Hover hints (tooltips, not on the page): on Subheading "The price range follows it"; on Membership benefits "3 to 5 benefits"; on What happens next "Up to 3 steps, on the page they see after paying. With none, this part is left out"; on Tiers "Yearly amounts in dollars. A new cost applies to new members only. People on a removed tier keep it" (the middle sentence is Payments').
