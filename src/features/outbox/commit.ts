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

/**
 * Undo lives on the client (design decision, Nov 2026): a change is held while its toast's Undo is offered and
 * only sent once that runs out. Leaving the page (another page, closing the tab) sends whatever is held at once.
 * `hold` returns `undo`, which is false once the change was already sent. Each change reports back on its own,
 * so a failed one can be rolled back on screen.
 */
export function useHeldChanges() {
  const held = React.useRef(new Map<number, { change: OutboxChange; timer: number }>());
  const nextId = React.useRef(0);
  const alive = React.useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const commit = React.useCallback((change: OutboxChange, callbacks: HeldCallbacks) => {
    send([change])
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const { results } = (await res.json()) as { results: OutboxCommitResult[] };
        if (alive.current) callbacks.onSaved(results[0] ?? { kind: change.kind, gone: 0 });
      })
      .catch(() => {
        if (alive.current) callbacks.onFailed();
      });
  }, []);

  const hold = React.useCallback(
    (change: OutboxChange, callbacks: HeldCallbacks) => {
      const id = nextId.current++;
      const timer = window.setTimeout(() => {
        held.current.delete(id);
        commit(change, callbacks);
      }, HOLD_FOR);
      held.current.set(id, { change, timer });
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

  // Leaving: send everything still held. On a tab close only a keepalive request survives.
  React.useEffect(() => {
    const map = held.current;
    const drain = () => {
      const changes = [...map.values()].map((h) => h.change);
      map.forEach((h) => window.clearTimeout(h.timer));
      map.clear();
      return changes;
    };
    const onPageHide = () => {
      const changes = drain();
      if (changes.length) void send(changes, true);
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      const changes = drain();
      if (changes.length) void send(changes, true);
    };
  }, []);

  return { hold };
}
