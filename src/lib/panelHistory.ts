import type { useRouter } from "next/navigation";

type Router = ReturnType<typeof useRouter>;

/**
 * A side panel opened with its own history entry (router.push of `?<param>=<id>`), so Back closes it.
 *
 * Closing such a panel used to go Back unconditionally, which is only right while the entry on screen is the
 * one that push added. A router push waits for the server before it writes history, and a router replace
 * started meanwhile cancels it. So a panel closed before its push landed, or whose push was cancelled, went
 * Back past the page, to wherever you came from (Settings, People). These helpers only go Back when it's safe.
 */
export type PanelEntry = { from: number | null };

/** This tab's place in its history, or null where the browser can't say (no Navigation API). */
function historyIndex(): number | null {
  const nav = (window as Window & { navigation?: { currentEntry?: { index: number } | null } }).navigation;
  return nav?.currentEntry?.index ?? null;
}

/** Call right before the router.push that opens the panel: remembers the entry it opens from. */
export function openPanelEntry(): PanelEntry {
  return { from: historyIndex() };
}

/**
 * Closes a panel opened with `openPanelEntry`. Goes Back, and returns true, only when the entry on screen is the
 * one the panel's push added. Otherwise returns false, and the caller closes the panel by replacing the address.
 * If the push hasn't landed yet, this replaces the address as it is now, which cancels the push, so the panel
 * doesn't open again when it lands.
 */
export function closePushedPanel(router: Router, param: string, entry: PanelEntry): boolean {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(param)) {
    router.replace(`${url.pathname}${url.search}${url.hash}`, { scroll: false });
    return false;
  }
  const index = historyIndex();
  if (index !== null && entry.from !== null && index !== entry.from + 1) return false;
  router.back();
  return true;
}
