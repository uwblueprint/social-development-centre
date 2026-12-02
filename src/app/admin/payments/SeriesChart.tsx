"use client";

import * as React from "react";
import { styled } from "next-yak";
import { TooltipContent, TooltipRoot, TooltipTrigger } from "@/components/ui/Tooltip";

/*
 * One series over time (money per week, month, quarter or year), drawn three ways so the PM can compare them on
 * Overview with ?chart=a|b|c:
 *   columns (a)  fewer, wider columns with each value printed on top: no y-axis to read. The default.
 *   line    (b)  one smooth line with a soft area under it, the latest value marked and printed.
 *   list    (c)  a horizontal bar per period, newest first, the value at the end of each bar.
 *
 * All three share one interaction: the chart is one tab stop; arrow keys (and Home/End) move through the periods, a
 * live region reads each out, and Enter opens that period (`onPick`). Pointer: hover or tap reads a period, a click
 * opens it. A visually hidden table carries the same numbers for screen readers. Built here first; it moves to the
 * kit once the PM picks a layout.
 */

export type SeriesLayout = "columns" | "line" | "list";

export interface SeriesPoint {
  key: string;
  /** Short axis or row label: "Nov 1–7", "Mar", "Jan–Mar 2026", "2025". */
  label: string;
  /** The full name of the period, for the tooltip, live region and table: "Nov 1–7, 2026". */
  title: string;
  value: number;
  /** The period today falls in: still filling up, so it is the highlighted one. */
  current: boolean;
  /** Starts after today: a slot with nothing in it yet. */
  future: boolean;
}

export interface SeriesChartProps {
  layout: SeriesLayout;
  /** What is measured, e.g. "Earned". */
  name: string;
  /** The period size, e.g. "month", for "Earned each month". */
  unit: string;
  points: SeriesPoint[];
  /** The full value, e.g. "$1,234". */
  format: (value: number) => string;
  /** A short value for labels on the chart, e.g. "$1.2k". */
  formatShort: (value: number) => string;
  /** Opens a period (Enter, or a click). Without it, periods are read only. */
  onPick?: (point: SeriesPoint) => void;
}

/** A whole, round step (1, 2, 5, 10, 20, 50 …) giving about `parts` intervals over `span`. */
function niceStep(span: number, parts: number) {
  const target = Math.max(span, 1) / parts;
  const power = 10 ** Math.floor(Math.log10(target));
  return Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((x) => x >= target) ?? 10 * power);
}

/** The scale: zero is always on it, and a period below zero (refunds, chargebacks) takes it under. */
function scale(points: SeriesPoint[], parts: number) {
  const shown = points.filter((p) => !p.future);
  const top = Math.max(...shown.map((p) => p.value), 0);
  const bottom = Math.min(...shown.map((p) => p.value), 0);
  const step = niceStep(top - bottom, parts);
  const hi = Math.max(step, Math.ceil(top / step) * step);
  const lo = bottom < 0 ? Math.floor(bottom / step) * step : 0;
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  return { ticks, pct: (v: number) => ((v - lo) / (hi - lo)) * 100 };
}

const reading = (p: SeriesPoint, format: (v: number) => string) => `${p.title}: ${format(p.value)}${p.current ? " so far" : ""}`;

// ---------- shared: keyboard, live region, hidden table ----------

function useNav(points: SeriesPoint[], order: number[], onPick?: (p: SeriesPoint) => void) {
  const [active, setActive] = React.useState<number | null>(null);
  const usable = order.filter((i) => !points[i].future);
  const restingIndex = points.findIndex((p) => p.current);
  const resting = restingIndex >= 0 ? restingIndex : (usable[usable.length - 1] ?? 0);
  function onKeyDown(event: React.KeyboardEvent) {
    const at = usable.indexOf(active ?? resting);
    const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
    const back = event.key === "ArrowLeft" || event.key === "ArrowUp";
    let next: number | null = null;
    if ((forward || back) && active === null) next = resting;
    else if (forward) next = usable[Math.min(at + 1, usable.length - 1)];
    else if (back) next = usable[Math.max(at - 1, 0)];
    else if (event.key === "Home") next = usable[0];
    else if (event.key === "End") next = usable[usable.length - 1];
    if (next !== null && next !== undefined) {
      event.preventDefault();
      setActive(next);
      return;
    }
    if (onPick && (event.key === "Enter" || event.key === " ") && active !== null) {
      event.preventDefault();
      onPick(points[active]);
    }
  }
  return { active, setActive, onKeyDown };
}

const VisuallyHidden = styled.div`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

function HiddenTable({ name, unit, points, format }: Pick<SeriesChartProps, "name" | "unit" | "points" | "format">) {
  return (
    <VisuallyHidden>
      <table>
        <caption>
          {name} each {unit}
        </caption>
        <thead>
          <tr>
            <th scope="col">{unit.charAt(0).toUpperCase() + unit.slice(1)}</th>
            <th scope="col">{name}</th>
          </tr>
        </thead>
        <tbody>
          {points
            .filter((p) => !p.future)
            .map((p) => (
              <tr key={p.key}>
                <th scope="row">{p.title}</th>
                <td>
                  {format(p.value)}
                  {p.current ? " so far" : ""}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </VisuallyHidden>
  );
}

/* The one tab stop. Its ring shows on keyboard focus only. */
const Group = styled.div`
  position: relative;
  min-width: 0;
  border-radius: var(--radius-sm);
  outline: none;

  &:focus-visible {
    box-shadow: var(--focus-ring);
  }
`;

const Root = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-top: var(--space-2);
  min-width: 0;
`;

/** The chart, in the layout asked for. */
export function SeriesChart(props: SeriesChartProps) {
  const { layout, name, unit, points, format, onPick } = props;
  // The list reads newest first; columns and the line read left to right, oldest first.
  const order = React.useMemo(() => {
    const all = points.map((_, i) => i);
    return layout === "list" ? all.filter((i) => !points[i].future).reverse() : all;
  }, [points, layout]);
  const nav = useNav(points, order, onPick);
  const spoken = nav.active !== null && points[nav.active] && !points[nav.active].future ? reading(points[nav.active], format) : "";
  const hint = `Use the arrow keys to read each ${unit}${onPick ? ", and Enter to see its payments" : ""}.`;
  return (
    <Root data-chart={layout}>
      <VisuallyHidden aria-live="polite">{spoken}</VisuallyHidden>
      <Group
        role="group"
        aria-label={`${name} each ${unit}. ${hint}`}
        tabIndex={0}
        onKeyDown={nav.onKeyDown}
        onBlur={() => nav.setActive(null)}
        onPointerLeave={() => nav.setActive(null)}
      >
        {layout === "columns" && <Columns {...props} active={nav.active} setActive={nav.setActive} />}
        {layout === "line" && <Line {...props} active={nav.active} setActive={nav.setActive} />}
        {layout === "list" && <BarList {...props} order={order} active={nav.active} setActive={nav.setActive} />}
      </Group>
      <HiddenTable name={name} unit={unit} points={points} format={format} />
    </Root>
  );
}

interface LayoutProps extends SeriesChartProps {
  active: number | null;
  setActive: React.Dispatch<React.SetStateAction<number | null>>;
}

/** A period's hit area, with its tooltip. Future periods have neither. */
function Hit({
  point,
  index,
  active,
  setActive,
  format,
  onPick,
  children,
}: Pick<LayoutProps, "active" | "setActive" | "format" | "onPick"> & { point: SeriesPoint; index: number; children: React.ReactElement }) {
  if (point.future) return children;
  return (
    <TooltipRoot open={active === index} disableHoverableContent onOpenChange={(next) => setActive((now) => (next ? index : now === index ? null : now))}>
      <TooltipTrigger asChild>
        {React.cloneElement(children as React.ReactElement<React.HTMLAttributes<HTMLElement>>, {
          onPointerDown: () => setActive(index),
          onClick: () => onPick?.(point),
        })}
      </TooltipTrigger>
      <TooltipContent side="top" motion="none">
        {reading(point, format)}
      </TooltipContent>
    </TooltipRoot>
  );
}

// ---------- a: columns ----------

const PLOT = "calc(var(--space-8) * 3.75)";
const PLOT_PHONE = "calc(var(--space-8) * 3.125)";
/* Room above the tallest column for its value. */
const VALUE_LINE = "calc(var(--text-xs) * var(--leading-ui) + var(--space-1))";

const ColumnsPlot = styled.div`
  position: relative;
  display: flex;
  align-items: stretch;
  gap: var(--space-3);
  height: ${PLOT};
  padding-top: ${VALUE_LINE};

  @media (max-width: 767px) {
    gap: var(--space-1);
    height: ${PLOT_PHONE};
  }
`;

const Slot = styled.div<{ $pick: boolean }>`
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  max-width: calc(var(--space-8) * 2);
  margin-inline: auto;
  border-radius: var(--radius-sm);
  cursor: ${({ $pick }) => ($pick ? "pointer" : "default")};
  transition: background var(--duration-fast) var(--ease-out);

  &[data-active] {
    background: var(--color-bg-hover);
  }
`;

const ColumnBar = styled.span<{ $highlight: boolean }>`
  position: absolute;
  left: 0;
  right: 0;
  border-radius: var(--radius-sm) var(--radius-sm) 0 0;
  background: ${({ $highlight }) => ($highlight ? "var(--chart-highlight)" : "var(--chart-neutral)")};

  &[data-below] {
    border-radius: 0 0 var(--radius-sm) var(--radius-sm);
  }
`;

const ColumnValue = styled.span`
  position: absolute;
  left: 50%;
  transform: translate(-50%, calc(var(--space-1) * -1));
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;

  /* Narrow screens: only every other value, so they never run together; the current one always shows. */
  @media (max-width: 767px) {
    &[data-minor] {
      visibility: hidden;
    }
  }
`;

const XLabels = styled.div`
  display: flex;
  gap: var(--space-3);
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);

  & > span {
    flex: 1 1 0;
    min-width: 0;
    max-width: calc(var(--space-8) * 2);
    margin-inline: auto;
    display: flex;
    justify-content: center;
    white-space: nowrap;
  }

  @media (max-width: 767px) {
    gap: var(--space-1);

    & > span[data-minor] {
      visibility: hidden;
    }
  }
`;

/** Every other label from the end (so the latest always shows) once there are more than six. */
const minorAt = (i: number, n: number) => n > 6 && (n - 1 - i) % 2 === 1;

function Columns({ points, format, formatShort, onPick, active, setActive }: LayoutProps) {
  const { pct } = scale(points, 4);
  const zero = pct(0);
  return (
    <>
      <ColumnsPlot aria-hidden="true">
        {points.map((p, i) => {
          const top = Math.max(pct(p.value), zero);
          const slot = (
            <Slot key={p.key} $pick={!!onPick && !p.future} data-active={active === i ? "" : undefined}>
              {/* The baseline sits at zero inside each slot, so the plot's own line only shows between them. */}
              <Baseline style={{ bottom: `${zero}%` }} />
              {!p.future && p.value > 0 && <ColumnBar $highlight={p.current} style={{ bottom: `${zero}%`, height: `${top - zero}%` }} />}
              {!p.future && p.value < 0 && <ColumnBar $highlight={p.current} data-below="" style={{ bottom: `${pct(p.value)}%`, height: `${zero - pct(p.value)}%` }} />}
              {!p.future && (
                <ColumnValue data-minor={minorAt(i, points.length) && !p.current ? "" : undefined} style={{ bottom: `${top}%` }}>
                  {formatShort(p.value)}
                </ColumnValue>
              )}
            </Slot>
          );
          return (
            <Hit key={p.key} point={p} index={i} active={active} setActive={setActive} format={format} onPick={onPick}>
              {slot}
            </Hit>
          );
        })}
      </ColumnsPlot>
      <XLabels aria-hidden="true">
        {points.map((p, i) => (
          <span key={p.key} data-minor={minorAt(i, points.length) ? "" : undefined}>
            {p.label}
          </span>
        ))}
      </XLabels>
    </>
  );
}

const Baseline = styled.span`
  position: absolute;
  left: calc(var(--space-3) * -0.5);
  right: calc(var(--space-3) * -0.5);
  border-top: 1px solid var(--color-border-strong);
  pointer-events: none;
`;

// ---------- b: line ----------

const LineFigure = styled.div`
  display: grid;
  grid-template-columns: var(--space-7) minmax(0, 1fr);
  column-gap: var(--space-2);
  row-gap: var(--space-2);
  min-width: 0;
`;

const YAxis = styled.div`
  position: relative;
  font-size: var(--text-xs);
  line-height: var(--leading-none);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;

  & > span {
    position: absolute;
    left: 0;
    transform: translateY(50%);
    white-space: nowrap;
  }
`;

const LinePlot = styled.div`
  position: relative;
  height: ${PLOT};

  @media (max-width: 767px) {
    height: ${PLOT_PHONE};
  }

  & > svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
`;

const Grid = styled.span<{ $base: boolean }>`
  position: absolute;
  left: 0;
  right: 0;
  transform: translateY(50%);
  border-top: 1px solid ${({ $base }) => ($base ? "var(--color-border-strong)" : "var(--color-border)")};
  pointer-events: none;
`;

const Hits = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
`;

const HitZone = styled.div<{ $pick: boolean }>`
  position: relative;
  flex: 1 1 0;
  cursor: ${({ $pick }) => ($pick ? "pointer" : "default")};

  /* A quiet guide line through the period being read. */
  &[data-active]::after {
    content: "";
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    border-left: 1px solid var(--color-border-strong);
  }
`;

const Dot = styled.span<{ $highlight: boolean }>`
  position: absolute;
  width: var(--space-2);
  height: var(--space-2);
  border-radius: var(--radius-full);
  transform: translate(-50%, 50%);
  background: ${({ $highlight }) => ($highlight ? "var(--chart-highlight)" : "var(--chart-neutral)")};
  box-shadow: 0 0 0 2px var(--color-bg);
  pointer-events: none;
`;

/* The latest value, printed beside its dot. */
const Latest = styled.span`
  position: absolute;
  /* Up and to the left of the dot, so it never runs off the plot's right edge. */
  transform: translate(-100%, calc(var(--space-2) * -1));
  padding-right: var(--space-1);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  line-height: var(--leading-ui);
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  pointer-events: none;
`;

const LineLabels = styled(XLabels)`
  grid-column: 2;
  gap: 0;

  & > span {
    max-width: none;
  }
`;

/**
 * A smooth path through the points that never overshoots them (monotone cubic, Fritsch–Carlson), so a quiet month
 * between two busy ones never dips below zero on the drawing.
 */
function smoothPath(xy: [number, number][]) {
  const n = xy.length;
  if (n === 0) return "";
  if (n === 1) return `M${xy[0][0]},${xy[0][1]}`;
  const dx = xy.slice(1).map((p, i) => p[0] - xy[i][0]);
  const slope = xy.slice(1).map((p, i) => (p[1] - xy[i][1]) / dx[i]);
  const m = xy.map((_, i) => (i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2));
  for (let i = 0; i < n - 1; i += 1) {
    if (slope[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / slope[i];
    const b = m[i + 1] / slope[i];
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      m[i] = t * a * slope[i];
      m[i + 1] = t * b * slope[i];
    }
  }
  let d = `M${xy[0][0]},${xy[0][1]}`;
  for (let i = 0; i < n - 1; i += 1) {
    const h = dx[i] / 3;
    d += ` C${xy[i][0] + h},${xy[i][1] + m[i] * h} ${xy[i + 1][0] - h},${xy[i + 1][1] - m[i + 1] * h} ${xy[i + 1][0]},${xy[i + 1][1]}`;
  }
  return d;
}

function Line({ points, format, formatShort, onPick, active, setActive }: LayoutProps) {
  const { ticks, pct } = scale(points, 2);
  const n = points.length;
  const x = (i: number) => ((i + 0.5) / n) * 100;
  const shown = points.map((p, i) => ({ p, i })).filter(({ p }) => !p.future);
  const xy = shown.map(({ p, i }) => [x(i), 100 - pct(p.value)] as [number, number]);
  const line = smoothPath(xy);
  const base = 100 - pct(0);
  const area = xy.length > 0 ? `${line} L${xy[xy.length - 1][0]},${base} L${xy[0][0]},${base} Z` : "";
  const last = shown[shown.length - 1];
  return (
    <LineFigure aria-hidden="true">
      <YAxis>
        {ticks.map((t) => (
          <span key={t} style={{ bottom: `${pct(t)}%` }}>
            {formatShort(t)}
          </span>
        ))}
      </YAxis>
      <LinePlot>
        {ticks.map((t) => (
          <Grid key={t} $base={t === 0} style={{ bottom: `${pct(t)}%` }} />
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
          <path d={area} fill="var(--chart-neutral)" fillOpacity={0.16} stroke="none" />
          <path d={line} fill="none" stroke="var(--chart-neutral)" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        {active !== null && !points[active]?.future && <Dot $highlight={points[active].current} style={{ left: `${x(active)}%`, bottom: `${pct(points[active].value)}%` }} />}
        {last && (
          <>
            <Dot $highlight style={{ left: `${x(last.i)}%`, bottom: `${pct(last.p.value)}%` }} />
            <Latest style={{ left: `${x(last.i)}%`, bottom: `${pct(last.p.value)}%` }}>
              {format(last.p.value)}
            </Latest>
          </>
        )}
        <Hits>
          {points.map((p, i) => (
            <Hit key={p.key} point={p} index={i} active={active} setActive={setActive} format={format} onPick={onPick}>
              <HitZone $pick={!!onPick && !p.future} data-active={active === i ? "" : undefined} />
            </Hit>
          ))}
        </Hits>
      </LinePlot>
      <LineLabels>
        {points.map((p, i) => (
          <span key={p.key} data-minor={minorAt(i, n) ? "" : undefined}>
            {p.label}
          </span>
        ))}
      </LineLabels>
    </LineFigure>
  );
}

// ---------- c: bar list ----------

const ListRows = styled.div`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr) max-content;
  column-gap: var(--space-3);
  min-width: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
`;

const PeriodRow = styled.div<{ $pick: boolean }>`
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: center;
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  cursor: ${({ $pick }) => ($pick ? "pointer" : "default")};
  transition: background var(--duration-fast) var(--ease-out);

  &[data-active] {
    background: var(--color-bg-hover);
  }
`;

const RowLabel = styled.span`
  color: var(--color-text-muted);
  white-space: nowrap;
`;

const Track = styled.span`
  position: relative;
  height: var(--space-3);
`;

const RowBar = styled.span<{ $highlight: boolean }>`
  position: absolute;
  top: 0;
  bottom: 0;
  min-width: 2px;
  border-radius: var(--radius-sm);
  background: ${({ $highlight }) => ($highlight ? "var(--chart-highlight)" : "var(--chart-neutral)")};
`;

const RowValue = styled.span`
  justify-self: end;
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;

  & > span {
    color: var(--color-text-muted);
  }
`;

function BarList({ points, format, onPick, order, active, setActive }: LayoutProps & { order: number[] }) {
  const { pct } = scale(points, 4);
  const zero = pct(0);
  return (
    <ListRows aria-hidden="true">
      {order.map((i) => {
        const p = points[i];
        const end = pct(p.value);
        return (
          <PeriodRow
            key={p.key}
            $pick={!!onPick}
            data-active={active === i ? "" : undefined}
            onPointerEnter={() => setActive(i)}
            onPointerDown={() => setActive(i)}
            onClick={() => onPick?.(p)}
          >
            <RowLabel>{p.title}</RowLabel>
            <Track>
              <RowBar $highlight={p.current} style={{ left: `${Math.min(zero, end)}%`, width: `${Math.abs(end - zero)}%` }} />
            </Track>
            <RowValue>
              {format(p.value)}
              {p.current && <span> so far</span>}
            </RowValue>
          </PeriodRow>
        );
      })}
    </ListRows>
  );
}
