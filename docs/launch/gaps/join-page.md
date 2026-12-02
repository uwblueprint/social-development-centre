# Join page: backend

Admins edit what the member join page says and the tiers it offers: the heading and subheading, the membership benefits, the "What happens next" steps on the thank-you page, and the tiers (name and yearly amount). One version for everyone: no channels.

- Editor: the **Join page** section in the sidebar, `/admin/join-page` (`src/app/admin/join-page/`). Old `/admin/signup-links?tab=join` and `/admin/payments?tab=tiers` links redirect there. UI: `src/features/join-page/` (`JoinPageEditor.tsx`; `model.ts` has the types, limits and checks).
- Readers: `/join` (heading, subheading, benefits, tiers) and `/join/thank-you` (steps), which use Justin's design components from `src/app/design/membership/`, and the design pages themselves (`/design/membership`, `/design/membership/paypal`, `/design/membership/welcome`, `pnpm dev` only). All read through `getJoinPage()` in `src/features/join-page/queries.ts`. Paying on `/join` is [docs/backend/join.md](../../backend/join.md).

## Status

**Built.** `supabase/migrations/20261128000400_join_page.sql`, applied on sdc-dev; production unknown ([migrations.md](../migrations.md)). Tests: `supabase/tests/join_page.test.sql` (`supabase/tests/run.sh`). Until it's applied, `/admin/join-page` shows "Couldn't load the join page" on real data and the join pages show today's copy.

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

- **Welcome** (`/join`, design `/design/membership`): the heading and subheading, the website's welcome. The subheading shows exactly as the admin wrote it, price sentence included; nothing is added after it (PM, 1 Dec). Today's default ends "Join for $10 to $50 a year, whatever you can afford.", so the admin edits it when the tiers' prices change. Referral and event links keep their personal greeting (with the tiers' price range in bold); social keeps its own heading over the subheading.
- **Benefits:** on the welcome and beside the form, in the order published.
- **Tiers:** the form's tier choices, in the order published. The order summary says "1 year · Auto-renews". Pay sends the tier's id; the server reads its price.
- **What happens next** (`/join/thank-you`, design `/design/membership/welcome`): the steps in order. With 0 steps the section, and the line under it, is left out. On the design's thank-you page, today's first step names the email they typed; an edited step shows as written.

## Tier rules (Payments' rules, kept)

- Removing a tier archives it: new members can't choose it; people on it keep it.
- A new name or amount applies to new members only. `update_tier` changes the price in place; the join flow makes a new PayPal plan the first time someone picks the new price (`tier_plans`), and existing subscribers keep paying what their plan charges. A rename doesn't rename the PayPal plan, and a removed tier's plan stays active in PayPal ([backend-needed.md](../backend-needed.md), section 8, item 2). Price history for Payments' breakdowns is section 6, item 8 there.
- There's no way to bring back a removed tier yet (no `unarchive_tier`).
- Swapping or rotating tiers' names in one publish works (`20261202002010_swap_tier_names.sql`): tiers being renamed take a stand-in name first, inside the same transaction.

## Community photo (demo data only)

The photo at the top of the referral page, and its alt text. One photo for the whole organization: any admin can replace it, and it changes for everyone. It moved here from Settings on 28 Nov: on `/admin/join-page` it's the section right after Heading and Subheading (the page's banner photo), and it's part of the draft: picking, replacing or removing a photo, or editing its alt text, shows Publish; Publish makes it live; Ctrl+Z undoes it.

- Frontend: `src/features/join-page/PhotoControls.tsx` (the controls), `src/features/join-page/communityPhoto.ts` (the demo seam to replace: `uploadCommunityPhoto`, `saveCommunityPhoto`, `currentCommunityPhoto`).
- **Hidden in production.** Only `JoinPageDemo` passes the editor's `photo` prop; `JoinPageLive` passes none, so the section isn't shown. Connecting it: implement the three functions below, then pass `photo={{ published: await getCommunityPhoto(), save: saveCommunityPhoto }}` from the real page.
- **Where it shows today:** nowhere outside the editor. The referral page banner (`src/features/referrals/SplitLayout.tsx`, and the design copy) still uses the static `referral-photo.jpg`, and Justin's join page uses its own static `join-photo.jpg` (`src/app/design/membership/PhotoPanel.tsx`). Both should read `getCommunityPhoto()` and fall back to their static photo.


### Storing it
- A Supabase Storage bucket, e.g. `community-photos`. Admins write; anyone reads, since the referral page is public.
- A one-row settings record for the current photo: `path` (the object in the bucket), `file_name`, `alt` (text, at most 250 characters, may be empty), `updated_by` (people id), `updated_at`.
- Accept JPEG, PNG and WebP up to 5 MB. Check both on the server too: the browser check is only for quick feedback.

### Uploading and replacing
- Two steps, matching the page: picking a file uploads it straight away so it can be previewed, and only **Publish** makes it the live photo.
  - Upload: `uploadCommunityPhoto(file)` puts the file in the bucket under a new name (never overwriting the live one) and returns a URL to preview. Errors: wrong type, too large, or anything else. The page shows "Choose a JPG, PNG or WebP image.", "Choose an image under 5 MB." or "The photo didn’t upload. Try again."
  - Save: server action `saveCommunityPhoto({ path, alt })` returning `ActionState`. It points the settings record at the new file and the alt text in one write, then deletes the old file. Alt text alone can change without a new file.
  - Remove: **Remove photo** on the photo, then Publish, calls `saveCommunityPhoto(null)`: it clears the record and deletes the file. The banner then shows whatever the no-photo fallback is (open question below).
- Admins only, enforced on the server (the same check as the rest of `/admin`).
- Uploads that were never saved (the admin left the page) get cleaned up, e.g. a daily job removing files no record points to that are over a day old.
- Revalidates the referral page so the new photo shows straight away.

### Serving it
- `getCommunityPhoto()` returns `{ url, alt }` or `null`. The referral page banner and the Join page editor both read it.
- The referral page uses the stored alt text on the banner image.
- Open: what the banner shows before anyone uploads a photo. Keeping today's static photo as the fallback is the simplest answer.
- Serve it through `next/image` (add the Supabase Storage host to `images.remotePatterns`) so the banner gets resized copies, not the 5 MB original.
- Publish saves the photo first, then the content and tiers; if the photo fails, nothing else is published and the editor says "Couldn't publish. Your changes are still here".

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
- Community photo: section "Community photo", hint "The photo at the top of the referral page"; the upload and error strings are Settings' as they were ("Upload", "or drag and drop a photo here", "Drop the photo to upload it", "JPG, PNG or WebP, up to 5 MB", "Replace photo", "Remove photo", "Alt text", "Choose a JPG, PNG or WebP image.", "Choose an image under 5 MB.", "The photo didn’t upload. Try again.").
- Hover hints (tooltips, not on the page): on Membership benefits "3 to 5 benefits"; on What happens next "Up to 3 steps, on the page they see after paying. With none, this part is left out"; on Tiers "Yearly amounts in dollars. A new cost applies to new members only. People on a removed tier keep it" (the middle sentence is Payments').
