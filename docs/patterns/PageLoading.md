# PageLoading

A route's loading state: the page title (or a bar when it isn't known) above placeholder rows, marked `aria-busy` with a polite "Loading" status.

## Use when
- Every route that reads data gets a `loading.tsx` returning `<PageLoading title={…} />`. Without one, Next keeps the old page on screen until the new one is ready, so a sidebar click looks ignored.
- `narrow` for centred 640px pages. The title uses the real `ListPageHeader`, so it sits exactly where the loaded page puts it.

## Where
- `src/app/admin/loading.tsx` covers any admin page without its own.
- Admins, Automatic emails, Community survey, Join page, Outbox, Payments, People, Settings, Signup links and Tags have titled ones (`src/app/admin/<section>/loading.tsx`).
