"use client";

/*
 * Where the dev labs' pills sit, and how they move. By default they stack in the open sidebar's empty band,
 * between the last nav item and the footer (Admins, Settings, Documentation), so they never cover the nav or
 * the page. Without a docked sidebar (collapsed, the phone drawer, member-facing design screens) they fall back
 * to a small stack at the bottom left. Either pill can be dragged anywhere (on its grip, or on the pill once
 * the pointer moves a few px, which then doesn't count as a click), or moved with the arrow keys on a focused
 * grip (Shift for bigger steps). A moved pill remembers where it is per browser; double-click the grip (or press
 * Home on it) to put it back. The Sidebar pattern is left untouched: this only reads its DOM.
 *
 * Whenever a pill would otherwise float over the page (sidebar collapsed, narrow screens) and hasn't been
 * moved by hand, the pills fold into one small round "Review tools" button in the bottom-left corner. Its
 * menu opens either lab, and the main area gets bottom padding while it shows, so it never covers content.
 */
import * as React from "react";
import { styled } from "next-yak";
import { FlaskConical, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/DropdownMenu";
import { Icon } from "@/components/ui/Icon";

/** Order in the stack, from the bottom up. */
export type PillSlot = 0 | 1;

type Point = { left: number; top: number };
type Placement = { point: Point; maxWidth: number };
/** The pill's default spot plus the sizes needed to keep a moved one on screen. */
type Layout = Placement & { docked: boolean; corner: number; width: number; height: number; vw: number; vh: number };

/* Layout math in px, matching --space-2/3/4 so the stack lines up with the sidebar's own padding. */
const GAP = 8;
const SIDEBAR_INSET = 12;
const EDGE = 16;
const FALLBACK_MAX = 360;
/** Movement before a press on the pill becomes a drag instead of a click. */
const DRAG_THRESHOLD = 4;
const STEP = 8;
const BIG_STEP = 40;
const MOBILE_MAX = 767;

const Floating = styled.div`
  position: fixed;
  left: var(--space-4);
  bottom: var(--space-4);
  z-index: var(--z-nav);
  display: flex;
  align-items: center;
  min-width: 0;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-full);
  background: var(--color-surface-raised);
  box-shadow: var(--shadow-sm);
  user-select: none;
  /* Hidden until measured, so it never flashes at the fallback before moving into the sidebar. */
  &[data-pending],
  &[data-folded] {
    visibility: hidden;
    pointer-events: none;
  }
  &[data-on] {
    border-color: var(--color-warning);
    background: var(--color-warning-subtle);
  }
  &[data-dragging] {
    box-shadow: var(--shadow-md);
    cursor: grabbing;
  }
`;

const Grip = styled(Button)`
  flex-shrink: 0;
  padding-inline: var(--space-1);
  cursor: grab;
  touch-action: none;
  color: var(--color-text-muted);
`;

function read(key: string): Point | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<Point>;
    return typeof p.left === "number" && typeof p.top === "number" ? { left: p.left, top: p.top } : null;
  } catch {
    return null;
  }
}

function save(key: string, point: Point | null) {
  try {
    if (point) window.localStorage.setItem(key, JSON.stringify(point));
    else window.localStorage.removeItem(key);
  } catch {
    /* Private window or blocked storage: the position just doesn't survive a reload. */
  }
}

function clamp(point: Point, size: { width: number; height: number; vw: number; vh: number }): Point {
  const maxLeft = Math.max(0, size.vw - size.width);
  const maxTop = Math.max(0, size.vh - size.height);
  return { left: Math.min(Math.max(0, point.left), maxLeft), top: Math.min(Math.max(0, point.top), maxTop) };
}

/** The default spot: in the docked sidebar's empty band when there's room, else the bottom-left stack. */
function measureOf(el: HTMLElement) {
  return { width: el.offsetWidth, height: el.offsetHeight, vw: window.innerWidth, vh: window.innerHeight };
}

function layoutOf(el: HTMLElement, slot: PillSlot): Layout {
  const placed = defaultPlacement(el, slot);
  return { ...placed, ...measureOf(el), docked: placed.docked, corner: placed.corner };
}

function defaultPlacement(el: HTMLElement, slot: PillSlot): Placement & { docked: boolean; corner: number } {
  const height = el.offsetHeight;
  const offset = (slot + 1) * height + slot * GAP;
  const aside = document.querySelector<HTMLElement>("[data-sidebar-panel]");
  const footer = aside?.lastElementChild as HTMLElement | null | undefined;
  const above = footer?.previousElementSibling as HTMLElement | null | undefined;
  // The corner button clears a collapsed sidebar rail instead of sitting on its footer icons.
  const rail = aside && window.innerWidth > MOBILE_MAX && getComputedStyle(aside).position === "sticky" ? aside.getBoundingClientRect().right : 0;
  const corner = rail > 0 ? rail + EDGE : EDGE;
  if (aside && footer && above && window.innerWidth > MOBILE_MAX && getComputedStyle(aside).position === "sticky") {
    const box = aside.getBoundingClientRect();
    const bandTop = above.getBoundingClientRect().bottom + GAP;
    const top = footer.getBoundingClientRect().top - GAP - offset;
    // Room for this pill and the ones below it, without touching the nav.
    if (top >= bandTop && box.width > 0) {
      return { point: { left: box.left + SIDEBAR_INSET, top }, maxWidth: box.width - SIDEBAR_INSET * 2, docked: true, corner };
    }
  }
  return {
    point: { left: EDGE, top: window.innerHeight - EDGE - offset },
    maxWidth: Math.min(FALLBACK_MAX, window.innerWidth - EDGE * 2),
    docked: false,
    corner,
  };
}

/* The pills that are folded into the corner button, shared between every MovablePill on the page. */
type Entry = { label: string; slot: PillSlot; on: boolean; open: () => void };
let entries: Entry[] = [];
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const snapshot = () => entries;
/* One stable empty list: useSyncExternalStore needs the same server snapshot every time, or it loops. */
const NO_ENTRIES: Entry[] = [];
const serverSnapshot = (): Entry[] => NO_ENTRIES;
function publish(next: Entry[]) {
  entries = [...next].sort((a, b) => a.slot - b.slot);
  listeners.forEach((fn) => fn());
}

const Corner = styled(Button)`
  position: fixed;
  bottom: var(--space-4);
  z-index: var(--z-nav);
  width: var(--space-6);
  height: var(--space-6);
  padding: 0;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-full);
  background: var(--color-surface-raised);
  box-shadow: var(--shadow-sm);
  &[data-on] {
    border-color: var(--color-warning);
    background: var(--color-warning-subtle);
  }
`;

/**
 * A lab's floating pill: `children` is its trigger (and any extra button). `storageKey` names where its
 * moved position is kept; `slot` is its place in the default stack.
 */
export function MovablePill({
  label,
  slot,
  storageKey,
  on,
  children,
}: {
  label: string;
  slot: PillSlot;
  storageKey: string;
  on: boolean;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [layout, setLayout] = React.useState<Layout | null>(null);
  // Read once on the client; it only shows after the first measure, so the server render still matches.
  const [custom, setCustom] = React.useState<Point | null>(() => (typeof window === "undefined" ? null : read(storageKey)));
  const [dragging, setDragging] = React.useState(false);
  const drag = React.useRef<{ x: number; y: number; from: Point; moved: boolean } | null>(null);
  const swallowClick = React.useRef(false);

  // Re-measure whenever the sidebar or window changes: resize, collapse, the drawer, the nav's own size.
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setLayout(layoutOf(el, slot)));
    };
    setLayout(layoutOf(el, slot));
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    const aside = document.querySelector("[data-sidebar-panel]");
    if (aside) {
      resize.observe(aside);
      Array.from(aside.children).forEach((child) => resize.observe(child));
    }
    const attrs = new MutationObserver(measure);
    attrs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sidebar"] });
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      attrs.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [slot]);

  // A moved pill stays put on wider screens; on a phone it goes back to the corner so it can't land on the page.
  const moved = custom && layout && layout.vw > MOBILE_MAX ? custom : null;
  const point = layout ? (moved ? clamp(moved, layout) : layout.point) : null;
  const maxWidth = layout ? (moved ? Math.min(FALLBACK_MAX, layout.vw - EDGE * 2) : layout.maxWidth) : undefined;

  // Folded into the corner button when it would float over the page; a hand-placed pill stays where it is.
  const folded = !!layout && !layout.docked && !moved;
  const foldedEntries = React.useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  React.useEffect(() => {
    if (!folded) return;
    const open = () => ref.current?.querySelector<HTMLElement>('[aria-haspopup="dialog"]')?.click();
    const entry: Entry = { label, slot, on, open };
    publish([...entries.filter((e) => e.slot !== slot), entry]);
    return () => publish(entries.filter((e) => e.slot !== slot));
  }, [folded, label, slot, on]);
  const leader = folded && foldedEntries[0]?.slot === slot;
  React.useEffect(() => {
    if (!leader) return;
    document.documentElement.setAttribute("data-review-tools", "");
    return () => document.documentElement.removeAttribute("data-review-tools");
  }, [leader]);

  const moveTo = (next: Point | null) => {
    const target = next && ref.current ? clamp(next, measureOf(ref.current)) : null;
    setCustom(target);
    save(storageKey, target);
  };

  const current = (): Point => {
    const box = ref.current!.getBoundingClientRect();
    return { left: box.left, top: box.top };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, from: current(), moved: false };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      d.moved = true;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setCustom(clamp({ left: d.from.left + dx, top: d.from.top + dy }, measureOf(e.currentTarget)));
  };

  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    // The release after a drag isn't a click on the trigger underneath.
    swallowClick.current = true;
    window.setTimeout(() => (swallowClick.current = false), 0);
    moveTo({ left: d.from.left + e.clientX - d.x, top: d.from.top + e.clientY - d.y });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Home") {
      e.preventDefault();
      moveTo(null);
      return;
    }
    const step = e.shiftKey ? BIG_STEP : STEP;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const d = delta[e.key];
    if (!d) return;
    e.preventDefault();
    const from = current();
    moveTo({ left: from.left + d[0], top: from.top + d[1] });
  };

  return (
    <>
    {leader && layout && (
      <>
        {/* Room at the end of the page, so the corner button never sits on content. */}
        <style>{`html[data-review-tools] main { padding-bottom: var(--space-8); }`}</style>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Corner
              type="button"
              $variant="ghost"
              aria-label="Review tools"
              data-on={foldedEntries.some((e) => e.on) ? "" : undefined}
              style={{ left: layout.corner }}
            >
              <Icon icon={FlaskConical} size={16} />
            </Corner>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start">
            {foldedEntries.map((e) => (
              <DropdownMenuItem key={e.slot} onSelect={() => e.open()}>
                {e.on ? `${e.label} (on)` : e.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </>
    )}
    <Floating
      ref={ref}
      data-folded={folded ? "" : undefined}
      data-on={on ? "" : undefined}
      data-pending={point ? undefined : ""}
      data-dragging={dragging ? "" : undefined}
      style={point ? { left: point.left, top: point.top, bottom: "auto", maxWidth } : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClickCapture={(e) => {
        if (!swallowClick.current) return;
        swallowClick.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <Grip
        type="button"
        $variant="ghost"
        $size="sm"
        aria-label={`Move ${label}`}
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Shift+ArrowUp Home"
        title="Drag or use the arrow keys to move. Double-click or press Home to put it back."
        onKeyDown={onKeyDown}
        onDoubleClick={() => moveTo(null)}
      >
        <Icon icon={GripVertical} size={14} />
      </Grip>
      {children}
    </Floating>
    </>
  );
}
