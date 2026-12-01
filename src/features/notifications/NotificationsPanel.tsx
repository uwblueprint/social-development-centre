"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { keyframes, styled } from "next-yak";
import { Bell, Check, CheckCircle2, CircleAlert, CreditCard, ListFilter, RotateCw, Send, Settings, UsersRound, X } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { Button, CancelButton } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Tooltip } from "@/components/ui/Tooltip";
import { EmptyState } from "@/components/ui/EmptyState";
import { List, ListRow } from "@/components/ui/ListRow";
import { Popover, PopoverActions, PopoverAnchor, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import { useCloseSidebar, useHoldSidebarOpen } from "@/components/patterns/Sidebar";
import { useToast } from "@/components/ui/Toast";
import { NOTIFICATION_TYPES, type AdminNotification, type NotificationType, type NotificationsPage, type NotificationsSource } from "./types";
import { describe, FILTER_GROUPS, fullTime, personHref, relativeTime, titleParts, type NotificationCopy } from "./copy";

/**
 * The bell in the sidebar header and the panel it opens: full height, against the sidebar's right edge, over
 * the page. One flat list, newest first, loaded a page at a time as you scroll.
 *
 * Seen and done are separate (docs/backend/notifications.md):
 * - Seen is per admin. Opening the panel marks everything seen, which clears the red count. The ones that were
 *   new keep their dot until the panel closes, so you can tell which they were.
 * - Done is shared. The check takes a notification off the list for every admin; Undo puts it back.
 *
 * Data comes from `source`: server actions in the admin portal (source.ts), an in-memory demo on the design
 * screens. Any call can fail: the list says it couldn't load and offers Try again; a check or Undo that
 * doesn't save is put back with a toast.
 *
 * Grid (owner: everything on one grid). One inset, `--inset`, for the header and every row, as in the kit's
 * Sheet. Rows are three columns: the 28px icon, the text, the time. Everything centres on the row's middle:
 * the icon, the text block (title and description together), the time and the check that replaces it. The
 * close icon and the times share the right inset.
 */
/**
 * No Suspense boundary or search-params read here: either can make React hide the bell while a page changes.
 * The demo reads `?notifications=empty` itself when the page loads.
 */
const OPEN_EVENT = "potluck:open-notifications";

/** Opens the bell's panel from elsewhere, e.g. the search palette's Notifications action. */
export function openNotifications() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function NotificationsButton(props: { source: NotificationsSource; settingsHref: string }) {
  return <Notifications {...props} />;
}

/** The bell's count is refetched on a page change or focus at most this often. */
const COUNT_REFRESH_MS = 60_000;
/** A load still going after this long says so (docs/design/state-lab.md, rule 4a). */
const SLOW_AFTER_MS = 4000;
/** The check is self-explanatory after one use; its label only shows if you linger on it (owner). */
const DONE_TOOLTIP_DELAY_MS = 1000;
/** The beat, the fade, then the gap closing. Only for the reduced-motion fallback. */
const LEAVE_MS = 100 + 100 + 240;

/** The same icons as the sidebar sections, so a row says which page it's about at a glance. */
const AREA_ICON: Record<NotificationCopy["area"], typeof Send> = {
  Outbox: Send,
  Payments: CreditCard,
  People: UsersRound,
};

type ListState =
  | { status: "loading" }
  | { status: "error" }
  | {
      status: "ready";
      items: AdminNotification[];
      /** This admin's seenAt from before this open: newer ones get the dot. */
      shownSince: string | null;
      nextCursor: string | null;
      loadingMore: boolean;
      /** The last "load more" failed; the end of the list offers Try again. */
      moreFailed: boolean;
      /** Older pages loaded in a row with nothing the filter shows. At MAX_EMPTY_PAGES the list stops loading by itself. */
      emptyPages: number;
    };

/**
 * When the filter hides page after page, the list stops loading older ones by itself after this many and offers
 * "Load older" instead, so a filter that matches nothing doesn't page through the whole history.
 */
const MAX_EMPTY_PAGES = 5;

/** Space between the floating sidebar card and the panel (--space-2). */
const FLOAT_GAP = 8;

/** The sidebar is a floating card when it doesn't run the full height of the window. */
function floatingSize(sidebar: HTMLElement | null) {
  const rect = sidebar?.getBoundingClientRect();
  if (!rect || (rect.top <= 0 && rect.bottom >= window.innerHeight - 1)) return null;
  return { height: rect.height };
}

const isNew = (n: AdminNotification, since: string | null) => !since || n.occurredAt > since;

/** A toast names the notification, but a long title (long names, a long tier) would fill a phone screen: cut it at a word. */
const TOAST_NAME_MAX = 60;
function toastName(n: AdminNotification) {
  const title = describe(n).title;
  if (title.length <= TOAST_NAME_MAX) return title;
  const cut = title.slice(0, TOAST_NAME_MAX);
  const space = cut.lastIndexOf(" ");
  return `${(space > TOAST_NAME_MAX / 2 ? cut.slice(0, space) : cut).replace(/[\s,.'’-]+$/, "")}…`;
}

/**
 * The kinds the filter shows, kept in this browser. The panel has no URL state (see above), so the filter
 * lives in localStorage; a blocked or cleared store just means no filter.
 */
const FILTER_KEY = "potluck:notifications-filter";

function readFilter(): Set<NotificationType> {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(FILTER_KEY) ?? "[]");
    if (!Array.isArray(saved)) return new Set();
    return new Set(NOTIFICATION_TYPES.filter((t) => saved.includes(t)));
  } catch {
    return new Set();
  }
}

function saveFilter(kinds: Set<NotificationType>) {
  try {
    if (kinds.size) window.localStorage.setItem(FILTER_KEY, JSON.stringify([...kinds]));
    else window.localStorage.removeItem(FILTER_KEY);
  } catch {
    // Not saved: the filter still applies until the page reloads.
  }
}

function Notifications({ source, settingsHref }: { source: NotificationsSource; settingsHref: string }) {
  const router = useRouter();
  const [newCount, setNewCount] = React.useState(0);
  const [open, setOpen] = React.useState(false);
  // The panel sits beside the sidebar, so the sidebar stays put until the panel closes.
  useHoldSidebarOpen(open);
  const closeSidebar = useCloseSidebar();
  const [list, setList] = React.useState<ListState>({ status: "loading" });
  // Mark as done: the row plays its exit, then leaves the list and the Undo bar offers it back.
  const [leaving, setLeaving] = React.useState<Set<string>>(new Set());
  const { toast } = useToast();
  // Rows whose exit has finished, so a second end signal (transition end and the fallback timer) is ignored.
  const finished = React.useRef<Set<string>>(new Set());
  /* Each "mark as done" save: true once it saved, false if it failed. The "marked as done" toast waits for it, so a save
     that fails only ever says it failed. */
  const saves = React.useRef<Map<string, Promise<boolean>>>(new Map());
  // A row put back by Undo grows back in; every other row just appears.
  const [restoredId, setRestoredId] = React.useState<string | null>(null);
  const [phone, setPhone] = React.useState(false);
  // Between 768px and 1199px the collapsed sidebar floats as a card; the panel matches its height beside it.
  const [floating, setFloating] = React.useState<{ height: number } | null>(null);
  // Where the sidebar ends: the blurred backdrop covers the page from here, so the sidebar stays sharp.
  const [sidebarRight, setSidebarRight] = React.useState(0);
  // The backdrop stays mounted once the panel has opened, so closing can fade it out with the panel instead of
  // snapping it away mid-slide (PM, 24 Nov). Never mounted before the first open, so nothing flashes on load.
  const [backdropMounted, setBackdropMounted] = React.useState(false);
  const [width, setWidth] = React.useState(0);
  const anchorRef = React.useRef<HTMLElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  // openNotifications(): the same path as a click on the bell, so the panel places and loads itself as usual.
  React.useEffect(() => {
    const onOpen = () => triggerRef.current?.click();
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const endRef = React.useRef<HTMLDivElement>(null);

  // Empty = every kind. Read straight away: it only shows inside the panel, which never renders on the server, so
  // the server's HTML can't disagree with it.
  const [filter, setFilter] = React.useState<Set<NotificationType>>(() =>
    typeof window === "undefined" ? new Set() : readFilter(),
  );
  // The latest filter, for loadMore (which counts pages it hides entirely).
  const filterRef = React.useRef(filter);
  React.useEffect(() => {
    filterRef.current = filter;
  }, [filter]);
  const applyFilter = (kinds: Set<NotificationType>) => {
    setFilter(kinds);
    saveFilter(kinds);
    // A new filter gets its own run of empty pages before the list stops loading by itself.
    setList((l) => (l.status === "ready" ? { ...l, emptyPages: 0 } : l));
  };

  // The bell only needs a count, so the list itself isn't loaded until the panel opens. The count loads
  // once, then again on a page change or when the window regains focus, at most once a minute: a join
  // mid-session shows without a reload, and moving between pages doesn't call the server each time.
  // A count that can't load just shows no badge; opening the panel says what's wrong.
  const pathname = usePathname();
  const countLoadedAt = React.useRef(0);
  // Only the latest request may set the count; opening the panel also moves this on, so a count fetched
  // before it opened can't bring the badge back.
  const countRequest = React.useRef(0);
  // A different source (only the design screens' lab swaps it) is a different inbox: load its count now.
  const countSource = React.useRef(source);
  React.useEffect(() => {
    if (countSource.current !== source) {
      countSource.current = source;
      countLoadedAt.current = 0;
      countRequest.current++;
      setNewCount(0);
    }
    const refresh = () => {
      if (Date.now() - countLoadedAt.current < COUNT_REFRESH_MS) return;
      countLoadedAt.current = Date.now();
      const request = ++countRequest.current;
      source
        .loadNewCount()
        .then((count) => request === countRequest.current && setNewCount(count))
        .catch(() => {
          // Leave the throttle as it is: a failing count is tried again after COUNT_REFRESH_MS, not on every navigation.
        });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [source, pathname]);

  // Still loading after SLOW_AFTER_MS: the skeleton adds the kit's "Still loading" line (state-lab rule 4a).
  const [takingLonger, setTakingLonger] = React.useState(false);
  const loading = list.status === "loading";
  React.useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setTakingLonger(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setTakingLonger(false);
    };
  }, [loading]);

  async function openPanel() {
    setList({ status: "loading" });
    let page: NotificationsPage;
    try {
      // One call: the first page, and it's now seen (up to the newest shown) for this admin.
      page = await source.openPanel();
    } catch {
      setList({ status: "error" });
      return;
    }
    setList({
      status: "ready",
      items: page.notifications,
      shownSince: page.seenAt,
      nextCursor: page.nextCursor,
      loadingMore: false,
      moreFailed: false,
      emptyPages: 0,
    });
    countRequest.current++;
    setNewCount(0);
  }

  // The latest list, for the scroll handler (state updaters run later, so they can't hand back the cursor).
  const listRef = React.useRef(list);
  React.useEffect(() => {
    listRef.current = list;
  }, [list]);

  const loadMore = React.useCallback(async () => {
    const l = listRef.current;
    if (l.status !== "ready" || !l.nextCursor || l.loadingMore) return;
    const cursor = l.nextCursor;
    listRef.current = { ...l, loadingMore: true, moreFailed: false };
    setList(listRef.current);
    try {
      const page = await source.loadPage(cursor);
      const kinds = filterRef.current;
      const matched = !kinds.size || page.notifications.some((n) => kinds.has(n.type));
      setList((l) =>
        l.status === "ready"
          ? {
              ...l,
              // A row checked off on another admin's screen can shift a page; never show one twice.
              items: [...l.items, ...page.notifications.filter((n) => !l.items.some((m) => m.id === n.id))],
              nextCursor: page.nextCursor,
              loadingMore: false,
              emptyPages: matched ? 0 : l.emptyPages + 1,
            }
          : l,
      );
    } catch {
      setList((l) => (l.status === "ready" ? { ...l, loadingMore: false, moreFailed: true } : l));
    }
  }, [source]);

  // Load the next page when the end of the list scrolls into view.
  const hasMore = list.status === "ready" && !!list.nextCursor && !list.moreFailed;
  // The filter hid MAX_EMPTY_PAGES pages in a row: wait for "Load older" instead of loading on.
  const stalled = list.status === "ready" && list.emptyPages >= MAX_EMPTY_PAGES;
  const loadOlder = () => {
    // Through the ref: loadMore starts from listRef, so the fresh run of empty pages goes in with its own update.
    const l = listRef.current;
    if (l.status === "ready") listRef.current = { ...l, emptyPages: 0 };
    void loadMore();
  };
  // Watched again after every page and every filter change: when the filter hides a whole page the end never
  // leaves view, so only a fresh observer (which reports at once) notices it's still there and loads the next one.
  const cursor = list.status === "ready" ? list.nextCursor : null;
  React.useEffect(() => {
    if (!open || !hasMore || stalled || !cursor || !filter || !endRef.current) return;
    const observer = new IntersectionObserver((entries) => entries[0]?.isIntersecting && void loadMore(), {
      root: scrollRef.current,
      rootMargin: "200px",
    });
    observer.observe(endRef.current);
    return () => observer.disconnect();
  }, [open, hasMore, stalled, cursor, filter, loadMore]);

  // Follow the sidebar while the window resizes; close if the sidebar goes away (e.g. it collapses).
  React.useEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.right <= 0) return setOpen(false);
      setPhone(window.matchMedia("(max-width: 767px)").matches);
      setWidth(rect.width);
      setFloating(floatingSize(anchorRef.current));
      setSidebarRight(rect.right);
    };
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  function markDone(id: string, row: HTMLElement | null) {
    const l = listRef.current;
    const index = l.status === "ready" ? l.items.findIndex((n) => n.id === id) : -1;
    const item = l.status === "ready" ? l.items[index] : undefined;
    const save = source.setDone(id, true).then(
      () => true,
      () => {
        // Didn't save: put it back where it was, and say so (and only that: no "marked as done" first).
        finished.current.delete(id);
        setLeaving((s) => {
          const next = new Set(s);
          next.delete(id);
          return next;
        });
        if (item) putBack(item, index);
        toast({
          title: item ? `Couldn’t mark “${toastName(item)}” as done` : "Couldn’t mark it as done",
          tone: "danger",
          // Nothing was typed, so a toast is enough; Try again checks it off again from where it was put back.
          ...(item ? { actionLabel: "Try again", onAction: () => markDone(id, null) } : {}),
        });
        return false;
      },
    );
    saves.current.set(id, save);
    // Keep keyboard focus in the list: move it to the next row (or the previous one) before this one goes.
    const next = row?.nextElementSibling ?? row?.previousElementSibling;
    next?.querySelector<HTMLElement>("button")?.focus();
    setLeaving((s) => new Set(s).add(id));
  }

  /** The row's exit has finished: take it out of the list and offer Undo in a toast. */
  function finishLeave(id: string) {
    if (finished.current.has(id)) return;
    finished.current.add(id);
    const l = listRef.current;
    if (l.status !== "ready") return;
    const index = l.items.findIndex((n) => n.id === id);
    if (index < 0) return;
    const item = l.items[index];
    const save = saves.current.get(id) ?? Promise.resolve(true);
    void save.then((saved) => {
      saves.current.delete(id);
      // A failed save already put the row back and said so.
      if (!saved) return;
      // The row stays faded out until its save lands, then leaves the list.
      setLeaving((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
      setList((now) => (now.status === "ready" ? { ...now, items: now.items.filter((n) => n.id !== id) } : now));
      toast({
        title: `“${toastName(item)}” marked as done`,
        actionLabel: "Undo",
        onAction: () => undoDone(item, index),
      });
    });
  }

  function undoDone(item: AdminNotification, index: number) {
    source.setDone(item.id, false).catch(() => {
      // Still done on the server: take it back out, say what's true now, and offer the Undo again.
      setList((l) => (l.status === "ready" ? { ...l, items: l.items.filter((n) => n.id !== item.id) } : l));
      toast({
        title: `Couldn’t undo. “${toastName(item)}” is still marked as done`,
        tone: "danger",
        actionLabel: "Try again",
        onAction: () => undoDone(item, index),
      });
    });
    putBack(item, index);
  }

  /** Puts a notification back in the list at its old place (Undo, or a check that didn't save). */
  function putBack(item: AdminNotification, index: number) {
    finished.current.delete(item.id);
    setList((l) => {
      if (l.status !== "ready" || l.items.some((n) => n.id === item.id)) return l;
      const items = [...l.items];
      items.splice(Math.min(index, items.length), 0, item);
      return { ...l, items };
    });
    setRestoredId(item.id);
  }

  /**
   * Keyboard: ↓ and ↑ move between notifications (from the panel itself, ↓ goes to the first), Home and End to
   * the first and last. Tab still reaches each row's names and check in order; Enter opens; Escape closes.
   */
  function moveBetweenRows(e: React.KeyboardEvent<HTMLElement>) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    // Keys from the filter's popover reach here through React's tree; they belong to it, not the list.
    if (!e.currentTarget.contains(e.target as Node)) return;
    const rows = Array.from(scrollRef.current?.querySelectorAll<HTMLElement>("[data-row]:not([inert] *)") ?? []);
    if (rows.length === 0) return;
    const active = document.activeElement;
    const current = rows.findIndex((row) => row.parentElement?.contains(active));
    let next: number;
    if (e.key === "Home") next = 0;
    else if (e.key === "End") next = rows.length - 1;
    else if (current < 0) next = e.key === "ArrowDown" ? 0 : rows.length - 1;
    else next = Math.min(rows.length - 1, Math.max(0, current + (e.key === "ArrowDown" ? 1 : -1)));
    e.preventDefault();
    rows[next].focus();
    rows[next].scrollIntoView({ block: "nearest" });
  }

  /** Leaves for another page: the panel and a sidebar opened over the page both close first. */
  function go(href: string) {
    setOpen(false);
    closeSidebar();
    router.push(href);
    const hash = href.split("#")[1];
    if (hash) revealSection(hash);
  }

  const items = list.status === "ready" ? list.items : [];
  const shown = filter.size ? items.filter((n) => filter.has(n.type)) : items;
  const searching =
    list.status === "ready" && shown.length === 0 && !!list.nextCursor && !stalled && !list.moreFailed;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          // Sit against the sidebar's right edge; on phones the sidebar is a full-width drawer, so cover it.
          const sidebar = triggerRef.current?.closest<HTMLElement>("[data-sidebar-panel]") ?? null;
          anchorRef.current = sidebar;
          setPhone(window.matchMedia("(max-width: 767px)").matches);
          setWidth(sidebar?.getBoundingClientRect().width ?? 0);
          setFloating(floatingSize(sidebar));
          setSidebarRight(sidebar?.getBoundingClientRect().right ?? 0);
          // Close any tooltip left open behind the panel (a sidebar description, a Settings hint): every
          // Radix tooltip closes itself on this event, the same one it sends when another tooltip opens.
          document.dispatchEvent(new CustomEvent("tooltip.open"));
          setBackdropMounted(true);
          void openPanel();
        } else {
          setLeaving(new Set());
          setRestoredId(null);
        }
        setOpen(next);
      }}
    >
      <PopoverAnchor virtualRef={anchorRef as React.RefObject<HTMLElement>} />
      {backdropMounted &&
        createPortal(
          // Pointer only: the close button and Escape are the keyboard ways out.
          <Backdrop
            aria-hidden="true"
            data-state={open ? "open" : "closed"}
            style={{ left: phone ? 0 : sidebarRight }}
            data-floating={!phone && floating ? "" : undefined}
            onClick={() => setOpen(false)}
          />,
          document.body,
        )}
      <PopoverTrigger asChild>
        <BellButton
          ref={triggerRef}
          type="button"
          $variant="ghost"
          aria-label={newCount ? `Notifications, ${newCount} new` : "Notifications"}
        >
          <Icon icon={Bell} size={16} strokeWidth={1.75} />
          {newCount > 0 && <Count aria-hidden="true">{newCount > 99 ? "99+" : newCount}</Count>}
        </BellButton>
      </PopoverTrigger>

      <Panel
        side="right"
        align="start"
        sideOffset={phone ? -width : floating ? FLOAT_GAP : 0}
        avoidCollisions={false}
        showClose={false}
        data-phone={phone || undefined}
        data-floating={!phone && floating ? "" : undefined}
        style={!phone && floating ? ({ "--panel-height": `${floating.height}px` } as React.CSSProperties) : undefined}
        aria-labelledby="notifications-title"
        onKeyDown={moveBetweenRows}
        onInteractOutside={(e) => {
          // The Undo toast floats above the page: using it keeps the panel open.
          if ((e.target as Element | null)?.closest?.("[data-swipe-direction]")) e.preventDefault();
        }}
        onOpenAutoFocus={(e) => {
          // Open focused on the panel itself, never on a button (owner).
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        <Head ref={clipAtSidebarEdge}>
          <Title id="notifications-title">Notifications</Title>
          <KindFilter kinds={filter} onApply={applyFilter} />
          <Tooltip content="Email alerts" side="bottom">
            <HeadButton type="button" $variant="ghost" $size="sm" aria-label="Email alerts" onClick={() => go(settingsHref)}>
              <Icon icon={Settings} size={16} />
            </HeadButton>
          </Tooltip>
          <HeadButton type="button" $variant="ghost" $size="sm" aria-label="Close" onClick={() => setOpen(false)}>
            <Icon icon={X} size={16} />
          </HeadButton>
        </Head>

        <Scroll ref={scrollRef} aria-busy={list.status === "loading" || (list.status === "ready" && list.loadingMore) || searching}>
          {list.status === "loading" ? (
            <LoadingRows label="Loading notifications" rows={6} takingLonger={takingLonger} />
          ) : list.status === "error" ? (
            // The header (filter, Email alerts, Close) keeps working; only the list says it failed.
            <div role="alert">
              <EmptyState
                icon={CircleAlert}
                title="Couldn’t load notifications"
                description="Check your connection and try again."
                action={
                  <Button type="button" $variant="outline" $size="sm" onClick={() => void openPanel()}>
                    <Icon icon={RotateCw} size={16} />
                    Try again
                  </Button>
                }
              />
            </div>
          ) : list.items.length === 0 && !list.nextCursor ? (
            <EmptyState
              icon={CheckCircle2}
              title="You’re all caught up"
              description="We’ll let you know here when an email needs review, a payment needs a look, or someone joins or leaves."
            />
          ) : (
            <>
              {/* The filter hides everything loaded and there's nothing older, or it has hidden MAX_EMPTY_PAGES
                  pages in a row. While older pages remain, the end of the list stays in view, so they keep loading
                  until one matches or the run of empty pages stops them. */}
              {shown.length === 0 && (!list.nextCursor || stalled) && !list.moreFailed && (
                <EmptyState
                  icon={ListFilter}
                  title="No notifications match your filter"
                  action={
                    <>
                      <Button type="button" $variant="outline" $size="sm" onClick={() => applyFilter(new Set())}>
                        Clear filters
                      </Button>
                      {/* Older ones haven't been searched yet: the way on sits with the message, not apart from it. */}
                      {stalled && hasMore && (
                        <Button type="button" $variant="outline" $size="sm" onClick={loadOlder}>
                          Load older
                        </Button>
                      )}
                    </>
                  }
                />
              )}
              <List>
                {shown.map((n) => (
                  <Row
                    key={n.id}
                    n={n}
                    isNew={isNew(n, list.shownSince)}
                    leaving={leaving.has(n.id)}
                    restored={restoredId === n.id}
                    onGo={go}
                    onDone={(row) => markDone(n.id, row)}
                    onLeft={() => finishLeave(n.id)}
                  />
                ))}
              </List>
              <div ref={endRef} />
              {/* While the filter has hidden everything so far and older pages are still being searched, the loading
                  rows stay up between pages, so the panel never sits blank or flickers. */}
              {(list.loadingMore || searching) && (
                <LoadingRows label={searching ? "Loading notifications" : "Loading more notifications"} rows={searching ? 6 : 2} />
              )}
              {stalled && hasMore && !list.loadingMore && shown.length > 0 && (
                <Status>
                  <Button type="button" $variant="outline" $size="sm" onClick={loadOlder}>
                    Load older
                  </Button>
                </Status>
              )}
              {list.moreFailed && (
                <Status role="alert">
                  <FailedLine>
                    <Icon icon={CircleAlert} size={16} />
                    Couldn’t load older notifications
                  </FailedLine>
                  <Button type="button" $variant="outline" $size="sm" onClick={() => void loadMore()}>
                    <Icon icon={RotateCw} size={16} />
                    Try again
                  </Button>
                </Status>
              )}
            </>
          )}
        </Scroll>

      </Panel>
    </Popover>
  );
}

/**
 * The filter in the panel's header: which kinds of notification to show, grouped by page. The same staged
 * checklist as the Outbox's template filter: ticking only stages; Apply applies, Cancel and Escape drop it.
 */
function KindFilter({ kinds, onApply }: { kinds: Set<NotificationType>; onApply: (kinds: Set<NotificationType>) => void }) {
  const [open, setOpen] = React.useState(false);
  const [staged, setStaged] = React.useState<Set<NotificationType>>(kinds);
  const apply = (next: Set<NotificationType>) => {
    onApply(next);
    setOpen(false);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        // Every open starts from what is applied, so a cancelled change never lingers.
        if (o) setStaged(new Set(kinds));
        setOpen(o);
      }}
    >
      <Tooltip content="Filter" side="bottom" pinOnClick={false}>
        <PopoverTrigger asChild>
          <HeadButton
            type="button"
            $variant={kinds.size ? "secondary" : "ghost"}
            $size="sm"
            data-active={kinds.size ? "" : undefined}
            aria-label={kinds.size ? `Filter notifications, ${kinds.size} on` : "Filter notifications"}
          >
            <Icon icon={ListFilter} size={16} />
          </HeadButton>
        </PopoverTrigger>
      </Tooltip>
      {/* Wider than the kit's 280px so Cancel, Clear filters and Apply fit on one row. */}
      <PopoverContent align="end" showClose={false} style={{ width: 320 }} aria-label="Filter notifications">
        <FilterGroups>
          {FILTER_GROUPS.map((g) => (
            <FilterList key={g.area}>
              <FilterLegend>
                <Icon icon={AREA_ICON[g.area]} size={14} />
                {g.area}
              </FilterLegend>
              {g.kinds.map((k) => (
                <Checkbox
                  key={k.type}
                  label={k.label}
                  checked={staged.has(k.type)}
                  onCheckedChange={(v) => {
                    const next = new Set(staged);
                    if (v === true) next.add(k.type);
                    else next.delete(k.type);
                    setStaged(next);
                  }}
                />
              ))}
            </FilterList>
          ))}
        </FilterGroups>
        <PopoverActions>
          <PopoverClose asChild>
            <CancelButton />
          </PopoverClose>
          {(staged.size > 0 || kinds.size > 0) && (
            <Button $variant="secondary" onClick={() => apply(new Set())}>
              Clear filters
            </Button>
          )}
          <Button onClick={() => apply(staged)}>Apply</Button>
        </PopoverActions>
      </PopoverContent>
    </Popover>
  );
}

function Row({
  n,
  isNew,
  leaving,
  restored,
  onGo,
  onDone,
  onLeft,
}: {
  n: AdminNotification;
  isNew: boolean;
  leaving: boolean;
  restored: boolean;
  onGo: (href: string) => void;
  onDone: (row: HTMLElement | null) => void;
  onLeft: () => void;
}) {
  const c = describe(n);
  const ref = React.useRef<HTMLDivElement>(null);

  // Finish when the height has closed. The timer covers reduced motion, where there's no transition to end.
  React.useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(onLeft, LEAVE_MS + 100);
    return () => clearTimeout(timer);
  }, [leaving, onLeft]);

  return (
    <Collapse
      ref={ref}
      data-leaving={leaving || undefined}
      data-restored={restored || undefined}
      inert={leaving || undefined}
      onTransitionEnd={(e) => {
        if (leaving && e.target === e.currentTarget && e.propertyName === "grid-template-rows") onLeft();
      }}
    >
      <RowWrap>
        {/* The whole row: one button under everything, so a click anywhere but a name opens the notification. */}
        <RowButton
          type="button"
          data-row=""
          aria-label={`${isNew ? "New. " : ""}${c.area}: ${c.title}`}
          onClick={() => onGo(c.href)}
        />
        <RowLayout>
          {isNew && <NewDot aria-hidden="true" />}
          <Glyph aria-hidden="true" data-area={c.area}>
            <Icon icon={AREA_ICON[c.area]} size={14} />
          </Glyph>
          <Content>
            <RowTitle>
              {titleParts(c.title, c.people).map((part, i) =>
                typeof part === "string" ? (
                  <React.Fragment key={i}>{part}</React.Fragment>
                ) : (
                  <NameLink
                    key={i}
                    href={personHref(part)}
                    onClick={(e) => {
                      e.preventDefault();
                      onGo(personHref(part));
                    }}
                  >
                    {part.name}
                  </NameLink>
                ),
              )}
            </RowTitle>
            {c.body && <Body>{c.body}</Body>}
          </Content>
          <Time dateTime={n.occurredAt} title={fullTime(n.occurredAt)}>
            {relativeTime(n.occurredAt)}
          </Time>
        </RowLayout>
        <Tooltip content="Mark as done" side="left" delayDuration={DONE_TOOLTIP_DELAY_MS} pinOnClick={false}>
          <DoneButton
            type="button"
            $variant="ghost"
            $size="sm"
            aria-label={`Mark as done: ${c.title}`}
            onClick={() => onDone(ref.current)}
          >
            <Icon icon={Check} size={16} />
          </DoneButton>
        </Tooltip>
      </RowWrap>
    </Collapse>
  );
}

const BellButton = styled(Button)`
  position: relative;
  width: 32px;
  height: 32px;
  padding: 0;
  color: var(--color-text-muted);

  &:hover:not(:disabled) {
    color: var(--color-text);
  }
`;

/** Red count on the bell. Never announced alone: the button's label says what it counts. */
const Count = styled.span`
  position: absolute;
  top: -3px;
  right: -5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 var(--space-1);
  border-radius: var(--radius-full);
  background: var(--color-danger);
  color: var(--color-on-danger);
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  line-height: var(--leading-none);
  font-variant-numeric: tabular-nums;
  box-shadow: 0 0 0 2px var(--color-surface);
`;

/*
 * A short, gentle slide out from behind the sidebar (PM, 27 Nov): 16px with a fade, like the toasts' slide
 * (docs/design/motion.md), and back the same way on close. Only transform and opacity move, so the browser runs it
 * off the main thread and it stays smooth; animating a clip repainted the whole panel every frame and stuttered.
 * "Behind the sidebar" is a still clip on the panel's positioning wrapper instead (clipAtSidebarEdge).
 */
const slideFromNav = keyframes`
  from {
    opacity: 0;
    transform: translateX(calc(-1 * var(--space-4)));
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
`;

const slideBehindNav = keyframes`
  from {
    opacity: 1;
    transform: translateX(0);
  }
  to {
    opacity: 0;
    transform: translateX(calc(-1 * var(--space-4)));
  }
`;

/**
 * Clips the panel's positioning wrapper (Radix's, which sits still at the sidebar's edge while the panel slides) on
 * its left side only, so the part of the panel still behind the sidebar never shows over it. The other sides are
 * left open for the shadow. The clip doesn't move, so it costs nothing per frame.
 */
function clipAtSidebarEdge(head: HTMLElement | null) {
  // Reached from the panel's header: the kit's PopoverContent takes no ref.
  const wrapper = head?.closest<HTMLElement>("[data-radix-popper-content-wrapper]");
  if (wrapper) wrapper.style.clipPath = "inset(-100vh -100vw -100vh 0)";
}

const backdropIn = keyframes`
  from {
    opacity: 0;
  }
`;

const backdropOut = keyframes`
  from {
    opacity: 1;
  }
`;

/**
 * Dims and blurs the page beside the sidebar while the panel is open, the same scrim as the search palette
 * and dialogs (PM, 24 Nov). A click on it closes the panel and nothing underneath gets pressed. Beside the
 * floating sidebar the page is already blurred, so this only dims it and catches the click.
 */
const Backdrop = styled.div`
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: calc(var(--z-popover) - 1);
  background: var(--color-overlay);
  backdrop-filter: blur(var(--overlay-blur));
  /* In and out on the panel's own timing, so the dim and the slide move as one. */
  animation: ${backdropIn} var(--duration) var(--ease-out);

  /* Closed: fades out with the panel sliding back, then stays invisible and lets clicks through. */
  &[data-state="closed"] {
    /* Invisible by its own style, not by an animation's end state, so it can never be left showing. */
    opacity: 0;
    pointer-events: none;
    animation: ${backdropOut} var(--duration-fast) var(--ease-in);
  }

  &[data-floating] {
    backdrop-filter: none;
  }
`;

/** Full height, square, flush with the sidebar: an edge-to-edge sheet rather than a floating card. */
const Panel = styled(PopoverContent)`
  /*
   * Every rule here is doubled (&&) so it beats the kit popover's own (width 280px, padding, rounded corners, its
   * fade and nudge) whichever stylesheet loads last. At equal weight the load order decided, and when the kit's came
   * second the panel shrank to a 280px popover with padding and rounded corners (PM, 27 Nov).
   */
  && {
    /* One inset for the header and every row (the kit's Sheet does the same). */
    --inset: var(--space-5);
    /* The row's icon circle; the title's first line and the time centre on it. */
    --glyph: 28px;

    width: 400px;
    height: 100dvh;
    padding: 0;
    display: flex;
    flex-direction: column;
    border-radius: 0;
    /* No border or shadow on the left, where it meets the sidebar; a soft shadow onto the page on the right. */
    border-width: 0 1px 0 0;
    box-shadow: var(--shadow-edge);
  }

  /* Beside the floating sidebar card: the same height, outline, corners and shadow, sliding out from it. */
  &&[data-floating] {
    height: var(--panel-height);
    border-width: 1px;
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-md);
    overflow: hidden;
  }

  /* Slides in, and back out on close (leaving is quicker). */
  &&&[data-state="open"] {
    animation: ${slideFromNav} var(--duration) var(--ease-out);
  }
  &&&[data-state="closed"] {
    animation: ${slideBehindNav} var(--duration-fast) var(--ease-in) forwards;
  }

  &&[data-phone] {
    --inset: var(--space-4);
    width: 100vw;
    border-width: 0;
    box-shadow: none;
  }
  /* The kit popover's arrow points at a trigger; this panel is attached to the sidebar instead. */
  & > span:has(> svg) {
    display: none;
  }
`;

/**
 * Matches the sidebar's header: same top padding (--space-3) and a 40px row, so "Notifications" sits on the
 * same line as the product name and the bell. The close icon's right edge sits on the inset line.
 */
const Head = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-1);
  flex-shrink: 0;
  min-height: calc(40px + 2 * var(--space-3));
  padding: var(--space-3) calc(var(--inset) - var(--space-2)) var(--space-3) var(--inset);
  border-bottom: 1px solid var(--color-border);
  /* Reserve the same gutter as the list's scrollbar, so the close icon and the times share one right edge. */
  overflow: hidden;
  scrollbar-gutter: stable;
  scrollbar-width: thin;
`;

const Title = styled.h2`
  flex: 1;
  margin: 0;
  font-size: var(--text-lg);
  font-weight: var(--weight-medium);
  line-height: var(--leading-heading);
`;

const HeadButton = styled(Button)`
  width: 32px;
  padding: 0;
  color: var(--color-text-muted);

  /* Filter on: the secondary fill says so, and the icon is full strength. */
  &[data-active] {
    color: var(--color-text);
  }
`;

/* One group per page, with more space between groups than between their options. Scrolls on short screens. */
const FilterGroups = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-height: min(60dvh, 480px);
  overflow-y: auto;
`;

const FilterList = styled.fieldset`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
`;

/* The page's name with its sidebar icon, styled like the Outbox filter's legend. */
const FilterLegend = styled.legend`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
  padding: 0;
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  color: var(--color-text-muted);
`;

const Scroll = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  scrollbar-width: thin;
`;

/*
 * Loading: placeholder rows in the shape of a notification (the 28px icon circle, a title and a description
 * line, the time on the right), breathing slowly so the panel reads as busy rather than empty (PM, 24 Nov:
 * a skeleton, not "Loading…" text). The words are for screen readers only.
 */
function LoadingRows({ label, rows, takingLonger = false }: { label: string; rows: number; takingLonger?: boolean }) {
  const text = takingLonger ? "Still loading. This is taking longer than usual." : label;
  return (
    <div>
      <ScreenReaderOnly role="status">{text}</ScreenReaderOnly>
      {takingLonger && <LongerNote aria-hidden="true">{text}</LongerNote>}
      {Array.from({ length: rows }, (_, i) => (
        <SkeletonRow key={i} aria-hidden="true">
          <SkeletonCircle />
          <SkeletonLines>
            <SkeletonLine style={{ width: `${[78, 64, 86, 70, 58, 82][i % 6]}%` }} />
            <SkeletonLine data-short="" style={{ width: `${[52, 44, 60, 48, 40, 56][i % 6]}%` }} />
          </SkeletonLines>
          <SkeletonTime />
        </SkeletonRow>
      ))}
    </div>
  );
}

const breathe = keyframes`
  50% {
    opacity: 0.45;
  }
`;

const ScreenReaderOnly = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

/* Same columns and inset as a real row: icon, text, time. */
const SkeletonRow = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--inset);
  border-bottom: 1px solid var(--color-border);
  /* About 1.4s a breath. ease-in-out, not a motion token: the tokens ease one way, and a loop needs both ends soft. */
  & > * {
    animation: ${breathe} calc(var(--duration-slow) * 6) ease-in-out infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    & > * {
      animation: none;
    }
  }
`;

const SkeletonCircle = styled.span`
  flex: none;
  width: var(--glyph);
  height: var(--glyph);
  border-radius: var(--radius-full);
  background: var(--color-surface);
`;

const SkeletonLines = styled.span`
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
`;

const SkeletonLine = styled.span`
  display: block;
  height: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  &[data-short] {
    height: var(--space-2);
  }
`;

const SkeletonTime = styled.span`
  flex: none;
  width: var(--space-8);
  height: var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
`;

/** "Still loading": one muted line above the placeholder rows, on the rows' inset. */
const LongerNote = styled.p`
  margin: 0;
  padding: var(--space-3) var(--inset) 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

/** A small region's failure: danger colour paired with the icon and the words (never colour alone). */
const FailedLine = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--color-danger);
`;

const Status = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
  margin: 0;
  padding: var(--space-4) var(--inset);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

/**
 * The check takes the time's place on hover or keyboard focus. On touch screens, with no hover, it stays and
 * the row makes room for it. The hover fill is on the whole row, so it stays while the pointer is on a name.
 */
const RowWrap = styled.div`
  position: relative;

  &:hover > button:first-child {
    background: var(--color-bg-hover);
  }

  @media (hover: hover) {
    & > :last-child {
      opacity: 0;
    }
    &:hover > :last-child,
    &:focus-within > :last-child {
      opacity: 1;
    }
    &:hover time,
    &:focus-within time {
      opacity: 0;
    }
  }
  @media (hover: none) {
    & > div:nth-child(2) {
      padding-right: calc(var(--inset) + 32px);
    }
  }
`;

/** The kit's row, stretched under the content: it takes every click except the ones on a name. */
const RowButton = styled(ListRow)`
  position: absolute;
  inset: 0;
  padding: 0;

  /* Drawn inside the row: an outside ring is cut off by the list's edges and the rows around it. */
  &:focus-visible {
    box-shadow: inset 0 0 0 2px var(--color-focus);
  }
`;

/** The row's content, laid over the button. Clicks pass through to it, except on the name links. */
const RowLayout = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--inset);
  pointer-events: none;
`;

/** A name: plain until hovered or focused (owner), then underlined and darker. */
const NameLink = styled(Link)`
  pointer-events: auto;
  color: inherit;
  text-decoration: none;
  text-decoration-thickness: 1px;
  text-underline-offset: 2px;
  border-radius: var(--radius-sm);
  transition:
    color var(--duration-fast) var(--ease-out),
    text-decoration-color var(--duration-fast) var(--ease-out);

  &:hover,
  &:focus-visible {
    color: var(--color-text);
    text-decoration: underline;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
`;

/** On the row's middle, its icon's right edge on the inset line like the close button above it. */
const DoneButton = styled(Button)`
  position: absolute;
  top: 50%;
  right: calc(var(--inset) - var(--space-2));
  width: 32px;
  padding: 0;
  color: var(--color-text-muted);
  transform: translateY(-50%);
`;

/** Not seen yet: a dot half cut off by the panel's left edge, on the row's middle. Screen readers hear "New.". */
const NewDot = styled.span`
  position: absolute;
  top: calc(50% - 4px);
  left: -4px;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  background: var(--color-primary);
`;

/** Which page it's about: a plain outlined circle, the icon and border the same grey, no fill (owner). */
const Glyph = styled.span`
  box-sizing: border-box;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: var(--glyph);
  height: var(--glyph);
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border-strong);
  background: transparent;
  color: var(--color-border-strong);

  /* The paper plane's weight sits low and left of its box; nudge it so it looks centred. */
  &[data-area="Outbox"] svg {
    transform: translate(0.5px, -0.5px);
  }
`;


/** Title and description as one block, so the block (not just its first line) centres on the icon. */
const Content = styled.span`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

/** The same type as the sidebar's items (size, weight and colour), so the two surfaces read as one. */
const RowTitle = styled.span`
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
`;

const Body = styled.span`
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-subtle);
  overflow-wrap: anywhere;
`;

const Time = styled.time`
  flex-shrink: 0;
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-subtle);
  white-space: nowrap;
`;

/**
 * Mark as done (docs/design/motion.md: opacity first, a 4px nudge, leaving is quick):
 * 1. the check turns green for a beat, so the click lands;
 * 2. the row fades and nudges 4px left (--duration-fast, --ease-in);
 * 3. then the gap closes (--duration-slow), so the rows below slide up instead of jumping.
 * A row put back by Undo grows and fades back in. Reduced motion is handled globally.
 */
const Collapse = styled.div`
  display: grid;
  grid-template-rows: 1fr;
  transition:
    grid-template-rows var(--duration-slow) var(--ease-out),
    border-color var(--duration-fast) var(--ease-in);

  & > * {
    min-height: 0;
    overflow: hidden;
    transition:
      opacity var(--duration-fast) var(--ease-in),
      transform var(--duration-fast) var(--ease-in);
  }

  &[data-leaving] {
    grid-template-rows: 0fr;
    border-color: transparent;
    transition:
      grid-template-rows var(--duration-slow) var(--ease-out) calc(2 * var(--duration-fast)),
      border-color var(--duration-fast) var(--ease-in) var(--duration-fast);
  }
  &[data-leaving] > * {
    opacity: 0;
    transform: translateX(-4px);
    transition:
      opacity var(--duration-fast) var(--ease-in) var(--duration-fast),
      transform var(--duration-fast) var(--ease-in) var(--duration-fast);
  }
  &[data-leaving] button[aria-label^="Mark as done"] {
    color: var(--color-primary);
  }

  &[data-restored] {
    transition: grid-template-rows var(--duration-slow) var(--ease-out);
    @starting-style {
      grid-template-rows: 0fr;
    }
  }
  &[data-restored] > * {
    transition: opacity var(--duration) var(--ease-out) var(--duration-fast);
    @starting-style {
      opacity: 0;
    }
  }
`;

/**
 * Scrolls to the section with this id once the destination page has rendered it (e.g. Settings' Email
 * alerts), and moves focus there without scrolling again. Works whether or not the page changed.
 */
function revealSection(id: string) {
  let frames = 0;
  const tryReveal = () => {
    const target = document.getElementById(id);
    if (target) {
      // A little room above, like the page's own top padding, so the heading isn't flush with the edge.
      target.style.scrollMarginTop = "var(--space-5)";
      target.scrollIntoView({ block: "start" });
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
      return;
    }
    if (++frames < 120) requestAnimationFrame(tryReveal);
  };
  requestAnimationFrame(tryReveal);
}
