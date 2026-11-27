"use client";

import * as React from "react";
import { css, styled } from "next-yak";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";
import { Field } from "./Field";
import { Icon } from "./Icon";
import { Input } from "./Input";
import { Popover, PopoverContent, PopoverTrigger } from "./Popover";

const Wrap = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  flex-wrap: wrap;
`;

const Summary = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
`;

const Controls = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-1);
`;

const Pages = styled.div`
  display: contents;

  @media (max-width: 767px) {
    display: none;
  }
`;

const PageButton = styled.button<{ $active?: boolean }>`
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 32px;
  height: 32px;
  padding: 0 var(--space-2);
  border-radius: var(--radius-sm);
  font-size: var(--text-sm);
  color: var(--color-text);
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);

  &:hover {
    background: var(--color-bg-hover);
  }
  &:active {
    background: var(--color-border);
  }
  &:focus-visible {
    box-shadow: var(--focus-ring);
  }

  /* The current page is a filled box and stays filled on hover and press, only a step deeper, so its
     text keeps contrast in both themes. The fill plus aria-current mark it, not colour alone. */
  ${({ $active }) =>
    $active &&
    css`
      background: var(--color-primary);
      color: var(--color-on-primary);
      cursor: default;

      &:hover,
      &:active {
        background: var(--color-primary-hover);
        color: var(--color-on-primary);
      }
    `}
`;

/** The "…" and the narrow-screen "Page X of Y": a button that opens the jump-to-page popover. */
const JumpButton = styled(PageButton)`
  color: var(--color-text-muted);

  &:hover,
  &:active {
    color: var(--color-text);
  }
`;

const NarrowJump = styled(JumpButton)`
  display: none;
  padding: 0 var(--space-2);
  white-space: nowrap;

  @media (max-width: 767px) {
    display: inline-flex;
  }
`;

const JumpForm = styled.form`
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
`;

const JumpField = styled.div`
  flex: 1;
  min-width: 0;
`;

/* Lines the button up with the input, not the label above it. */
const JumpSubmit = styled.div`
  padding-top: var(--space-6);
`;

type Slot = number | "ellipsis-start" | "ellipsis-end";

/**
 * At most 7 slots, so the row keeps its width as the page changes: first and last page stay, the
 * current page keeps a neighbour on each side, and each gap becomes one "…".
 */
function pageWindow(page: number, pageCount: number): Slot[] {
  const all = Array.from({ length: pageCount }, (_, i) => i + 1);
  if (pageCount <= 7) return all;
  if (page <= 4) return [1, 2, 3, 4, 5, "ellipsis-end", pageCount];
  if (page >= pageCount - 3)
    return [1, "ellipsis-start", ...all.slice(pageCount - 5)];
  return [
    1,
    "ellipsis-start",
    page - 1,
    page,
    page + 1,
    "ellipsis-end",
    pageCount,
  ];
}

/** The pages an ellipsis stands for, from the numbers either side of it. */
function hiddenRange(slots: Slot[], index: number): [number, number] {
  return [(slots[index - 1] as number) + 1, (slots[index + 1] as number) - 1];
}

function JumpPopover({
  pageCount,
  from,
  to,
  onJump,
  children,
}: {
  pageCount: number;
  /** The first and last page the trigger stands for; used only in its accessible name. */
  from: number;
  to: number;
  onJump: (page: number) => void;
  children: (label: string) => React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setDraft("");
      setError(null);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = draft.trim();
    const n = Number(value);
    if (!/^\d+$/.test(value) || n < 1 || n > pageCount) {
      setError(`Enter a page number from 1 to ${pageCount}.`);
      return;
    }
    setOpen(false);
    onJump(n);
  }

  const label =
    from === to
      ? `Jump to page ${from}`
      : `Jump to a page between ${from} and ${to}`;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{children(label)}</PopoverTrigger>
      <PopoverContent
        showClose={false}
        showArrow={false}
        sideOffset={4}
        aria-label="Go to page"
      >
        <JumpForm onSubmit={submit} noValidate>
          <JumpField>
            <Field label="Go to page" hint={`1 to ${pageCount}`} error={error}>
              {(control) => (
                <Input
                  {...control}
                  inputMode="numeric"
                  autoComplete="off"
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (error) setError(null);
                  }}
                />
              )}
            </Field>
          </JumpField>
          <JumpSubmit>
            <Button type="submit" $variant="secondary">
              Go
            </Button>
          </JumpSubmit>
        </JumpForm>
      </PopoverContent>
    </Popover>
  );
}

export interface PaginationProps {
  /** Current 1-based page. */
  page: number;
  pageCount: number;
  /** Rows per page, used for the "Showing X–Y of Z" summary. */
  pageSize: number;
  total: number;
  /** Called for Previous, Next, a page number and a jump from a "…". */
  onPageChange: (page: number) => void;
}

/**
 * Page summary ("Showing 51–100 of 962") plus Previous/Next and numbered page
 * controls. Each "…" is a button that opens a small "Go to page" field, so a long
 * list can be jumped into. Presentational only: the caller owns the URL or state
 * that `page` reflects and applies `onPageChange`. Renders nothing when there's
 * only one page.
 */
export function Pagination({
  page,
  pageCount,
  pageSize,
  total,
  onPageChange,
}: PaginationProps) {
  if (pageCount <= 1) return null;

  const fmt = (n: number) => n.toLocaleString("en");
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  const slots = pageWindow(page, pageCount);

  return (
    <Wrap>
      <Summary aria-live="polite">
        Showing {fmt(start)}–{fmt(end)} of {fmt(total)}
      </Summary>
      <Controls role="navigation" aria-label="Pagination">
        <Button
          type="button"
          $variant="secondary"
          $size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <Icon icon={ChevronLeft} size={14} />
          Previous
        </Button>
        <JumpPopover
          pageCount={pageCount}
          from={1}
          to={pageCount}
          onJump={onPageChange}
        >
          {(label) => (
            <NarrowJump type="button" aria-label={label}>
              Page {page} of {pageCount}
            </NarrowJump>
          )}
        </JumpPopover>
        <Pages>
          {slots.map((slot, i) => {
            if (typeof slot === "number") {
              return (
                <PageButton
                  key={slot}
                  type="button"
                  $active={slot === page}
                  aria-current={slot === page ? "page" : undefined}
                  aria-label={`Page ${slot}`}
                  onClick={() => {
                    if (slot !== page) onPageChange(slot);
                  }}
                >
                  {slot}
                </PageButton>
              );
            }
            const [from, to] = hiddenRange(slots, i);
            return (
              <JumpPopover
                key={slot}
                pageCount={pageCount}
                from={from}
                to={to}
                onJump={onPageChange}
              >
                {(label) => (
                  <JumpButton type="button" aria-label={label}>
                    …
                  </JumpButton>
                )}
              </JumpPopover>
            );
          })}
        </Pages>
        <Button
          type="button"
          $variant="secondary"
          $size="sm"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <Icon icon={ChevronRight} size={14} />
        </Button>
      </Controls>
    </Wrap>
  );
}
