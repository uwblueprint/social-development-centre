"use client";

import * as React from "react";
import { styled } from "next-yak";
import { Check } from "lucide-react";
import { Icon } from "./Icon";
import { TAG_COLORS, type TagColor } from "./tagColors";

/** Swatches per row: Up and Down move by a row. */
const COLUMNS = 6;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(${COLUMNS}, var(--space-5));
  gap: var(--space-2);
`;

/*
 * A round swatch filled with the colour's strongest tag tone (its text tone): vivid enough to tell apart, and at
 * least 3:1 against the page in both themes, so the fill is its own edge. No colour is the muted grey.
 */
const Swatch = styled.button`
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--space-5);
  height: var(--space-5);
  border-radius: var(--radius-full);
  background: var(--swatch, var(--color-text-muted));
  color: var(--color-bg);
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-out);

  &:hover {
    transform: scale(1.1);
  }
  &:focus-visible {
    box-shadow: var(--focus-ring);
  }
`;

const label = (c: TagColor | undefined) => (c ? c[0].toUpperCase() + c.slice(1) : "Grey");

export interface ColorSwatchPickerProps {
  /** The chosen colour; undefined is no colour (grey). */
  value: TagColor | undefined;
  onValueChange: (color: TagColor | undefined) => void;
  /** Names the group for screen readers, e.g. "Colour". */
  "aria-label": string;
  /** The colours offered, in order, after grey. Default every tag colour. */
  colors?: readonly TagColor[];
}

/**
 * Pick a tag colour from a grid of round swatches: grey (no colour) first, then the tag colours. The chosen one
 * shows a check. A radio group: Tab lands on the chosen swatch, arrow keys move, Space or Enter (or a click)
 * picks. Moving doesn't pick, so a picker that saves on change saves once.
 */
export function ColorSwatchPicker({ value, onValueChange, "aria-label": ariaLabel, colors = TAG_COLORS }: ColorSwatchPickerProps) {
  const options: (TagColor | undefined)[] = [undefined, ...colors];
  const chosen = Math.max(0, options.indexOf(value));
  const [active, setActive] = React.useState(chosen);
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);

  /* Tab comes back to the chosen swatch. */
  const [seen, setSeen] = React.useState(chosen);
  if (seen !== chosen) {
    setSeen(chosen);
    setActive(chosen);
  }

  function move(e: React.KeyboardEvent, from: number) {
    const last = options.length - 1;
    const to =
      e.key === "ArrowRight" ? (from === last ? 0 : from + 1)
      : e.key === "ArrowLeft" ? (from === 0 ? last : from - 1)
      : e.key === "ArrowDown" ? Math.min(last, from + COLUMNS)
      : e.key === "ArrowUp" ? Math.max(0, from - COLUMNS)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (to === null) return;
    e.preventDefault();
    setActive(to);
    refs.current[to]?.focus();
  }

  return (
    <Grid role="radiogroup" aria-label={ariaLabel}>
      {options.map((c, i) => {
        const checked = i === chosen;
        return (
          <Swatch
            key={c ?? "grey"}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={label(c)}
            tabIndex={i === active ? 0 : -1}
            style={c ? ({ "--swatch": `var(--tag-${c}-text)` } as React.CSSProperties) : undefined}
            onFocus={() => setActive(i)}
            onKeyDown={(e) => move(e, i)}
            onClick={() => {
              if (!checked) onValueChange(c);
            }}
          >
            {checked && <Icon icon={Check} size={14} />}
          </Swatch>
        );
      })}
    </Grid>
  );
}
