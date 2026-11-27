# Pagination

A page summary ("Showing 51–100 of 1,234") plus Previous/Next and numbered page controls, for a list too long to show at once. Each "…" opens a "Go to page" field, so a long list can be jumped into.

## Use when / Don't use when
- A list or table paged server-side (dozens to thousands of rows) where the caller already tracks the current page in the URL or in state.
- A short list that always fits on one page: the component renders nothing when `pageCount` is 1, so it's safe to always mount, but don't add it if a list can never grow past a page.
- Infinite scroll or a "Load more" button: those don't need page numbers; use a plain `Button` instead.
- Tens of thousands of rows or more: people stop paging and start filtering. Give the list search and filters first.

## API
```tsx
import { Pagination } from "@/components/ui/Pagination";
```
- `page: number`: current 1-based page.
- `pageCount: number`: total pages.
- `pageSize: number`: rows per page, used only for the summary text.
- `total: number`: total row count across all pages.
- `onPageChange: (page: number) => void`: called with the next page number (Previous, Next, a page number, or a jump from "…").

Presentational only: it doesn't read or write the URL itself. The caller decides what changing the page means (e.g. `router.replace` with an updated `page` search param) and passes the resulting `page` back down.

## Example
```tsx
function handlePageChange(page: number) {
  const params = new URLSearchParams(searchParams);
  if (page > 1) params.set("page", String(page));
  else params.delete("page");
  router.replace(`${pathname}?${params}`, { scroll: false });
}

<Pagination page={page} pageCount={pageCount} pageSize={50} total={total} onPageChange={handlePageChange} />
```

## What it shows
- Up to 7 slots, so the row keeps its width as the page changes: the first and last page always, the current page with a neighbour either side, and one "…" for each gap. With 7 pages or fewer, every number shows and there is no "…".
- Numbers in the summary use thousands separators.
- Previous and Next are disabled on the first and last page rather than hidden, so nothing moves.
- The current page is a filled box. Hover and press only darken the fill a step, and the text keeps its contrast. It does nothing when clicked.

## Jump to a page
Each "…" is a button. It opens a small popover with a "Go to page" field (hint "1 to N") and a Go button. Enter or Go jumps and closes the popover, Escape closes it without jumping. Anything that isn't a whole number from 1 to N shows "Enter a page number from 1 to N." and stays open. A jump calls `onPageChange`, so the page lands in the URL like any other change. The field accepts any page, not only the hidden ones.

## Content rules
The summary always reads "Showing X–Y of Z"; don't reword it. Button labels are "Previous"/"Next", not "Prev"/"«".

## Narrow screens
Below 768px the numbered pages are replaced by a "Page X of Y" button between Previous and Next. It opens the same "Go to page" field, so the row fits a 320px viewport and a page is still one step away.

## Accessibility
- Wrapped in a navigation region labelled "Pagination"; the summary is a polite live region, so a page change is announced.
- The current page carries `aria-current="page"` on top of its fill. Each number is labelled "Page N".
- Each "…" is a real button named for what it does: "Jump to a page between 4 and 17". It is not hidden from assistive technology.
- Targets are at least 32px, above the WCAG 2.5.8 minimum of 24px.
- The field has a visible label and its error is announced with the field. Focus moves into the field when the popover opens and returns to the "…" when it closes.
- Every state keeps 4.5:1 text contrast: rest, hover, pressed, focus, current, current hovered, light and dark.

## Don't
1. Passing a `page` outside `1..pageCount`: clamp it (as the backend query already does) before rendering.
2. Reimplementing "Showing X–Y of Z" by hand elsewhere: always go through this component so the wording and math stay consistent.
3. Using this for a list that can never exceed one page.
