import { useState, type CSSProperties, type MouseEvent } from "react";
import { keyframes, styled } from "next-yak";
import { useToast } from "@/components/ui/Toast";

/**
 * A decorative spreadsheet that shows what the downloadable template looks like. The columns and the two example
 * rows are the ones in TEMPLATE_CSV (csv.ts); keep them in step. Tier is left off where no tier can be stored. Hidden from assistive tech, which gets one
 * sentence naming the columns instead. The sheet is bigger than its window: it runs past the right and bottom edges,
 * clipped on the right and faded toward the bottom. Flat, no tilt.
 */
const ALL_COLUMNS = ["Email", "First name", "Last name", "Tags", "Tier"];
const EXAMPLES = [
  ["alex@example.com", "Alex", "Rivera", "Ride for Refuge; Volunteer", "Supporter"],
  ["sam@example.com", "Sam", "Chen", "Ride for Refuge", ""],
];
/** Letters run past the template's four columns, so the sheet looks bigger than the template. */
const LETTERS = ["A", "B", "C", "D", "E", "F", "G"];
/** Rows under the header, examples included. */
const BODY_ROWS = 10;
/** Only the first rows stagger in; the rest arrive with them, so the whole entrance stays under 700ms. */
const MAX_STAGGER = 6;

const rowIn = keyframes`
  from {
    opacity: 0;
  }
`;

/* The window. Clips the oversized sheet, so neither the dialog nor the page gets a scrollbar, and fades the clipped edges. */
const Stage = styled.div`
  position: relative;
  height: calc(var(--space-8) * 4); /* Tall enough to run on beside the right-aligned buttons, which sit over its faded bottom (PM, 24 Nov). */
  overflow: hidden;
  -webkit-mask-image: linear-gradient(to bottom, currentcolor 60%, transparent);
  mask-image: linear-gradient(to bottom, currentcolor 60%, transparent);
`;

const Sheet = styled.div`
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  cursor: pointer;
  font-size: var(--text-xs);
  line-height: var(--leading-body);
  font-variant-numeric: tabular-nums;
`;

/* Excel's green: the kit's success green as the title bar, with three small window dots. */
const Title = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-1);
  height: var(--space-4);
  padding-inline: var(--space-2);
  background: var(--color-success);

  & > span {
    width: var(--space-1);
    height: var(--space-1);
    border-radius: 50%;
    background: var(--color-success-subtle);
    opacity: 0.6;
  }
`;

/* Name box, "fx" and the selected cell's value. */
const Formula = styled.div`
  display: flex;
  align-items: center;
  height: var(--space-5);
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text-muted);
`;

const NameBox = styled.div`
  display: flex;
  align-items: center;
  align-self: stretch;
  width: calc(var(--space-6) + var(--space-8));
  padding-inline: var(--space-2);
  border-right: 1px solid var(--color-border);
  color: var(--color-text);
`;

const Fx = styled.div`
  padding-inline: var(--space-2);
  font-style: italic;
  font-family: serif;
`;

const FormulaValue = styled.div`
  display: flex;
  align-items: center;
  align-self: stretch;
  flex: 1;
  min-width: var(--space-8);
  padding-inline: var(--space-2);
  border-left: 1px solid var(--color-border);
  background: var(--color-surface-raised);
  color: var(--color-text);
`;

/* --i is the row's position, capped. Each row fades in over 240ms, 75ms after the one above: gentle, not slow (PM, 28 Nov). */
const Row = styled.div`
  display: grid;
  grid-template-columns:
    var(--space-6) calc(var(--space-8) * 2) repeat(2, calc(var(--space-8) * 1.5)) calc(var(--space-8) * 2)
    repeat(3, calc(var(--space-8) * 1.5));
  animation: ${rowIn} var(--duration-slow) var(--ease-out) backwards;
  animation-delay: calc(var(--i) * var(--duration-fast) * 0.75);
`;

const Cell = styled.div`
  position: relative;
  min-width: 0;
  padding: var(--space-1) var(--space-2);
  border-right: 1px solid var(--color-border);
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

/* Column letters and row numbers: muted, centred, shaded like Excel's frame. */
const Gutter = styled(Cell)`
  background: var(--color-surface);
  color: var(--color-text-muted);
  text-align: center;
  padding-inline: 0;
`;

/* The letter and number of the selected cell, tinted green. */
const ActiveGutter = styled(Gutter)`
  background: var(--color-success-subtle);
  color: var(--color-success);
  font-weight: var(--weight-medium);
`;

/* Clicking a title copies it. Hover lays the ghost fill over the green tint. */
const Head = styled(Cell)`
  background: var(--color-success-subtle);
  color: var(--color-success);
  font-weight: var(--weight-medium);

  &:hover {
    background-image: linear-gradient(var(--color-bg-hover), var(--color-bg-hover));
  }
`;

/* The selected cell: a 2px green border and the fill handle at its bottom-right corner. */
const Selected = styled(Head)`
  outline: 2px solid var(--color-success);
  outline-offset: -2px;

  &::after {
    content: "";
    position: absolute;
    right: 0;
    bottom: 0;
    width: calc(var(--space-1) * 1.5);
    height: calc(var(--space-1) * 1.5);
    background: var(--color-success);
    border: 1px solid var(--color-surface-raised);
  }
`;

const Hidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

const stagger = (i: number) => ({ "--i": Math.min(i, MAX_STAGGER) }) as CSSProperties;

/**
 * Clicking a title copies it; clicking anywhere else on the sheet downloads the template. The sheet is aria-hidden, so
 * nothing in it is focusable (plain divs with onClick, no buttons, no tabIndex): keyboard and screen-reader users use
 * the "Download a template" button and the hidden sentence naming the columns.
 */
export function TemplatePreview({ onDownload, withTier = true }: { onDownload: () => void; withTier?: boolean }) {
  const { toast } = useToast();
  const [selected, setSelected] = useState(0);
  const COLUMNS = withTier ? ALL_COLUMNS : ALL_COLUMNS.slice(0, -1);
  const rows = Array.from({ length: BODY_ROWS }, (_, r) => EXAMPLES[r] ?? []);

  function copy(e: MouseEvent, c: number) {
    e.stopPropagation();
    setSelected(c);
    const text = COLUMNS[c];
    navigator.clipboard?.writeText(text).then(
      () => toast({ title: `Copied "${text}"` }),
      () => toast({ title: "Couldn't copy. Select it below to copy it yourself", description: text }),
    );
  }

  return (
    <>
      <Hidden>The template has columns: {COLUMNS.join(", ")}.</Hidden>
      <Stage aria-hidden="true">
        <Sheet onClick={onDownload}>
          <Title>
            <span />
            <span />
            <span />
          </Title>
          <Formula>
            <NameBox>{LETTERS[selected]}1</NameBox>
            <Fx>fx</Fx>
            <FormulaValue>{COLUMNS[selected]}</FormulaValue>
          </Formula>
          <Row style={stagger(0)}>
            <Gutter />
            {LETTERS.map((l, c) => (c === selected ? <ActiveGutter key={l}>{l}</ActiveGutter> : <Gutter key={l}>{l}</Gutter>))}
          </Row>
          <Row style={stagger(1)}>
            <ActiveGutter>1</ActiveGutter>
            {LETTERS.map((l, c) => {
              if (c >= COLUMNS.length) return <Cell key={l} />;
              const H = c === selected ? Selected : Head;
              return (
                <H key={l} onClick={(e) => copy(e, c)}>
                  {COLUMNS[c]}
                </H>
              );
            })}
          </Row>
          {rows.map((cells, r) => (
            <Row key={r} style={stagger(r + 2)}>
              <Gutter>{r + 2}</Gutter>
              {LETTERS.map((l, c) => (
                <Cell key={l}>{cells[c] ?? ""}</Cell>
              ))}
            </Row>
          ))}
        </Sheet>
      </Stage>
    </>
  );
}
