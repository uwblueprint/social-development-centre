"use client";

import * as React from "react";
import type { JSONContent } from "@tiptap/react";

/** One Outbox change, as the commit route (src/app/api/outbox/commit/route.ts) takes it. */
export type OutboxChange =
  | { kind: "approve" | "remove"; items: { occurrence_id: string; person_id: string }[] }
  | { kind: "edit"; occurrence_id: string; person_id: string; subject: string | null; body: JSONContent | null };

export interface OutboxCommitResult {
  kind: OutboxChange["kind"];
  /** How many had already left the Outbox (another admin, the daily run) and were skipped. */
  gone: number;
}

/** What happens to one held change once it is sent. */
export interface HeldCallbacks {
  /** The server saved it. `gone` > 0: some had already left the Outbox and were skipped. */
  onSaved: (result: OutboxCommitResult) => void;
  /** The server refused it or couldn't be reached: undo the change on screen. */
  onFailed: () => void;
  /**
   * The screen was left (another admin page) with this change still held, and sending it then failed. The screen
   * is gone, so this says so somewhere that outlives it; `retry` sends the change again.
   */
  onLeaveFailed?: (retry: () => void) => void;
}

/** A toast with Undo stays up 8 seconds (components/ui/Toast.tsx); a change is held a little longer than that. */
const HOLD_FOR = 9000;

const send = (changes: OutboxChange[], keepalive = false) =>
  fetch("/api/outbox/commit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ changes }),
    keepalive,
  });

/** Sends and throws unless the server saved everything. */
const sendOrThrow = async (changes: OutboxChange[]) => {
  const res = await send(changes);
  if (!res.ok) throw new Error(String(res.status));
  return res;
};

/**
 * Browsers refuse a keepalive body over 64 KB, silently. Approving a few hundred emails at once is past that, so a
 * tab close sends what's held in bodies under this size, splitting an approve or remove across several if need be.
 */
const KEEPALIVE_MAX = 60_000;
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;

/** The held changes as request bodies under KEEPALIVE_MAX each (an edit bigger than that on its own goes alone). */
export function keepaliveChunks(changes: OutboxChange[]): OutboxChange[][] {
  const base = bytes({ changes: [] });
  const chunks: OutboxChange[][] = [];
  let chunk: OutboxChange[] = [];
  let size = base;
  const flush = () => {
    if (chunk.length) chunks.push(chunk);
    chunk = [];
    size = base;
  };
  for (const change of changes) {
    if (change.kind === "edit") {
      const n = bytes(change) + 1;
      if (size + n > KEEPALIVE_MAX) flush();
      chunk.push(change);
      size += n;
      continue;
    }
    // An approve or remove: its items fill the current body, then carry on in the next.
    const overhead = bytes({ kind: change.kind, items: [] }) + 1;
    let part: typeof change | null = null;
    for (const item of change.items) {
      const n = bytes(item) + 1;
      if (part && size + n > KEEPALIVE_MAX) {
        flush();
        part = null;
      }
      if (!part) {
        if (size + overhead + n > KEEPALIVE_MAX) flush();
        part = { kind: change.kind, items: [] };
        chunk.push(part);
        size += overhead;
      }
      part.items.push(item);
      size += n;
    }
  }
  flush();
  return chunks;
}

/*
 * A reload sends what's held with keepalive requests while the new page is already being read, so the new page can
 * show the Outbox from before they landed. The changes are kept for this tab; the reloaded screen sends them again
 * (the server skips what it already has) and reads the Outbox once more when that's done.
 */
const LEFT_KEY = "sdc-outbox-sent-on-leave";
const LEFT_FRESH = 15_000;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function rememberSentOnLeave(store: Store, changes: OutboxChange[], now: number) {
  if (!changes.length) return;
  try {
    store.setItem(LEFT_KEY, JSON.stringify({ at: now, changes }));
  } catch {
    // Too big or storage is off: the reloaded page may show the Outbox from just before.
  }
}

/** The changes a reload sent less than 15 seconds ago, once. */
export function takeSentOnLeave(store: Store, now: number): OutboxChange[] {
  try {
    const raw = store.getItem(LEFT_KEY);
    if (!raw) return [];
    store.removeItem(LEFT_KEY);
    const left = JSON.parse(raw) as { at?: unknown; changes?: unknown };
    const fresh = typeof left.at === "number" && now >= left.at && now - left.at < LEFT_FRESH;
    return fresh && Array.isArray(left.changes) ? (left.changes as OutboxChange[]) : [];
  } catch {
    return [];
  }
}

/** After the screen is gone: send, and on a failure say so through each change's onLeaveFailed, which can try again. */
function sendAfterLeaving(changes: OutboxChange[], callbacks: HeldCallbacks[]) {
  sendOrThrow(changes).catch(() =>
    callbacks.forEach((c, i) => c.onLeaveFailed?.(() => sendAfterLeaving([changes[i]], [c]))),
  );
}

/**
 * Undo lives on the client (design decision, Nov 2026): a change is held while its toast's Undo is offered and
 * only sent once that runs out. Leaving the page (another page, closing the tab) sends whatever is held at once.
 * `hold` returns `undo`, which is false once the change was already sent. Each change reports back on its own,
 * so a failed one can be rolled back on screen.
 *
 * Leaving for another admin page sends what's held with an ordinary request (no size limit) and reports a failure
 * through `onLeaveFailed`. Closing the tab can only use keepalive requests, split to stay under the browser's limit;
 * nothing can report back from those. After a reload, `onCaughtUp` runs once the changes the reload sent are saved.
 */
export function useHeldChanges(onCaughtUp?: () => void) {
  const held = React.useRef(new Map<number, { change: OutboxChange; callbacks: HeldCallbacks; timer: number }>());
  const nextId = React.useRef(0);
  const alive = React.useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const caughtUp = React.useRef(onCaughtUp);
  React.useEffect(() => {
    caughtUp.current = onCaughtUp;
  });
  React.useEffect(() => {
    const sent = takeSentOnLeave(window.sessionStorage, Date.now());
    if (!sent.length) return;
    void send(sent)
      .catch(() => {})
      .then(() => {
        if (alive.current) caughtUp.current?.();
      });
  }, []);

  const commit = React.useCallback(
    (change: OutboxChange, callbacks: HeldCallbacks) => {
      // A Try again from a toast that outlived the screen: nothing left to update, so only a failure is reported.
      if (!alive.current) {
        sendAfterLeaving([change], [callbacks]);
        return;
      }
      sendOrThrow([change])
        .then(async (res) => {
          const { results } = (await res.json()) as { results: OutboxCommitResult[] };
          if (alive.current) callbacks.onSaved(results[0] ?? { kind: change.kind, gone: 0 });
        })
        .catch(() => {
          if (alive.current) callbacks.onFailed();
          else callbacks.onLeaveFailed?.(() => sendAfterLeaving([change], [callbacks]));
        });
    },
    [],
  );

  const hold = React.useCallback(
    (change: OutboxChange, callbacks: HeldCallbacks) => {
      const id = nextId.current++;
      const timer = window.setTimeout(() => {
        held.current.delete(id);
        commit(change, callbacks);
      }, HOLD_FOR);
      held.current.set(id, { change, callbacks, timer });
      return {
        undo: () => {
          const h = held.current.get(id);
          if (!h) return false;
          window.clearTimeout(h.timer);
          held.current.delete(id);
          return true;
        },
      };
    },
    [commit],
  );

  // Leaving: send everything still held.
  React.useEffect(() => {
    const map = held.current;
    const drain = () => {
      const entries = [...map.values()];
      map.forEach((h) => window.clearTimeout(h.timer));
      map.clear();
      return entries;
    };
    // Closing the tab (or going to another site): only keepalive requests survive, each under the size limit.
    const onPageHide = () => {
      const changes = drain().map((h) => h.change);
      rememberSentOnLeave(window.sessionStorage, changes, Date.now());
      for (const chunk of keepaliveChunks(changes)) void send(chunk, true).catch(() => {});
    };
    window.addEventListener("pagehide", onPageHide);
    // Another admin page: the app is still running, so an ordinary request, and a failure is reported.
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      const entries = drain();
      if (entries.length) sendAfterLeaving(entries.map((h) => h.change), entries.map((h) => h.callbacks));
    };
  }, []);

  return { hold };
}
