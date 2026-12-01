# Search palette (Ctrl K)

Ctrl K (⌘K on a Mac), or the search icon in the sidebar header (its tooltip reads "Search (Ctrl K)"), opens a search across:
- **pages**: the sidebar's sections and Documentation
- **settings**: each row on the Settings page
- **people**: everyone on the People page
- **automatic emails**
- **actions**: Notifications (opens the bell's panel) and Sign out

Choosing a result takes you there. A setting is scrolled to, focused and tinted for a moment; a person opens their panel on People.

It runs in the admin shell (`AdminSearch` in `src/app/admin/_components/AdminSearch.tsx`), on demo data when `DEMO_DATA` is on (`src/lib/demoData.ts`).

## How it's built
- **UI:**
  - `CommandPalette` (kit, `src/components/ui/`) is a Radix dialog with cmdk inside.
  - `SearchPalette` (`src/features/search/`) decides what to search and how to rank it (`rank.ts`).
- **Pages and settings** are searched in the browser, so they show instantly.
  - Pages come from `adminNav.ts` (`adminSearchPages()`), which also holds their hidden search words.
  - Settings come from `src/features/search/settings.ts`, one entry per row on Settings. On real data it leaves out the rows Settings hides (reply-to, support, and alerts nothing writes yet).
- **People and automatic emails:**
  - `GET /api/admin-search` returns every person on the People page (id, name, email) and every automatic email (id, name).
  - The palette loads this once each time it opens and then filters in the browser. A list loaded earlier in the visit shows straight away while the fresh one loads.
  - At about 150 people this is faster and simpler than a query per keystroke. There's no debouncing, no cancelling stale requests and no escaping of user input in SQL.
  - It's a route handler, not a server action, because this Next version runs server actions one at a time.
- **Auth:** the route checks `getCurrentAdmin()` on every call, and row-level security limits both tables to admins as well. On demo data it returns the demo people and emails (`getSearchIndex()` in `src/features/search/queries.ts`, with `demo.ts`).
- **Errors:**
  - Each group (people, emails) reports success or failure on its own, so one failing doesn't hide the other.
  - Offline, the palette says pages and settings still work and offers **Try again**. It also retries by itself when the connection comes back.
- **Highlighting:**
  - A setting's link ends in `#setting-<key>`, and the Settings row has that id (`targets.ts`). After navigating, `arrive()` scrolls to the row, focuses it and sets `data-search-arrived`. The tint (`--color-selection`) is a global rule in `tokens.ts`.
  - A person's link is `/admin/people?person=<id>` (`personHref`), which opens their panel. If they're gone, People says so itself. The palette's own toast ("That person isn't on the list anymore", `onPersonMissing`) only fires for a `#person-<id>` link, which nothing builds now.
- **Recents:** the last 5 results opened, kept in this browser's localStorage (`recent.ts`). People and emails are re-checked against the fresh list, so a removed person drops out.

## Before this feature is done
- [ ] **Documentation search.** Gaurav will add searching the user guide's contents (`docs/user-guide/`, rendered at `/admin/documentation`). For now Documentation is only a page result. Likely approach: build a small index of headings at build time and add a "Documentation" group that links to `/admin/documentation#<heading>`.
- [ ] **Highlight in an automatic email.** A result opens `/admin/automatic-emails/<id>`; nothing on that page is marked. Fine as is unless Gaurav wants more.
- [ ] **More record types.** Outbox, Payments, Signup links, Tags and the Community survey are pages but their records (a scheduled email, a payment, a signup link) aren't searchable. Decide which should be, and add each as a group.
- [ ] **A signed-out session.** If the session expires while the palette is open, the route returns 401 and the palette shows that people and automatic emails couldn't load. Consider sending the person to sign in instead.
- [ ] **Scale.** If People grows past about 5,000 people (the list would pass about 500 KB), switch people to a query per keystroke. Use an `ilike` RPC on name and email with a parameterised pattern, `%`, `_` and `\` escaped, `limit 5`, debounced about 150ms and cancelled with `AbortController`. Add a `pg_trgm` GIN index only if it gets slow.
