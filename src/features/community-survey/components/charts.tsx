"use client";

import * as React from "react";
import Link from "next/link";
import { css, styled } from "next-yak";
import { ArrowDown, Info } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Tooltip } from "@/components/ui/Tooltip";
import { MIN_GROUP } from "../model";

/** Shown for a figure that can't be computed (0 of 0, a gap in the data), never NaN or a made-up 0. */
const NO_FIGURE = "—";
/** 0.8 → "80%". A missing rate is shown as no figure at all; a broken one (NaN, Infinity) as a dash. */
export const percent = (fraction: number) => (Number.isFinite(fraction) ? `${Math.round(fraction * 100)}%` : NO_FIGURE);
export const formatCount = (n: number) => (Number.isFinite(n) ? n.toLocaleString("en-CA") : NO_FIGURE);

/** The kit Card, flat: the border drawn as an inset 1px shadow so it matches the page's other hairlines at any zoom. */
export const Panel = styled(Card)`
  &&& {
    border: 0;
    box-shadow: inset 0 0 0 1px var(--color-border);
  }
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
  padding: var(--space-5);

  @media (max-width: 767px) {
    padding: var(--space-4);
  }
`;

export const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

/* ---------- Figures ---------- */

export const Figure = styled.span`
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-2);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`;

export const FigureMuted = styled.span`
  color: var(--color-text-muted);
`;

/** The bar for `count` out of `total`, or null when there's nothing to compare. */
export const shareOf = (count: number, total: number) => (total > 0 ? Math.min(1, count / total) : null);

/* ---------- Funnel ---------- */

export interface FunnelStep {
  key: string;
  label: string;
  count: number;
  /** What people who stopped before this step didn't do: "didn't open". Shown between the steps. */
  dropped?: string;
  /** A caveat on hover, beside the label. */
  hint?: string;
}

const Steps = styled.ol`
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
`;

const Step = styled.li`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
  padding: var(--space-2);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
`;

const Drop = styled.li`
  display: flex;
  align-items: center;
  gap: var(--space-1);
  padding: 0 var(--space-2);
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
`;

const RowTop = styled.span`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-3);
  min-width: 0;
`;

const Track = styled.span`
  display: block;
  height: var(--space-2);
  border-radius: var(--radius-full);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px var(--color-border);
  overflow: hidden;
`;

const Fill = styled.span`
  display: block;
  height: 100%;
  border-radius: var(--radius-full);
  background: var(--color-primary);
  transition: width var(--duration-slow) var(--ease-out);
`;

const HintLabel = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
`;

/* Only the icon opens the hint, on hover or keyboard focus. The hit area is 24px square, past the 14px icon, without moving anything. */
const HintIcon = styled.span`
  position: relative;
  display: inline-flex;
  border-radius: var(--radius-full);
  color: var(--color-text-muted);
  cursor: default;

  &::before {
    content: "";
    position: absolute;
    top: 50%;
    left: 50%;
    width: var(--space-5);
    height: var(--space-5);
    transform: translate(-50%, -50%);
  }
  &:hover {
    color: var(--color-text);
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
`;

/** The step's name, with its caveat behind an info icon when it has one. */
function StepName({ step }: { step: FunnelStep }) {
  if (!step.hint) return <>{step.label}</>;
  return (
    <HintLabel>
      {step.label}
      <Tooltip content={step.hint}>
        <HintIcon tabIndex={0} role="img" aria-label={step.hint}>
          <Icon icon={Info} size={14} />
        </HintIcon>
      </Tooltip>
    </HintLabel>
  );
}

/** The muted figure beside a step's count: its share of the first step, the same as its bar. Under MIN_GROUP, none. */
function shareOfFirst(i: number, count: number, first: number): React.ReactNode {
  return i > 0 && first >= MIN_GROUP ? <FigureMuted>{percent(count / first)}</FigureMuted> : null;
}

/**
 * Sent → opened → started → finished. Each bar and its figure are a share of the first step, and the people lost
 * since the step before sit between the steps with an arrow.
 */
export function FunnelRows({ steps, label }: { steps: FunnelStep[]; label: string }) {
  const first = steps[0]?.count ?? 0;
  return (
    <Steps aria-label={label}>
      {steps.map((step, i) => {
        const before = i > 0 ? steps[i - 1] : null;
        const lost = before ? Math.max(0, before.count - step.count) : 0;
        return (
          <React.Fragment key={step.key}>
            {before && step.dropped && lost > 0 && (
              <Drop aria-hidden="true">
                <Icon icon={ArrowDown} size={12} />
                {formatCount(lost)} {step.dropped}
              </Drop>
            )}
            <Step>
              <RowTop>
                <span>
                  <StepName step={step} />
                </span>
                <Figure>
                  <span>{formatCount(step.count)}</span>
                  {shareOfFirst(i, step.count, first)}
                </Figure>
              </RowTop>
              <Track aria-hidden="true">
                <Fill style={{ width: `${(shareOf(step.count, first) ?? 0) * 100}%` }} />
              </Track>
            </Step>
          </React.Fragment>
        );
      })}
    </Steps>
  );
}

/* ---------- Funnel, as columns ---------- */

/* One column per step, side by side; on a narrow panel the rows above take over (see FunnelChart). */
const Columns = styled.ol`
  display: grid;
  grid-template-columns: repeat(var(--steps), minmax(0, 1fr));
  column-gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
`;

/* Head, bar and foot share rows across the columns, so every count and every drop-off line up. */
const Column = styled.li`
  display: grid;
  grid-row: span 3;
  grid-template-rows: subgrid;
  row-gap: var(--space-2);
  min-width: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
`;

const ColumnHead = styled.span`
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

const ColumnLabel = styled.span`
  color: var(--color-text-muted);
`;

const ColumnValue = styled.span`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: var(--space-2);
  font-variant-numeric: tabular-nums;
`;

const ColumnCount = styled.span`
  font-size: var(--text-lg);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
  color: var(--color-text);
`;

/* The plot: three 64px bands tall, the bar standing on a shared baseline. */
const Plot = styled.span`
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  height: calc(var(--space-8) * 3);
  border-bottom: 1px solid var(--color-border-strong);
`;

/* The people lost since the step before: the same bar, hatched, on top of the people who carried on. */
const Lost = styled.span`
  display: block;
  border-radius: var(--radius-sm) var(--radius-sm) 0 0;
  background: repeating-linear-gradient(
    135deg,
    var(--color-primary-subtle) 0 var(--space-1),
    transparent var(--space-1) var(--space-2)
  );
  box-shadow: inset 0 0 0 1px var(--color-primary-subtle);
  transition: height var(--duration-slow) var(--ease-out);
`;

const Kept = styled.span`
  display: block;
  border-radius: var(--radius-sm) var(--radius-sm) 0 0;
  background: var(--color-primary);
  transition: height var(--duration-slow) var(--ease-out);

  ${Lost} + & {
    border-radius: 0;
  }
`;

const ColumnFoot = styled.span`
  display: flex;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;

  & > svg {
    flex-shrink: 0;
  }
`;

const ChartShell = styled.div`
  container-type: inline-size;
  min-width: 0;
`;

const Wide = styled.div`
  @container (max-width: 559px) {
    display: none;
  }
`;

const Narrow = styled.div`
  display: none;

  @container (max-width: 559px) {
    display: block;
  }
`;

const pct = (part: number, whole: number) => `${(shareOf(part, whole) ?? 0) * 100}%`;

/**
 * Sent → opened → started → finished as standing bars on one baseline. Each bar is a share of the first step;
 * the hatched part on top is the people lost since the step before, and the line under it says how many.
 * The muted figure beside each count is the same share of the first step as its bar. Below 560px wide it becomes rows.
 */
export function FunnelChart({ steps, label }: { steps: FunnelStep[]; label: string }) {
  const first = steps[0]?.count ?? 0;
  return (
    <ChartShell>
      <Wide>
        <Columns aria-label={label} style={{ "--steps": steps.length } as React.CSSProperties}>
          {steps.map((step, i) => {
            const before = i > 0 ? steps[i - 1] : null;
            const lost = before ? Math.max(0, before.count - step.count) : 0;
            return (
              <Column key={step.key}>
                <ColumnHead>
                  <ColumnLabel>
                    <StepName step={step} />
                  </ColumnLabel>
                  <ColumnValue>
                    <ColumnCount>{formatCount(step.count)}</ColumnCount>
                    {shareOfFirst(i, step.count, first)}
                  </ColumnValue>
                </ColumnHead>
                <Plot aria-hidden="true">
                  {lost > 0 && <Lost style={{ height: pct(lost, first) }} />}
                  <Kept style={{ height: pct(step.count, first) }} />
                </Plot>
                <ColumnFoot>
                  {before && step.dropped && lost > 0 && (
                    <>
                      <Icon icon={ArrowDown} size={12} />
                      <span>
                        {formatCount(lost)} {step.dropped}
                      </span>
                    </>
                  )}
                </ColumnFoot>
              </Column>
            );
          })}
        </Columns>
      </Wide>
      <Narrow>
        <FunnelRows steps={steps} label={label} />
      </Narrow>
    </ChartShell>
  );
}

/* ---------- Answers: one calm encoding per chart ---------- */

/**
 * Step `i` of `n` from the primary colour toward the surface, so the first (biggest) part is darkest. Every part
 * also has its figure in text beside its swatch, so no colour carries meaning on its own.
 */
/** How far the lightest step fades toward the surface: any further and it drops under 3:1 against the panel. */
const SHADE_FADE = 40;

export function shade(i: number, n: number): string {
  const strength = n <= 1 ? 100 : Math.round(100 - (i * SHADE_FADE) / (n - 1));
  return `color-mix(in srgb, var(--color-primary) ${strength}%, var(--color-surface))`;
}

/** The colour of a choice no longer in the survey. */
export const RETIRED_SHADE = "var(--color-border-strong)";

const SwatchBox = styled.span`
  display: inline-block;
  flex-shrink: 0;
  width: var(--space-3);
  height: var(--space-3);
  border-radius: var(--radius-sm);
  /* Centres the square on the first line of a label that wraps. */
  margin-top: calc((1lh - var(--space-3)) / 2);
`;

export function Swatch({ color }: { color: string }) {
  return <SwatchBox aria-hidden="true" style={{ background: color }} />;
}

const Whole = styled.span`
  display: flex;
  gap: calc(var(--space-1) / 2);
  height: var(--space-3);
  border-radius: var(--radius-sm);
  overflow: hidden;
`;

const Part = styled.span`
  display: block;
  min-width: var(--space-1);
  flex-basis: 0;
  flex-shrink: 1;
  transition: flex-grow var(--duration-slow) var(--ease-out);
`;

export interface WholePart {
  key: string;
  count: number;
  color: string;
}

/** One bar split into parts that add up to the whole: one choice per person. Parts with no one are left out. */
export function WholeBar({ parts }: { parts: WholePart[] }) {
  return (
    <Whole aria-hidden="true">
      {parts
        .filter((p) => p.count > 0)
        .map((p) => (
          <Part key={p.key} style={{ flexGrow: p.count, background: p.color }} />
        ))}
    </Whole>
  );
}

const AnswerTrack = styled.span`
  display: block;
  height: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--color-bg-hover);
  overflow: hidden;
`;

const AnswerFill = styled.span`
  display: block;
  height: 100%;
  border-radius: var(--radius-sm);
  background: var(--color-primary);
  transition: width var(--duration-slow) var(--ease-out);

  &[data-retired] {
    background: var(--color-border-strong);
  }
`;

/** One answer's bar on the Answers tab: as tall as the one-choice bar, on a quiet track. */
export function AnswerBar({ fraction, retired = false }: { fraction: number | null; retired?: boolean }) {
  return (
    <AnswerTrack aria-hidden="true">
      <AnswerFill data-retired={retired ? "" : undefined} style={{ width: `${(fraction ?? 0) * 100}%` }} />
    </AnswerTrack>
  );
}

/** "45%", or the count under MIN_GROUP: one figure per row. The count is read out with the label. */
export function oneFigure(count: number, total: number, pct?: number | null): React.ReactNode {
  const shown = total >= MIN_GROUP ? (pct ?? Math.round((count / total) * 100)) : null;
  return <Figure>{shown === null ? formatCount(count) : `${shown}%`}</Figure>;
}

export interface MarkedItem {
  key: string;
  label: string;
  /** Before the label: a swatch. */
  marker?: React.ReactNode;
  value: React.ReactNode;
  /** Under the label, when the row has a bar of its own. */
  bar?: React.ReactNode;
  /** Read after the label: the count behind the figure. */
  description?: string;
  href?: string;
  retired?: boolean;
}

/*
 * Answer rows sit flush with the question title: no side padding, and no hover fill to bleed past the edges.
 * A link row says so by underlining its label on hover; keyboard focus gets the kit ring around the row.
 */
const answerRow = css`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
  padding: var(--space-1) 0;
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  text-decoration: none;

  &[data-retired] {
    color: var(--color-text-muted);
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
`;

const AnswerName = styled.span`
  text-decoration-thickness: 1px;
  text-underline-offset: 0.2em;
`;

const AnswerLabel = styled.span`
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  min-width: 0;
  overflow-wrap: anywhere;
`;

const AnswerLink = styled(Link)`
  ${answerRow}

  &:hover ${AnswerName} {
    text-decoration-line: underline;
  }
`;

const AnswerShell = styled.div`
  ${answerRow}
`;

const AnswerTop = styled.span`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-3);
  min-width: 0;
`;

const answerListStyles = css`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
`;
const AnswerList = styled.ul`
  ${answerListStyles}
`;
const AnswerOrderedList = styled.ol`
  ${answerListStyles}
`;

function MarkedRow({ item }: { item: MarkedItem }) {
  const retired = item.retired === true;
  const content = (
    <>
      <AnswerTop>
        <AnswerLabel>
          {item.marker}
          <AnswerName>
            {item.label}
            {item.description && <VisuallyHidden>, {item.description}</VisuallyHidden>}
            {retired && <VisuallyHidden>, no longer in the survey</VisuallyHidden>}
          </AnswerName>
        </AnswerLabel>
        {item.value}
      </AnswerTop>
      {item.bar}
    </>
  );
  const row = item.href ? (
    <AnswerLink href={item.href} data-retired={retired ? "" : undefined}>
      {content}
    </AnswerLink>
  ) : (
    <AnswerShell data-retired={retired ? "" : undefined} tabIndex={retired ? 0 : undefined}>
      {content}
    </AnswerShell>
  );
  return <li>{retired ? <Tooltip content="No longer in the survey" pinOnClick={false}>{row}</Tooltip> : row}</li>;
}

/** Answer rows: a label with one figure, and a bar or a swatch. A row with an `href` opens the people behind it. */
export function MarkedRows({ items, label }: { items: MarkedItem[]; label: string }) {
  return (
    <AnswerList aria-label={label}>
      {items.map((item) => (
        <MarkedRow key={item.key} item={item} />
      ))}
    </AnswerList>
  );
}

/* ---------- Ranking: a list in order of average rank, the spread behind each average on hover ---------- */

const SUFFIX: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" };
const ordinal = (n: number) => {
  const tens = n % 100;
  return tens >= 11 && tens <= 13 ? `${n}th` : `${n}${SUFFIX[n % 10] ?? "th"}`;
};

const Spark = styled.span`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
`;

const SparkBars = styled.span`
  display: flex;
  align-items: flex-end;
  gap: calc(var(--space-1) / 2);
  height: var(--space-6);
`;

const SparkBar = styled.span`
  display: block;
  width: var(--space-2);
  min-height: calc(var(--space-1) / 2);
  border-radius: calc(var(--radius-sm) / 2);
  background: currentColor;
`;

const SparkEnds = styled.span`
  display: flex;
  justify-content: space-between;
  gap: var(--space-3);
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  opacity: 0.8;
  font-variant-numeric: tabular-nums;
`;

/** How many people put a choice 1st, 2nd, 3rd…: a column per place, the ends labelled. */
export function RankSpread({ positions }: { positions: number[] }) {
  const most = Math.max(1, ...positions);
  return (
    <Spark>
      <SparkBars aria-hidden="true">
        {positions.map((n, i) => (
          <SparkBar key={i} style={{ height: `${(n / most) * 100}%` }} />
        ))}
      </SparkBars>
      <SparkEnds aria-hidden="true">
        <span>1st</span>
        <span>{ordinal(positions.length)}</span>
      </SparkEnds>
      <VisuallyHidden>{positions.map((n, i) => `${formatCount(n)} put it ${ordinal(i + 1)}`).join(", ")}</VisuallyHidden>
    </Spark>
  );
}

export interface RankRow {
  key: string;
  label: string;
  /** Null under MIN_GROUP: a dash with the reason on hover or focus, no spread. */
  average: number | null;
  positions?: number[];
  href?: string;
  retired?: boolean;
}

/* The average comes first, in its own column, so the eye reads number then name without crossing the row. */
const RankItem = styled.li`
  display: grid;
  grid-template-columns: var(--space-6) minmax(0, 1fr);
  align-items: baseline;
  gap: var(--space-3);
  min-width: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);

  &[data-retired] {
    color: var(--color-text-muted);
  }
`;

const RankLabel = styled(Link)`
  min-width: 0;
  padding: var(--space-1) 0;
  border-radius: var(--radius-sm);
  color: inherit;
  text-decoration: none;
  overflow-wrap: anywhere;
  text-decoration-thickness: 1px;
  text-underline-offset: 0.2em;

  &:hover {
    text-decoration-line: underline;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
`;

const RankText = styled.span`
  min-width: 0;
  padding: var(--space-1) 0;
  overflow-wrap: anywhere;
`;

const Average = styled.span`
  justify-self: start;
  border-radius: var(--radius-sm);
  font-variant-numeric: tabular-nums;
  cursor: default;

  &[tabindex] {
    text-decoration-line: underline;
    text-decoration-style: dotted;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.25em;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
`;

/**
 * Best average first. The label opens the people who ranked it; the average shows its spread on hover or focus.
 * `ordered={false}` when no row has an average: the list is then in A to Z order, not a ranking.
 */
export function RankList({ rows, label, ordered = true }: { rows: RankRow[]; label: string; ordered?: boolean }) {
  const List = ordered ? AnswerOrderedList : AnswerList;
  return (
    <List aria-label={label}>
      {rows.map((r) => {
        const name = (
          <>
            {r.label}
            {r.retired && <VisuallyHidden>, no longer in the survey</VisuallyHidden>}
          </>
        );
        let average: React.ReactNode;
        if (r.average === null) {
          average = (
            <Tooltip content={`Fewer than ${MIN_GROUP} people ranked it`} side="top">
              <Average tabIndex={0}>
                <span aria-hidden="true">—</span>
                <VisuallyHidden>Fewer than {MIN_GROUP} people ranked it</VisuallyHidden>
              </Average>
            </Tooltip>
          );
        } else if (r.positions && r.positions.length > 1) {
          average = (
            <Tooltip content={<RankSpread positions={r.positions} />} side="top">
              <Average tabIndex={0}>{r.average.toFixed(1)}</Average>
            </Tooltip>
          );
        } else {
          average = <Average>{r.average.toFixed(1)}</Average>;
        }
        return (
          <RankItem key={r.key} data-retired={r.retired ? "" : undefined}>
            {average}
            {r.href ? <RankLabel href={r.href}>{name}</RankLabel> : <RankText>{name}</RankText>}
          </RankItem>
        );
      })}
    </List>
  );
}
