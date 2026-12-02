"use client";

import * as React from "react";

/*
 * Developer mode (Settings, PM 28 Nov): when on, the comment tool, the State lab, the notifications lab and the
 * Documentation page's developer reference (the `:::dev` blocks in docs/user-guide) show.
 * Off by default. It's a preference of this browser, kept in localStorage, so it needs no backend; it's a review
 * tool and goes with them before launch (docs/launch/checklist.md).
 */
const KEY = "potluck-developer-mode";
const EVENT = "potluck-developer-mode";

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  // Other tabs fire `storage`; this tab fires EVENT.
  const onStorage = (e: StorageEvent) => e.key === KEY && onChange();
  window.addEventListener("storage", onStorage);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(EVENT, onChange);
  };
}

/** Whether developer mode is on in this browser. Always off on the server and in the first render. */
export function useDeveloperMode(): boolean {
  return React.useSyncExternalStore(subscribe, read, () => false);
}

export function setDeveloperMode(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}
