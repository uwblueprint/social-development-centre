import { expect, test } from "@playwright/test";
import { rememberSentOnLeave, takeSentOnLeave, type OutboxChange } from "../src/features/outbox/commit";

/* Unit tests for the Outbox changes a reload sends, kept so the reloaded screen can catch up (no browser). */

function store() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  };
}
const approve: OutboxChange = { kind: "approve", items: [{ occurrence_id: "o1", person_id: "p1" }] };
const NOW = 1_800_000_000_000;

test("what a reload sent comes back once on the reloaded page", () => {
  const s = store();
  rememberSentOnLeave(s, [approve], NOW);
  expect(takeSentOnLeave(s, NOW + 1500)).toEqual([approve]);
  expect(takeSentOnLeave(s, NOW + 1600)).toEqual([]);
  expect(s.items.size).toBe(0);
});

test("nothing held leaves nothing behind", () => {
  const s = store();
  rememberSentOnLeave(s, [], NOW);
  expect(s.items.size).toBe(0);
  expect(takeSentOnLeave(s, NOW)).toEqual([]);
});

test("changes from longer ago are dropped, never sent again", () => {
  const s = store();
  rememberSentOnLeave(s, [approve], NOW);
  expect(takeSentOnLeave(s, NOW + 15_000)).toEqual([]);
  expect(s.items.size).toBe(0);
  rememberSentOnLeave(s, [approve], NOW);
  expect(takeSentOnLeave(s, NOW - 1)).toEqual([]);
});

test("storage that is full, off or holds junk never throws", () => {
  const full = { getItem: () => null, removeItem: () => {}, setItem: () => { throw new Error("QuotaExceededError"); } };
  expect(() => rememberSentOnLeave(full, [approve], NOW)).not.toThrow();
  const off = { getItem: () => { throw new Error("SecurityError"); }, removeItem: () => {}, setItem: () => {} };
  expect(takeSentOnLeave(off, NOW)).toEqual([]);
  const junk = store();
  junk.items.set("sdc-outbox-sent-on-leave", "{not json");
  expect(takeSentOnLeave(junk, NOW)).toEqual([]);
  junk.items.set("sdc-outbox-sent-on-leave", JSON.stringify({ at: NOW, changes: "x" }));
  expect(takeSentOnLeave(junk, NOW)).toEqual([]);
});
