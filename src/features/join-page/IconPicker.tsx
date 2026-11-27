"use client";

import * as React from "react";
import { styled } from "next-yak";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import { SearchField } from "@/components/ui/SearchField";
import { iconByName, iconWords, searchIcons } from "./icons";

/** How many icons show at once; searching finds the rest. */
const SHOWN = 120;
// Seven 32px icons fill the kit popover's 280px width.
const COLUMNS = 7;

/* The icon itself, at the size the join page shows it, in a box the height of a text field. */
const Trigger = styled(Button)`
  flex: none;
  width: var(--control-height);
  height: var(--control-height);
  padding: 0;
`;

const Panel = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  width: calc(${COLUMNS} * var(--space-6) + ${COLUMNS - 1} * var(--space-1));
  max-width: 100%;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(${COLUMNS}, var(--space-6));
  gap: var(--space-1);
  max-height: calc(6 * var(--space-6) + 5 * var(--space-1));
  overflow-x: hidden;
  overflow-y: auto;
  /* Room for the focus ring on the edge icons. */
  padding: var(--space-1);
  margin: calc(var(--space-1) * -1);
`;

/* The chosen icon has a border as well as the fill, so it isn't shown by colour alone. */
const Choice = styled(Button)`
  width: var(--space-6);
  height: var(--space-6);
  padding: 0;
  border: 1px solid transparent;

  &[aria-checked="true"] {
    border-color: var(--color-border-strong);
    background: var(--color-secondary);
  }
`;

const Quiet = styled.p`
  margin: 0;
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

/**
 * Picks one icon from the whole lucide set. The icons are a radio group: Tab lands on the chosen one
 * (or the first), arrow keys move, Enter or Space picks and closes. Searching filters as you type.
 */
export function IconPicker({
  value,
  onChange,
  label,
  triggerProps,
}: {
  value: string;
  onChange: (name: string) => void;
  /** Names the trigger and the popover, e.g. "Icon for benefit 1". */
  label: string;
  /** From the enclosing Field, so its visible label points at the trigger. */
  triggerProps?: { id: string; "aria-describedby"?: string };
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  // Before a search, the chosen icon comes first, so it's always in view and Tab lands on it.
  const matches = React.useMemo(
    () => (query.trim() ? searchIcons(query) : [value, ...searchIcons("").filter((n) => n !== value)]),
    [query, value],
  );
  const shown = matches.slice(0, SHOWN);
  const [active, setActive] = React.useState(0);
  const tabStop = Math.min(active, Math.max(0, shown.length - 1));
  const gridRef = React.useRef<HTMLDivElement>(null);

  function move(to: number) {
    const next = Math.max(0, Math.min(shown.length - 1, to));
    setActive(next);
    gridRef.current?.querySelectorAll<HTMLElement>("[role=radio]")[next]?.focus();
  }

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLUMNS, ArrowUp: -COLUMNS }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      move(index + step);
    } else if (event.key === "Home") {
      event.preventDefault();
      move(0);
    } else if (event.key === "End") {
      event.preventDefault();
      move(shown.length - 1);
    }
  }

  function pick(name: string) {
    onChange(name);
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setQuery("");
          setActive(0);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Trigger
          id={triggerProps?.id}
          aria-describedby={triggerProps?.["aria-describedby"]}
          type="button"
          $variant="outline"
          aria-label={`${label}: ${iconWords(value)}`}
        >
          <Icon icon={iconByName(value)} size={20} />
        </Trigger>
      </PopoverTrigger>
      <PopoverContent showArrow={false} showClose={false} align="start" aria-label={label}>
        <Panel>
          <SearchField
            aria-label="Search icons"
            placeholder="Search icons"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onSearch={(v) => {
              setQuery(v);
              setActive(0);
            }}
          />
          {shown.length === 0 ? (
            <Quiet role="status">No icons match “{query.trim()}”</Quiet>
          ) : (
            <Grid ref={gridRef} role="radiogroup" aria-label="Icons">
              {shown.map((name, i) => (
                <Choice
                  key={name}
                  type="button"
                  $variant="ghost"
                  role="radio"
                  aria-checked={name === value}
                  aria-label={iconWords(name)}
                  tabIndex={i === tabStop ? 0 : -1}
                  onKeyDown={(e) => onKeyDown(e, i)}
                  onFocus={() => setActive(i)}
                  onClick={() => pick(name)}
                >
                  <Icon icon={iconByName(name)} size={20} />
                </Choice>
              ))}
            </Grid>
          )}
          {matches.length > SHOWN && <Quiet>Search to see more icons</Quiet>}
        </Panel>
      </PopoverContent>
    </Popover>
  );
}
