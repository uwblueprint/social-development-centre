# Join page content: launch gaps

Admins edit what the member join page says: its heading and subheading, the membership benefits, and the "What happens next" steps on the thank-you page. One version for everyone: no tiers, no channels.

- Editor: the **Join page** section in the sidebar, `/admin/join-page` (`src/app/admin/join-page/`). The old `/admin/signup-links?tab=join` redirects there. UI: `src/features/join-page/` (`JoinPageEditor.tsx`, `model.ts` has the types, limits and checks).
- Readers: `/join` (heading, subheading, benefits), `/join/thank-you` (steps), and Justin's design at `/design/membership` and `/design/membership/welcome`. All read through `getJoinPage()` in `src/features/join-page/queries.ts`.

## Today

- **Demo data:** the editor works fully. Publish stores the content in the dev server's memory (`store.ts`) and the join pages show it straight away. A restart forgets it.
- **Production:** there's no storage, so the **section is hidden**: its sidebar entry is `demoOnly` in `adminNav.ts`, and `/admin/join-page` is a 404 without demo data. Every join page shows today's copy (`DEFAULT_JOIN_PAGE` in `model.ts`). Nothing is faked.

## Needs backend

### Table: `join_page` (one row)

| Column | Type | Notes |
|---|---|---|
| `id` | `boolean primary key default true check (id)` | Only ever one row. |
| `content` | `jsonb not null` | The shape below. |
| `published_at` | `timestamptz not null default now()` | |
| `published_by` | `uuid references auth.users(id) on delete set null` | |

No row means "nothing published": readers show today's copy. RLS on, no policies: everything goes through the two functions below. No history table is needed for launch (the last publish wins).

`content` is exactly `JoinPageContent` in `model.ts`:

```json
{
  "heading": "Your community, your say",
  "subheading": "SDC members shape local work on housing, poverty and climate.",
  "benefits": [{ "id": "vote", "icon": "Vote", "name": "Vote for SDC's board", "description": "Elect the board, or run for it yourself." }],
  "steps": [{ "id": "email", "icon": "Mail", "name": "Check your email", "description": "We sent your receipt and a sign-in link to your email address." }]
}
```

### RPC `get_join_page()` (public read)

- `returns table (content jsonb, published_at timestamptz)`, `language sql stable security definer set search_path = ''`.
- Granted to `anon` and `authenticated`: the join pages are signed out.
- Returns no row before the first publish.

### RPC `publish_join_page(p_content jsonb)` (admin)

- `returns timestamptz` (the new `published_at`), `language plpgsql security definer set search_path = ''`.
- `if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;`
- Validates, then upserts the one row (`on conflict (id) do update`), setting `published_by = auth.uid()`.
- Any rule broken: `raise exception 'Invalid join page' using errcode = '22023';`. The UI checks the same rules first, so this only guards against a stale or hand-made request.
- Granted to `authenticated` only.

### Rules (the same as `validate()` and `LIMITS` in `model.ts`)

Text is trimmed before checking and stored trimmed. Lengths are characters.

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

Icons are lucide-react names (PascalCase, as exported). The database only checks the format; the publish action also checks the name exists (`isIconName`), and readers draw an unknown name as a plain dot, so a removed icon never breaks the page. No other keys are allowed in `content` or in an item.

## Connecting it

1. `getJoinPage()` (`queries.ts`): call `get_join_page`, pass `content` to `readContent()` (it falls back to today's copy for a missing or broken row) and return `published_at`. On a read error, log it and return today's copy, so the page people pay on never fails because of this.
2. `publishJoinPage()` (`actions.ts`): after `requireAdmin()`, call `publish_join_page`. On `22023` return the "invalid" message; on anything else, "Couldn't publish. Your changes are still here". Then `revalidatePath("/join", "layout")` as the demo branch does.
3. `src/app/admin/join-page/page.tsx`: replace the `notFound()` with `requireAdmin()`, load `getJoinPage()` and render `<JoinPageEditor published={content} publish={publishJoinPage} />` (a small client wrapper calling `router.refresh()` on publish, like `JoinPageDemo`).
4. `src/app/admin/_components/adminNav.ts`: remove `demoOnly` from the Join page entry, so the sidebar shows it in production.

## How the join pages use it

- **Welcome** (`/join`, design `/design/membership`): the heading and subheading. On Justin's design the heading and subheading are the website's welcome; the price sentence "Join for $5 to $60 a year, whatever you can afford." always follows the subheading, from the tiers. Referral and event links keep their personal greeting; social keeps its own heading over the subheading.
- **Benefits:** on the welcome and beside the form, in the order published.
- **What happens next** (`/join/thank-you`, design `/design/membership/welcome`): the steps in order. With 0 steps the section, and the line under it, is left out.
- On the design's thank-you page, today's first step names the email they typed. An edited step shows exactly as written.

## Wiring to check

- Leaving the page (the sidebar, Back, closing the browser tab) drops unpublished changes without asking. Nothing is saved until Publish.
- Two admins publishing at once: the last publish wins. No conflict check for launch.

## Copy to confirm

- Info tooltip, the PM's words as given: "When a member joins, edit the membership benefits and memberships when they try to join." ("and memberships" may have meant "and what happens next".)
- Sidebar: "Join page", tooltip "What people see when they join SDC."
- Buttons: "Publish" / "Publishing…". Icon-only with tooltips: "Add benefit", "Add step", "Remove".
- Field labels "Heading", "Subheading". Benefit and step rows have no visible labels: placeholders "Name" and "Description", and screen-reader names like "Name of benefit 1".
- Errors: "Write a heading", "Write a subheading", "Name the benefit", "Describe the benefit", "Name the step", "Describe the step", "Keep it to {n} characters", "Couldn't publish. Your changes are still here", "Couldn't load the join page".
- Toast: "Published the join page", "People who join from now see it".
- Icon picker: "Search icons", "Suggested", "All icons", "No icons match “{query}”".
- Hover hints (tooltips, not on the page): on Subheading "The price range follows it"; on Membership benefits "3 to 5 benefits"; on What happens next "Up to 3 steps, on the page they see after paying. With none, this part is left out".
