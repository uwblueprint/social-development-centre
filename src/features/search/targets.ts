import { automaticEmailHref, peopleHref } from "@/lib/links";

/*
 * Where search sends you, and what it marks when you get there. A result's link ends in `#<id>`; the
 * page gives the matching row that id, and `arrive` scrolls to it, focuses it and tints it briefly.
 */

export const personTargetId = (personId: string) => `person-${personId}`;
export const settingTargetId = (key: string) => `setting-${key}`;

/** Opens their panel on People (?person=<id>); the panel says so when they're gone (`data-person-missing`). */
export const personHref = (personId: string) => peopleHref({ person: personId });
export const emailHref = (emailId: string) => automaticEmailHref(emailId);

/** How long the row stays tinted before fading back. */
const MARK_MS = 1200;
/** How long to wait for the page to show the row (it may still be loading) before giving up. */
const WAIT_MS = 3000;

let arrival = 0;

/** The page's own h1: a loading skeleton's title (inside aria-busy) is replaced once the page loads, so it doesn't count. */
export function realHeading(root: ParentNode): HTMLElement | null {
  return [...root.querySelectorAll<HTMLElement>("main h1")].find((h) => !h.closest('[aria-busy="true"]')) ?? null;
}

/**
 * After navigating to `href`: wait for its page, then scroll to the `#id` row, focus it (the
 * row, so Tab goes into its control) and tint it. A link with no `#id`
 * focuses the page heading instead, like the sidebar does. `onMissing` runs when People loaded and its panel
 * says the person in `?person=` isn't there: they were removed since the search list loaded.
 */
export function arrive(href: string, onMissing?: () => void) {
  const url = new URL(href, window.location.origin);
  const id = decodeURIComponent(url.hash.slice(1));
  const run = ++arrival;
  const start = performance.now();
  let pathStart = 0;
  const person = url.searchParams.get("person");
  let landed = false;

  const tick = () => {
    if (run !== arrival) return;
    const now = performance.now();
    if (window.location.pathname !== url.pathname) {
      if (now - start < 10_000) requestAnimationFrame(tick);
      return;
    }
    pathStart ||= now;

    const target = landed ? null : id ? document.getElementById(id) : realHeading(document);
    if (target) {
      land(target, Boolean(id));
      landed = true;
    }
    if (landed && !(person && onMissing)) return;
    // The panel marks itself when the list has loaded without them; an error page isn't a missing person.
    const showing = new URLSearchParams(window.location.search).get("person") === person;
    if (person && onMissing && showing && document.querySelector("[data-person-missing]")) return onMissing();
    if (now - pathStart < WAIT_MS) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function land(target: HTMLElement, mark: boolean) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });

  // The row, not the control in it: focusing a combobox would open its menu. Tab goes straight into the row.
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  // Unless a dialog took focus meanwhile (the palette reopened, say): never pull focus out from under it.
  // A dialog that is closing still holds focus for its exit animation, so only open ones count.
  const dialog = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]';
  if (!document.activeElement?.closest(dialog)) target.focus({ preventScroll: true });
  if (!mark) return;

  document.querySelectorAll("[data-search-arrived]").forEach((el) => el.removeAttribute("data-search-arrived"));
  target.setAttribute("data-search-arrived", "on");
  setTimeout(() => target.setAttribute("data-search-arrived", "off"), MARK_MS);
}
