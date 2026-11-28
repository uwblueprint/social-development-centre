"use client";

import * as React from "react";
import { styled } from "next-yak";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import { SearchField } from "@/components/ui/SearchField";
import { ICON_NAMES, iconByName, iconWords, searchIcons } from "./icons";

/** Icons drawn at first; scrolling near the end draws the next batch, so the whole set is reachable. */
const BATCH = 112;
// Seven 32px icons fill the kit popover's 280px width.
const COLUMNS = 7;

/**
 * Icons that fit a membership page, first when nothing is searched: community, having a say, learning,
 * events, contact, the local area and causes.
 */
const SUGGESTED = [
  "UsersRound", "Users", "HeartHandshake", "Handshake", "HandHeart", "Heart", "Vote",
  "Megaphone", "Lightbulb", "Sparkles", "Star", "Award", "Gift", "PartyPopper",
  "CalendarDays", "Ticket", "Mail", "Bell", "MessageCircle", "Newspaper", "BookOpen",
  "GraduationCap", "House", "MapPin", "Globe", "Leaf", "Sprout", "Scale",
  "Accessibility", "Utensils", "CircleCheck",
];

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

/* One scroll area for both groups. */
const Scroll = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  max-height: calc(7 * var(--space-6) + 6 * var(--space-1));
  overflow-x: hidden;
  overflow-y: auto;
  /* Room for the focus ring on the edge icons. */
  padding: var(--space-1);
  margin: calc(var(--space-1) * -1);
`;

const Group = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
`;

const GroupLabel = styled.span`
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(${COLUMNS}, var(--space-6));
  gap: var(--space-1);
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
 * Picks one icon from the whole lucide set: suggested ones first, then every icon A to Z; typing searches
 * all of them. The icons are one radio group: Tab lands on the first, arrow keys move, Enter or Space picks
 * and closes.
 */
export function IconPicker({ value, onChange, label }: { value: string; onChange: (name: string) => void; /** e.g. "Icon for benefit 1" */ label: string }) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [limit, setLimit] = React.useState(BATCH);

  // Before a search: the chosen icon (if it isn't a suggested one) leads the suggestions, so it's always in view.
  const groups = React.useMemo(() => {
    if (query.trim()) return [{ label: null, names: searchIcons(query) }];
    const suggested = SUGGESTED.includes(value) ? SUGGESTED : [value, ...SUGGESTED];
    const rest = ICON_NAMES.filter((n) => !suggested.includes(n));
    return [
      { label: "Suggested", names: suggested },
      { label: "All icons", names: rest },
    ];
  }, [query, value]);

  // Draw at most `limit` icons in all; the last group is cut and grows as it scrolls.
  let left = limit;
  const shownGroups = groups.map((g) => {
    const names = g.names.slice(0, Math.max(0, left));
    left -= names.length;
    return { ...g, names };
  });
  const total = groups.reduce((n, g) => n + g.names.length, 0);
  const flat = shownGroups.flatMap((g) => g.names);

  const [active, setActive] = React.useState(0);
  const tabStop = Math.min(active, Math.max(0, flat.length - 1));
  const scrollRef = React.useRef<HTMLDivElement>(null);

  function move(to: number) {
    const next = Math.max(0, Math.min(flat.length - 1, to));
    setActive(next);
    scrollRef.current?.querySelectorAll<HTMLElement>("[role=radio]")[next]?.focus();
  }

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLUMNS, ArrowUp: -COLUMNS }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      // Arrowing past what's drawn draws the next batch first.
      if (index + step >= flat.length && flat.length < total) setLimit((l) => l + BATCH);
      move(index + step);
    } else if (event.key === "Home") {
      event.preventDefault();
      move(0);
    } else if (event.key === "End") {
      event.preventDefault();
      move(flat.length - 1);
    }
  }

  function onScroll(event: React.UIEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    if (flat.length < total && el.scrollTop + el.clientHeight > el.scrollHeight - 4 * 36) setLimit((l) => l + BATCH);
  }

  function pick(name: string) {
    onChange(name);
    setOpen(false);
  }

  function restart(nextQuery: string) {
    setQuery(nextQuery);
    setActive(0);
    setLimit(BATCH);
    scrollRef.current?.scrollTo({ top: 0 });
  }

  let index = -1;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) restart("");
      }}
    >
      <PopoverTrigger asChild>
        <Trigger type="button" $variant="outline" aria-label={`${label}: ${iconWords(value)}`}>
          <Icon icon={iconByName(value)} size={20} />
        </Trigger>
      </PopoverTrigger>
      <PopoverContent showArrow={false} showClose={false} align="start" aria-label={label}>
        <Panel>
          <SearchField
            aria-label="Search icons"
            placeholder="Search icons"
            value={query}
            onChange={(e) => restart(e.target.value)}
            onSearch={restart}
          />
          {flat.length === 0 ? (
            <Quiet role="status">No icons match “{query.trim()}”</Quiet>
          ) : (
            <Scroll ref={scrollRef} role="radiogroup" aria-label="Icons" onScroll={onScroll}>
              {shownGroups.map(
                (g) =>
                  g.names.length > 0 && (
                    <Group key={g.label ?? "results"} role={g.label ? "group" : undefined} aria-label={g.label ?? undefined}>
                      {g.label && <GroupLabel aria-hidden="true">{g.label}</GroupLabel>}
                      <Grid>
                        {g.names.map((name) => {
                          index += 1;
                          const i = index;
                          return (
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
                          );
                        })}
                      </Grid>
                    </Group>
                  ),
              )}
            </Scroll>
          )}
        </Panel>
      </PopoverContent>
    </Popover>
  );
}
