"use client";

import * as React from "react";
import { css, keyframes, styled } from "next-yak";
import { ArrowDown, ArrowUp, ChevronsUpDown, ListFilter, LoaderCircle } from "lucide-react";
import { Button } from "./Button";
import { Checkbox } from "./Checkbox";
import { Icon } from "./Icon";
import { SearchField } from "./SearchField";
import { Popover, PopoverActions, PopoverContent, PopoverTrigger } from "./Popover";

export type SortDirection = "asc" | "desc";

export interface TableSort {
  /** A column's `sortKey`. */
  key: string;
  direction: SortDirection;
}

/**
 * Screen-reader text a sortable header adds after its label. The owner edits it here.
 * The header's accessible name reads "{label}, sorted ascending. Select to sort descending" or "{label}. Select to sort".
 */
export const tableSortCopy = {
  sorted: (direction: SortDirection, next: SortDirection) =>
    `, sorted ${direction === "asc" ? "ascending" : "descending"}. Select to sort ${next === "asc" ? "ascending" : "descending"}`,
  unsorted: ". Select to sort",
} as const;

/** Copy for column-header filters. The owner edits it here. */
export const tableFilterCopy = {
  trigger: (label: string, selected: number) => (selected > 0 ? `Filter ${label}, ${selected} selected` : `Filter ${label}`),
  legend: (label: string) => `Show ${label.toLowerCase()}`,
  /** NEW, NEEDS APPROVAL: search inside a long filter list, and its empty result. */
  search: (label: string) => `Search ${label.toLowerCase()}s`,
  noMatches: "Nothing matches that search.",
  /** Selects every option (no filtering) without closing; Apply still commits. */
  clear: "Clear",
  apply: "Apply",
} as const;

/**
 * The sort after selecting `column`'s header: its default direction when it isn't the active column
 * (`asc` unless the column says otherwise), the reverse direction when it is.
 */
export function nextTableSort(current: TableSort | undefined, column: { sortKey: string; defaultSortDirection?: SortDirection }): TableSort {
  if (current?.key === column.sortKey) {
    return { key: column.sortKey, direction: current.direction === "asc" ? "desc" : "asc" };
  }
  return { key: column.sortKey, direction: column.defaultSortDirection ?? "asc" };
}

export interface TableColumn<T> {
  /** Unique key for the column; also used as the React key for its header/body cells. */
  key: string;
  header: React.ReactNode;
  render: (row: T) => React.ReactNode;
  align?: "left" | "right";
  /**
   * Makes the header a sort button (needs the table's `onSortChange`). The key the page sorts by,
   * usually the server's sort param value.
   */
  sortKey?: string;
  /** Direction on first select: `"asc"` (default) for text, `"desc"` for dates and "most first" numbers. */
  defaultSortDirection?: SortDirection;
  /**
   * A filter in the column header: a small filter icon next to the label opens a checkbox list.
   * Controlled: the page keeps `selected` (usually in the URL) and filters the rows itself.
   */
  filter?: TableColumnFilter;
  /**
   * Whether this row has nothing to show in the column (e.g. no tags). When every row is empty, the
   * column (header and cells) is hidden. A column with an active filter always shows.
   */
  isEmpty?: (row: T) => boolean;
  /**
   * A fixed CSS width, e.g. `"240px"` (including the cell padding). The column is exactly this wide and
   * clips content that doesn't fit (use `TruncatedText` or `TruncatedEmail` in the cell for an
   * ellipsis). Columns without a width size to their content; when every column has one, the table
   * uses `table-layout: fixed`.
   */
  width?: string;
}

export interface TableColumnFilter {
  /** The column's name in the filter's accessible name and heading, e.g. "Status". */
  label: string;
  /**
   * `count` is how many records have that value; shown muted after the option label. `display` replaces the label's text
   * in the list (e.g. a `Tag` in its colour); `label` still names the option for search and assistive tech.
   */
  options: { value: string; label: string; count?: number; display?: React.ReactNode }[];
  selected: string[];
  onChange: (values: string[]) => void;
  /**
   * The selection the page starts with (e.g. every status but Unsubscribed). The filter only reads as
   * active, and only keeps an `isEmpty` column visible, when `selected` differs from it. None selected
   * and all selected both mean "no filtering". Default: no filtering.
   */
  defaultSelected?: string[];
}

/** None selected and every option selected both mean "no filtering"; normalized to `null`. */
function effectiveSelection(selected: string[], options: TableColumnFilter["options"]): Set<string> | null {
  if (selected.length === 0 || options.every((o) => selected.includes(o.value))) return null;
  return new Set(selected);
}

/** A filter is active when its selection differs from its default. */
function isFilterActive(filter: TableColumnFilter | undefined): boolean {
  if (!filter) return false;
  const current = effectiveSelection(filter.selected, filter.options);
  const base = effectiveSelection(filter.defaultSelected ?? [], filter.options);
  if (!current || !base) return current !== base;
  return current.size !== base.size || [...current].some((v) => !base.has(v));
}

/** How many options the filter narrows to; 0 when it doesn't filter (none or all selected). */
function filterCount(filter: TableColumnFilter): number {
  return effectiveSelection(filter.selected, filter.options)?.size ?? 0;
}

export interface TableProps<T> {
  columns: TableColumn<T>[];
  rows: T[];
  /** Stable React key per row. */
  getRowId: (row: T) => string;
  /** Makes the whole row open a detail view: focusable, and Enter activates it, same as a click. */
  onRowClick?: (row: T) => void;
  /**
   * Default true: a row with `onRowClick` is a tab stop and Enter activates it. Pass false when the row
   * holds its own focusable control that does the same thing (a name button stretched over the row);
   * the row then only takes the mouse click.
   */
  rowFocusable?: boolean;
  /** Keeps the header row visible while the body scrolls. Wrap the table in a container with its own `max-height` and `overflow-y: auto`. */
  sticky?: boolean;
  /** Rendered instead of the table when `rows` is empty (e.g. an `EmptyState`). */
  empty?: React.ReactNode;
  /** With no rows, keep the column headings and show `empty` below them, instead of replacing the whole table. */
  emptyBelowHeader?: boolean;
  /** The active sort, controlled. The page does the sorting (usually on the server); `Table` only shows it. */
  sort?: TableSort;
  /** Called with the next sort when a sortable header is selected. Without it, headers render as plain text. */
  onSortChange?: (next: TableSort) => void;
  /**
   * The next rows are loading (a search, filter or page change in flight). The current rows stay in
   * place, dimmed, a thin line runs under the header, and the table is `aria-busy`.
   */
  busy?: boolean;
  /**
   * A sort change is in flight: the active sort icon becomes a spinner. Separate from `busy`; pass
   * both while a sort loads (usually `useListSort().pending`) to dim the rows too.
   */
  sortPending?: boolean;
  /**
   * Freezes the first N columns (header and cells) while the table scrolls sideways; only when the
   * table is wider than its container. The last frozen column shows a divider and a soft shadow while
   * the table is scrolled. Below 600px wide, only the first column freezes, so frozen columns never
   * fill a phone screen.
   */
  stickyColumns?: number;
  "aria-label"?: string;
}

/*
 * Frozen columns (stickyColumns) live in the wrapper's CSS because they depend on its state:
 * - data-overflowing (set when the table is wider than the wrapper): only then do frozen cells stick,
 *   each at the summed width of the frozen columns before it (--frozen-left, measured). A solid
 *   background hides the cells scrolling under it.
 * - data-scrolled (set on scroll while scrollLeft > 0): only then does the last frozen column draw
 *   its 1px divider and a soft shadow.
 * Below 600px only the first column stays frozen.
 */
const Wrapper = styled.div`
  /* Contains absolutely positioned cell content (e.g. visually hidden text) so it scrolls with the
     table instead of widening the page at 360px. */
  position: relative;
  /* The cells' inline padding gives the row hover fill room. Cancel it at the edges so, at rest, the
     first column's text lines up with the page heading and the last column's content with the header
     button; the hover fill reaches past them by that padding. */
  width: calc(100% + 2 * var(--space-3));
  margin-inline: calc(var(--space-3) * -1);
  overflow-x: auto;

  &[data-overflowing] [data-frozen] {
    position: sticky;
    left: var(--frozen-left, 0);
    z-index: var(--z-raised);
  }

  &[data-overflowing] thead [data-frozen] {
    z-index: calc(var(--z-sticky) + 1);
  }

  /* The frozen edge: ::after on body cells (their ::before is the row divider) and ::before on header cells (their
     ::after is the line under the header, which must stay). */
  td[data-frozen-edge]::after,
  th[data-frozen-edge]::before {
    content: "";
    display: none;
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 1px;
    background: var(--color-border);
    box-shadow: var(--shadow-edge);
    pointer-events: none;
  }

  &[data-scrolled] td[data-frozen-edge]::after,
  &[data-scrolled] th[data-frozen-edge]::before {
    display: block;
  }

  @media (min-width: 600px) {
    &[data-scrolled] td[data-frozen-edge="narrow"]::after,
    &[data-scrolled] th[data-frozen-edge="narrow"]::before {
      display: none;
    }
  }

  /* Narrow screens: later frozen columns scroll normally (left: auto keeps a sticky header's top). */
  @media (max-width: 599px) {
    &[data-overflowing] [data-frozen-rest] {
      left: auto;
      z-index: auto;
    }

    &[data-overflowing] thead [data-frozen-rest] {
      z-index: var(--z-sticky);
    }

    &[data-scrolled] td[data-frozen-edge="wide"]::after,
    &[data-scrolled] th[data-frozen-edge="wide"]::before {
      display: none;
    }
  }
`;

const StyledTable = styled.table`
  width: 100%;
  /* Below this, columns are squeezed unreadably; the wrapper scrolls
     horizontally instead (rule: a pointer/touch path at 360px). */
  min-width: 560px;
  /* Separate (with no spacing) so the hovered row's end cells can take a corner radius. */
  border-collapse: separate;
  border-spacing: 0;
  font-size: var(--text-sm);

  /* When every column has a fixed width, the table uses fixed layout (data-fixed). */
  &[data-fixed] {
    table-layout: fixed;
  }

  /* The column widened so the right edge cuts the next one in half (measured in Table). An auto-layout table
     squeezes cells to their content, so extra header padding widens it there (only left-aligned columns are
     picked, so no label moves); a fixed-layout table takes the header's width, which beats the inline one. */
  &:not([data-fixed]) th[data-peek] {
    padding-right: calc(var(--space-3) + var(--peek-extra));
  }
  &[data-fixed] th[data-peek] {
    width: var(--peek-width) !important;
  }

  /* Frozen cells paint their own background so scrolled cells don't show through. */
  [data-frozen] {
    background: var(--color-bg);
  }

  /* Fixed layout hands columns extra width, so cell content fills its column instead of the width asked for. */
  &[data-fixed] [data-cell-box] {
    width: calc(100% + 2 * var(--space-1));
  }

  /*
   * Row hover is pure CSS on every cell (frozen ones too), with no transition, so the whole row
   * highlights in the same frame.
   */
  tbody tr:is(:hover, :has(:focus-visible)) > td {
    background: var(--color-bg-hover);
  }

  /* The header line sits right above the first row; the first row's box draws that edge instead. */
  &:has(tbody tr:first-child:is(:hover, :has(:focus-visible))) th::after {
    background: transparent;
  }

`;

/*
 * A fixed-width column's content box: exactly the column's width minus the cell padding, clipping
 * what doesn't fit (TruncatedText/TruncatedEmail inside add the ellipsis). Works in auto layout too,
 * where the column then sizes to exactly this box.
 */
/*
 * Clips a fixed-width cell. The clip box reaches 4px past the text on each side and 2px above and
 * below (padding, cancelled by an equal negative margin), so a control's hover fill, focus ring and
 * descenders aren't cut off while the text stays exactly where it was.
 */
const CellBox = styled.div`
  width: calc(var(--column-width) - 2 * var(--space-3) + 2 * var(--space-1));
  margin: -2px calc(var(--space-1) * -1);
  padding: 2px var(--space-1);
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Th = styled.th<{ $align?: "left" | "right"; $sticky?: boolean }>`
  height: var(--row-height);
  position: relative;
  padding: 0 var(--space-3);
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  color: var(--color-text-muted);
  text-align: ${({ $align }) => $align ?? "left"};
  white-space: nowrap;

  /* The header's bottom line, inset like the row dividers. */
  &::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 1px;
    background: var(--color-border);
    pointer-events: none;
  }

  &:first-child::after {
    left: var(--space-3);
  }

  &:last-child::after {
    right: var(--space-3);
  }

  ${({ $sticky }) =>
    $sticky &&
    css`
    position: sticky;
    top: 0;
    z-index: var(--z-sticky);
    background: var(--color-bg);
  `}
`;

/* A header with a filter: the (sortable) label, then the filter button. */
const HeaderInner = styled.span<{ $align?: "left" | "right" }>`
  display: flex;
  align-items: center;
  justify-content: ${({ $align }) => ($align === "right" ? "flex-end" : "flex-start")};
  gap: var(--space-2);
`;

/* Like SortButton, it sits in the header's padding (negative margin) so the row height doesn't change. */
const FilterButton = styled.button<{ $active?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: calc(var(--space-1) / 2);
  margin: calc(var(--space-1) * -1) 0;
  padding: var(--space-1);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  font: inherit;
  line-height: var(--leading-none);
  color: ${({ $active }) => ($active ? "var(--color-text)" : "var(--color-text-subtle)")};
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);

  &:hover,
  &[data-state="open"] {
    background: var(--color-bg-hover);
    color: var(--color-text);
  }

  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
`;

const FilterCount = styled.span`
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  font-variant-numeric: tabular-nums;
`;

/* Grows to fit its body (at least the search width) instead of letting it spill past the popover's fixed width. */
const FilterPopover = styled(PopoverContent)`
  && {
    width: auto;
    max-width: calc(100vw - var(--space-4) * 2);
  }
`;

const FilterFieldset = styled.fieldset`
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
`;

const FilterLegend = styled.legend`
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
`;

/* Fixed width, so long option names truncate instead of stretching the popover. */
const FilterBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  /* At least the search width, and always the popover's full width, so counts end at the Apply button's edge. */
  width: 100%;
  min-width: min(var(--search-width), calc(100vw - var(--space-6)));
`;

/* Each option is one fixed 36px line, so the visible height always lands mid-row. */
const OPTION_HEIGHT = "calc(var(--space-6) + var(--space-1))";

/*
 * Long lists scroll. The height shows 6½ rows, so the last visible row is cut in half and the list
 * reads as scrollable even where scrollbars are hidden (macOS, touch). A thin scrollbar sits in a
 * reserved gutter, so the counts never shift when it appears.
 */
const FilterOptions = styled.ul`
  display: flex;
  flex-direction: column;
  margin: 0 calc(var(--space-1) * -1);
  padding: 2px var(--space-1);
  list-style: none;
  max-height: calc(${OPTION_HEIGHT} * 6.5);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--color-border-strong) transparent;

  &[data-scrolls] {
    scrollbar-gutter: stable;
  }

  & > li {
    display: flex;
    flex: none;
    align-items: center;
    height: ${OPTION_HEIGHT};
  }
  /* Room between the counts and the scrollbar, only when there is one. */
  &[data-scrolls] > li {
    padding-right: var(--space-2);
  }
  /* Older Chromium and Edge ignore scrollbar-width; give them the same thin, arrowless bar. */
  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-button {
    display: none;
  }
  &::-webkit-scrollbar-thumb {
    border-radius: var(--radius-full);
    background: var(--color-border-strong);
  }
  /* The kit Checkbox row fills the line so the label can truncate and the count can align right. */
  & > li > span {
    display: flex;
    flex: 1;
    min-width: 0;
  }
  /* Checkbox and text centred on the same line. */
  & > li > span {
    align-items: center;
  }
  /* The kit nudges the box down to meet a multi-line label's first line; options are one line. */
  & > li button[role="checkbox"] {
    margin-top: 0;
  }
  & > li label {
    display: flex;
    align-self: center;
    align-items: center;
    flex: 1;
    min-width: 0;
    line-height: var(--leading-ui);
  }
`;

const OptionLabel = styled.span`
  display: flex;
  flex: 1;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
`;

const OptionName = styled.span`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const OptionCount = styled.span`
  flex: none;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
`;

const FilterEmpty = styled.p`
  margin: 0;
  padding: var(--space-3) 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
`;

/* Search appears once a list is long enough that scanning it is slower than typing (e.g. organizations). */
const SEARCH_THRESHOLD = 8;

/**
 * Staged selection: checking options only changes a draft. Apply commits it (onChange) and closes;
 * Clear selects every option (no filtering) without closing; closing any other way discards the draft.
 * Long lists get a search box, and options already selected when the popover opened are pinned to the
 * top (pinned at open, not as you check, so rows don't jump under the pointer).
 */
function ColumnFilter({ filter }: { filter: TableColumnFilter }) {
  const { label, options, selected, onChange } = filter;
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<string[]>(selected);
  const [query, setQuery] = React.useState("");
  const [pinned, setPinned] = React.useState<string[]>([]);
  const count = filterCount(filter);
  const searchable = options.length > SEARCH_THRESHOLD;
  const toggle = (value: string, checked: boolean) =>
    setDraft((prev) => (checked ? [...prev.filter((v) => v !== value), value] : prev.filter((v) => v !== value)));

  /** Commits the draft, in the page's option order whatever order the boxes were checked in, and closes. */
  const apply = () => {
    onChange(options.map((o) => o.value).filter((v) => draft.includes(v)));
    setOpen(false);
  };

  const q = query.trim().toLowerCase();
  const shown = options
    .filter((o) => !q || o.label.toLowerCase().includes(q))
    .sort((a, b) => Number(pinned.includes(b.value)) - Number(pinned.includes(a.value)));

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraft(selected);
          setQuery("");
          // "No filtering" (nothing or everything selected) pins nothing.
          setPinned(effectiveSelection(selected, options) ? selected : []);
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <FilterButton type="button" aria-label={tableFilterCopy.trigger(label, count)} $active={isFilterActive(filter)}>
          <Icon icon={ListFilter} size={SORT_ICON_SIZE} />
          {count > 0 && <FilterCount aria-hidden="true">{count}</FilterCount>}
        </FilterButton>
      </PopoverTrigger>
      <FilterPopover align="start" showClose={false}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
        >
          <FilterFieldset>
            {/* Names the checkbox group for screen readers; the popover sits under its column, so no visible heading. */}
            <FilterLegend>{tableFilterCopy.legend(label)}</FilterLegend>
            <FilterBody>
              {searchable && (
                <SearchField
                  aria-label={tableFilterCopy.search(label)}
                  placeholder={tableFilterCopy.search(label)}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onSearch={setQuery}
                  // Enter ticks the first match; Enter again (or with nothing new to tick) applies. Handled here, since the
                  // search box is its own form and Enter would otherwise submit that one.
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    const first = q ? shown[0] : undefined;
                    if (first && !draft.includes(first.value)) toggle(first.value, true);
                    else apply();
                  }}
                  autoFocus
                />
              )}
              {shown.length === 0 ? (
                <FilterEmpty role="status">{tableFilterCopy.noMatches}</FilterEmpty>
              ) : (
                <FilterOptions data-scrolls={shown.length > 6 ? "" : undefined}>
                  {shown.map((option) => (
                    <li key={option.value}>
                      <Checkbox
                        checked={draft.includes(option.value)}
                        onCheckedChange={(checked) => toggle(option.value, checked === true)}
                        label={
                          <OptionLabel title={option.label}>
                            <OptionName>{option.display ?? option.label}</OptionName>
                            {option.count !== undefined && <OptionCount>{option.count}</OptionCount>}
                          </OptionLabel>
                        }
                      />
                    </li>
                  ))}
                </FilterOptions>
              )}
            </FilterBody>
          </FilterFieldset>
          <PopoverActions>
            <Button type="button" $variant="secondary" $size="sm" onClick={() => setDraft(options.map((o) => o.value))}>
              {tableFilterCopy.clear}
            </Button>
            <Button type="submit" $variant="primary" $size="sm">
              {tableFilterCopy.apply}
            </Button>
          </PopoverActions>
        </form>
      </FilterPopover>
    </Popover>
  );
}

/* Inactive columns: a muted up/down hint, shown only on hover or focus so the header stays quiet. */
/* Holds a header cell (so its column) at least as wide as the column has needed so far (--col-floor, set in Table). */
const ColumnFloor = styled.span`
  display: block;
  width: var(--col-floor, 0px);
  height: 0;
  overflow: hidden;
`;

const SortHint = styled.span`
  display: inline-flex;
  flex: none;
  color: var(--color-text-subtle);
  opacity: 0;
  transition: opacity var(--duration-fast) var(--ease-out);
`;

/*
 * Sits in the header cell's padding: its own padding is cancelled by an equal negative margin, so the
 * label lines up with the cells below and the row height doesn't change. The icon slot is always
 * reserved, so selecting or hovering never shifts the label.
 */
const SortButton = styled.button<{ $align?: "left" | "right"; $active?: boolean }>`
  display: inline-flex;
  /* The icon follows the label; in a right-aligned column it comes first, so the label's right edge lines up
     with the numbers below (PM, 24 Nov 2026). */
  flex-direction: ${({ $align }) => ($align === "right" ? "row-reverse" : "row")};
  align-items: center;
  gap: var(--space-1);
  margin: calc(var(--space-1) * -1);
  padding: var(--space-1);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  font: inherit;
  line-height: var(--leading-ui);
  color: ${({ $active }) => ($active ? "var(--color-text)" : "inherit")};
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);

  &:hover {
    background: var(--color-bg-hover);
    color: var(--color-text);
  }

  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }

  &:hover ${SortHint},
  &:focus-visible ${SortHint} {
    opacity: 1;
  }
`;

const SortIndicator = styled.span`
  display: inline-flex;
  flex: none;
`;

/* Fallback for a non-string `header`: its sort text is read after the label (possibly with a space before it). */
const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
`;

const SORT_ICON_SIZE = 14;

function SortableHeader<T>({
  column,
  sort,
  onSortChange,
  pending,
}: {
  column: TableColumn<T> & { sortKey: string };
  sort?: TableSort;
  onSortChange: (next: TableSort) => void;
  pending?: boolean;
}) {
  const active = sort?.key === column.sortKey ? sort.direction : undefined;
  const next = nextTableSort(sort, column);
  const suffix = active ? tableSortCopy.sorted(active, next.direction) : tableSortCopy.unsorted;
  // A string header names the button exactly ("Name, sorted ascending. …"); browsers would add a
  // space before visually hidden text that isn't part of the label's inline flow.
  const label = typeof column.header === "string" ? column.header + suffix : undefined;
  return (
    <SortButton
      type="button"
      aria-label={label}
      $align={column.align}
      $active={!!active}
      onClick={() => onSortChange(next)}
    >
      <span>{column.header}</span>
      {active ? (
        <SortIndicator>
          {pending ? (
            <Spinner>
              <Icon icon={LoaderCircle} size={SORT_ICON_SIZE} />
            </Spinner>
          ) : (
            <Icon icon={active === "asc" ? ArrowUp : ArrowDown} size={SORT_ICON_SIZE} />
          )}
        </SortIndicator>
      ) : (
        <SortHint>
          <Icon icon={ChevronsUpDown} size={SORT_ICON_SIZE} />
        </SortHint>
      )}
      {label === undefined && <VisuallyHidden>{suffix}</VisuallyHidden>}
    </SortButton>
  );
}

const spin = keyframes`
  to { transform: rotate(360deg); }
`;

const indeterminate = keyframes`
  from { transform: translateX(-100%); }
  to { transform: translateX(340%); }
`;

const Spinner = styled.span`
  display: inline-flex;
  animation: ${spin} calc(var(--duration-slow) * 3) linear infinite;
`;

/*
 * The loading line sits in a zero-height row right under the header, so it spans every column and
 * never shifts the layout. It overlaps the header's bottom border.
 */
const ProgressRow = styled.tr`
  height: 0;
`;

const ProgressCell = styled.td`
  position: relative;
  height: 0;
  padding: 0;
  border: 0;
`;

const ProgressTrack = styled.div`
  position: absolute;
  left: 0;
  right: 0;
  top: -1px;
  height: calc(var(--space-1) / 2);
  overflow: hidden;
  pointer-events: none;

  &::after {
    content: "";
    position: absolute;
    inset: 0 auto 0 0;
    width: 30%;
    background: var(--color-primary);
    animation: ${indeterminate} calc(var(--duration-slow) * 5) var(--ease) infinite;
  }
`;

/* Stale rows while the next ones load, semantically only: the visible dimming lives on Td (below). */
const Body = styled.tbody``;

/*
 * Every cell is single-line, so every row is exactly --row-height. While busy, plain cell text fades
 * toward the background instead of using `opacity`: opacity would fade a status badge's fill and text
 * together and, doing the same to both, still leaves too little contrast between them (measured 2.37:1
 * for the Status column's info badge at 0.6 opacity, short of the 4.5:1 WCAG 1.4.3 needs). `color-mix`
 * only touches text that inherits this color — Badge and the other status/danger colors set their own,
 * so they stay fully legible — and 78% keeps even the palette's most muted table text at 4.5:1+.
 */
const Td = styled.td<{ $align?: "left" | "right"; $busy?: boolean }>`
  position: relative;
  height: var(--row-height);
  padding: 0 var(--space-3);
  white-space: nowrap;
  color: var(--color-text);
  text-align: ${({ $align }) => $align ?? "left"};
  vertical-align: middle;
  transition: color var(--duration-fast) var(--ease-out);

  ${({ $busy }) =>
    $busy &&
    css`
      color: color-mix(in srgb, var(--color-text) 78%, var(--color-bg));
    `}
`;

const Row = styled.tr<{ $clickable?: boolean }>`
  &:not(:first-child) > td::before {
    content: "";
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: var(--color-border);
    pointer-events: none;
  }

  /* The table's edges are padded to give the hover fill room; the dividers stop at the text edges. */
  &:not(:first-child) > td:first-child::before {
    left: var(--space-3);
  }

  &:not(:first-child) > td:last-child::before {
    right: var(--space-3);
  }

  /*
   * Hover and keyboard focus inside (:focus-visible, so a click on a cell's button doesn't leave the row lit) turn the row into a box: the hover fill, a 1px --color-border outline that
   * runs the full width of the fill (12px past the text), and --radius-sm corners. The outline is the
   * cells' ::before (the divider's slot), so nothing shifts, and the next row's divider is hidden so
   * it doesn't double up against the box's bottom edge.
   */
  &:is(:hover, :has(:focus-visible)) > td::before {
    content: "";
    position: absolute;
    inset: 0;
    height: auto;
    background: transparent;
    border-style: solid;
    border-color: var(--color-border);
    border-width: 1px 0;
    pointer-events: none;
  }

  &:is(:hover, :has(:focus-visible)) > td:first-child::before {
    left: 0;
    border-left-width: 1px;
    border-top-left-radius: var(--radius-sm);
    border-bottom-left-radius: var(--radius-sm);
  }

  &:is(:hover, :has(:focus-visible)) > td:last-child::before {
    right: 0;
    border-right-width: 1px;
    border-top-right-radius: var(--radius-sm);
    border-bottom-right-radius: var(--radius-sm);
  }

  &:is(:hover, :has(:focus-visible)) > td:first-child {
    border-top-left-radius: var(--radius-sm);
    border-bottom-left-radius: var(--radius-sm);
  }

  &:is(:hover, :has(:focus-visible)) > td:last-child {
    border-top-right-radius: var(--radius-sm);
    border-bottom-right-radius: var(--radius-sm);
  }

  &:is(:hover, :has(:focus-visible)) + tr > td::before {
    background: transparent;
  }

  ${({ $clickable }) =>
    $clickable &&
    css`
      cursor: pointer;
    `}

  /*
   * The focus ring is drawn inside the cells, so the scroll container never clips it and frozen
   * cells (which paint their own background) show it too.
   */
  &:focus-visible {
    outline: none;
  }

  &:focus-visible > td {
    box-shadow:
      inset 0 2px 0 var(--color-focus),
      inset 0 -2px 0 var(--color-focus);
  }

  &:focus-visible > td:first-child {
    box-shadow:
      inset 2px 0 0 var(--color-focus),
      inset 0 2px 0 var(--color-focus),
      inset 0 -2px 0 var(--color-focus);
  }

  &:focus-visible > td:last-child {
    box-shadow:
      inset -2px 0 0 var(--color-focus),
      inset 0 2px 0 var(--color-focus),
      inset 0 -2px 0 var(--color-focus);
  }

  &:focus-visible > td:first-child:last-child {
    box-shadow: inset 0 0 0 2px var(--color-focus);
  }
`;

/** Data attributes and the measured left offset for a frozen column's cells; the header also carries the column's fixed width. */
function frozenProps(index: number, frozen: number, offsets: number[], width?: string) {
  if (index >= frozen) return width ? { style: { width } } : {};
  const last = index === frozen - 1;
  const edge = index === 0 ? (last ? "all" : "narrow") : last ? "wide" : undefined;
  return {
    "data-frozen": "",
    "data-frozen-rest": index > 0 ? "" : undefined,
    "data-frozen-edge": edge,
    style: { "--frozen-left": `${offsets[index] ?? 0}px`, width } as React.CSSProperties,
  };
}

/**
 * A semantic data table: muted `text-xs` header, hairline row dividers, and a
 * `--color-bg-hover` row hover. Pass `onRowClick` to make the whole row open
 * a detail view; rows without it render as plain, non-interactive rows.
 * Renders `empty` in place of the table when `rows` is empty — paginate
 * below the table, outside this component.
 *
 * Sorting is controlled: give columns a `sortKey`, pass `sort` and `onSortChange`, and sort the rows
 * yourself (usually on the server). Sortable headers become buttons and the `th` gets `aria-sort`.
 */
export function Table<T>({
  columns,
  rows,
  getRowId,
  onRowClick,
  rowFocusable = true,
  sticky,
  empty,
  emptyBelowHeader,
  sort,
  onSortChange,
  busy = false,
  sortPending = false,
  stickyColumns = 0,
  "aria-label": ariaLabel,
}: TableProps<T>) {
  const visibleColumns = columns.filter(
    (col) => !col.isEmpty || isFilterActive(col.filter) || !rows.every(col.isEmpty),
  );
  const frozen = Math.max(0, Math.min(stickyColumns, visibleColumns.length));
  const tableRef = React.useRef<HTMLTableElement>(null);
  const [offsets, setOffsets] = React.useState<number[]>([]);
  const columnKeys = visibleColumns.map((col) => col.key).join("|");

  // Frozen columns stick at the summed width of the frozen columns before them; widths follow content, so measure.
  React.useLayoutEffect(() => {
    const cells = tableRef.current?.tHead?.rows[0]?.cells;
    if (frozen < 2 || !cells) return;
    const measure = () => {
      const next: number[] = [];
      let left = 0;
      for (let i = 0; i < frozen && i < cells.length; i++) {
        next.push(left);
        left += cells[i].getBoundingClientRect().width;
      }
      setOffsets((prev) => (prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (let i = 0; i < frozen - 1 && i < cells.length; i++) observer.observe(cells[i]);
    return () => observer.disconnect();
  }, [frozen, columnKeys, rows.length]);

  // Frozen columns only stick when the table is wider than its container (data-overflowing), and the
  // edge divider and shadow only show while scrolled sideways (data-scrolled). Both are set on the DOM
  // directly, so scrolling never re-renders the table.
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const hasRows = rows.length > 0;
  React.useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const table = tableRef.current;
    if (frozen < 1 || !wrapper || !table) return;
    const update = () => {
      const overflowing = wrapper.scrollWidth > wrapper.clientWidth + 1;
      wrapper.toggleAttribute("data-overflowing", overflowing);
      wrapper.toggleAttribute("data-scrolled", overflowing && wrapper.scrollLeft > 0);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(wrapper);
    observer.observe(table);
    wrapper.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      wrapper.removeEventListener("scroll", update);
    };
  }, [frozen, hasRows]);

  // Each column's widest-needed width so far, by column key (see the grow-only note in the effect below).
  const floors = React.useRef(new Map<string, number>());
  React.useLayoutEffect(() => {
    floors.current = new Map();
  }, [columnKeys]);

  // A table wider than its container always cuts a column about in half at the right edge (PM, 24 Nov), so it
  // reads as "scroll for more" instead of looking finished. When the edge falls near a column boundary, an
  // earlier column (the widest unfrozen one) is widened just enough to move the next column's middle onto it.
  // Measured at rest (scrolled fully left) and redone on resize; the widened header carries data-peek.
  React.useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const table = tableRef.current;
    const cells = table?.tHead?.rows[0]?.cells;
    if (!wrapper || !table || !cells) return;
    const reset = () => {
      for (const cell of Array.from(cells)) {
        if (!cell.hasAttribute("data-peek")) continue;
        cell.removeAttribute("data-peek");
        cell.style.removeProperty("--peek-width");
        cell.style.removeProperty("--peek-extra");
      }
    };
    const update = () => {
      reset();
      // Columns only grow (PM, 24 Nov): sorting, paging or filtering brings different rows, and re-fitting each
      // time made columns jump. Each column remembers the widest it has needed (measured at its natural width,
      // the table momentarily at width: auto so spare room isn't counted) and keeps at least that. A reload or a
      // change of columns starts over. Fixed-layout tables already hold their widths.
      if (!table.hasAttribute("data-fixed")) {
        table.style.width = "auto";
        Array.from(cells).forEach((cell, i) => {
          const style = getComputedStyle(cell);
          const content = cell.offsetWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
          const key = columnKeys.split("|")[i];
          const floor = Math.max(floors.current.get(key) ?? 0, Math.ceil(content));
          floors.current.set(key, floor);
          cell.style.setProperty("--col-floor", `${floor}px`);
        });
        table.style.removeProperty("width");
      }
      const edge = wrapper.clientWidth;
      if (table.scrollWidth <= edge + 1) return;
      const boxes = Array.from(cells, (cell) => ({ left: cell.offsetLeft, width: cell.offsetWidth }));
      // The column the edge cuts; exactly on a boundary, the next column (none of it shown).
      const cut = boxes.findIndex((box) => box.left + box.width > edge);
      if (cut < 0) return;
      const shown = Math.max(0, edge - boxes[cut].left) / boxes[cut].width;
      if (shown >= 0.3 && shown <= 0.7) return;
      // Mostly shown: push this column right until its middle is on the edge. Barely shown: push it out of
      // view and halve the one before it instead.
      const target = shown > 0.7 ? cut : cut - 1;
      const extra = Math.round(edge - (boxes[target].left + boxes[target].width / 2));
      if (target < 1 || extra <= 0) return;
      // Shared between the left-aligned text columns before it (not a checkbox or icon column), so the room
      // reads as even spacing rather than one gap.
      const widen: number[] = [];
      for (let i = 0; i < target; i++) {
        if (boxes[i].width >= 64 && getComputedStyle(cells[i]).textAlign !== "right") widen.push(i);
      }
      if (widen.length === 0) return;
      const each = extra / widen.length;
      for (const i of widen) {
        const cell = cells[i];
        const goal = boxes[i].width + each;
        cell.setAttribute("data-peek", "");
        cell.style.setProperty("--peek-width", `${goal}px`);
        // Header padding only widens the column once the header is wider than the cells below it. Padding the
        // whole goal makes the header lead (it then grows one for one), so trimming the overshoot lands on the goal.
        cell.style.setProperty("--peek-extra", `${goal}px`);
        cell.style.setProperty("--peek-extra", `${Math.max(0, goal - (cell.offsetWidth - goal))}px`);
      }
    };
    update();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    });
    // The table too: new rows or a sort can change column widths. Re-measuring lands on the same widths, so this settles.
    observer.observe(wrapper);
    observer.observe(table);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reset();
    };
    // rows: new rows (a sort, a page, a filter) are re-measured so a column can grow to fit them.
  }, [frozen, columnKeys, hasRows, rows]);

  if (!hasRows && !emptyBelowHeader) return <>{empty}</>;

  const fixed = visibleColumns.every((col) => col.width);

  return (
    <>
    <Wrapper ref={wrapperRef}>
      <StyledTable
        ref={tableRef}
        aria-label={ariaLabel}
        aria-busy={busy || sortPending || undefined}
        data-fixed={fixed ? "" : undefined}
      >
        <thead>
          <tr>
            {visibleColumns.map((col, index) => {
              const sortKey = onSortChange ? col.sortKey : undefined;
              const ariaSort =
                sortKey === undefined
                  ? undefined
                  : sort?.key === sortKey
                    ? sort.direction === "asc"
                      ? "ascending"
                      : "descending"
                    : "none";
              const label =
                sortKey !== undefined && onSortChange ? (
                  <SortableHeader column={{ ...col, sortKey }} sort={sort} onSortChange={onSortChange} pending={sortPending} />
                ) : (
                  col.header
                );
              return (
                <Th
                  key={col.key}
                  scope="col"
                  aria-sort={ariaSort}
                  $align={col.align}
                  $sticky={sticky}
                  {...frozenProps(index, frozen, offsets, col.width)}
                >
                  {col.filter ? (
                    <HeaderInner $align={col.align}>
                      {label}
                      <ColumnFilter filter={col.filter} />
                    </HeaderInner>
                  ) : (
                    label
                  )}
                  <ColumnFloor aria-hidden="true" />
                </Th>
              );
            })}
          </tr>
          {busy && (
            <ProgressRow aria-hidden="true">
              <ProgressCell colSpan={visibleColumns.length}>
                <ProgressTrack />
              </ProgressCell>
            </ProgressRow>
          )}
        </thead>
        <Body>
          {rows.map((row) => {
            const id = getRowId(row);
            const clickable = !!onRowClick;
            return (
              <Row
                key={id}
                $clickable={clickable}
                tabIndex={clickable && rowFocusable ? 0 : undefined}
                onClick={clickable ? () => onRowClick(row) : undefined}
                onKeyDown={
                  clickable && rowFocusable
                    ? (event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
              >
                {visibleColumns.map((col, index) => (
                  <Td key={col.key} $align={col.align} $busy={busy} {...frozenProps(index, frozen, offsets)}>
                    {col.width ? (
                      <CellBox data-cell-box="" style={{ "--column-width": col.width } as React.CSSProperties}>{col.render(row)}</CellBox>
                    ) : (
                      col.render(row)
                    )}
                  </Td>
                ))}
              </Row>
            );
          })}
        </Body>
      </StyledTable>
    </Wrapper>
    {!hasRows && empty}
    </>
  );
}
