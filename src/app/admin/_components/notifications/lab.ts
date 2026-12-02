import type { AdminNotification, NotificationsSource } from "@/features/notifications/types";
import { NOTIFICATION_TYPES } from "@/features/notifications/types";
import { DEMO_LINKS, UNMATCHED_PAYMENTS } from "@/lib/demo/world";
import { ago, createDemoSource, person, seed } from "./demo";

/*
 * The notifications lab: other data and timing for the same panel, so every edge case the backend can
 * produce can be designed. It never changes the panel; it only swaps the source the panel is given.
 * Its people and events are the demo world's (src/lib/demo/world.ts) wherever the edge case allows.
 */

const newest = (a: AdminNotification, b: AdminNotification) => b.occurredAt.localeCompare(a.occurredAt);
/** Every event the world has, however old. */
const allEvents = () => seed(Infinity).sort(newest);

/** What's in the list. One at a time. */
export const LAB_DATA = [
  { id: "mixed", label: "Mix of new and seen" },
  { id: "never-opened", label: "Never opened (everything new)" },
  { id: "all-seen", label: "Nothing new" },
  { id: "empty", label: "All caught up (empty)" },
  { id: "every-type", label: "One of each type" },
  { id: "counts", label: "1 email vs 3 emails" },
  { id: "long-text", label: "Very long names and titles" },
  { id: "unread-99", label: "99+ new on the bell" },
  { id: "many-pages", label: "Many pages" },
  { id: "closed-by-run", label: "Closed by the daily run" },
] as const;

/** How calls behave. Any mix. */
export const LAB_FAULTS = [
  { id: "slow", label: "Slow network (10 seconds)" },
  { id: "count-fails", label: "Bell count fails to load" },
  { id: "first-page-fails", label: "List fails to load" },
  { id: "next-page-fails", label: "Older ones fail to load" },
  { id: "done-fails", label: "Mark as done fails to save" },
  { id: "undo-fails", label: "Undo fails to save" },
] as const;

export type LabDataId = (typeof LAB_DATA)[number]["id"];
export type LabFaultId = (typeof LAB_FAULTS)[number]["id"];

/** Short notes under a choice, where the label alone doesn't say how to see it. */
export const LAB_NOTES: Partial<Record<LabDataId | LabFaultId, string>> = {
  "closed-by-run": "10 seconds after the list loads, the daily run closes the Outbox one. The open panel still shows it; close and reopen to see it gone.",
  "many-pages": "Only joins, payments, declines and unsubscribes. Filter to Outbox: the panel loads 5 more pages looking for one, then says nothing matches and offers Load older.",
  "count-fails": "The bell shows no red count. Opening the panel still works and loads the list.",
  slow: "After 4 seconds the loading list adds a \"Still loading\" line. Checks and Undo take 10 seconds to save.",
  "next-page-fails": "Scroll to the end of the list. Pair it with Many pages for more to scroll.",
  "undo-fails": "Mark one as done, then press Undo in the toast.",
};

/** Long enough to pass the panel's 4-second "Still loading" line, like the State lab's Slow loading. */
const SLOW_MS = 10_000;
/** How long a failing call takes to fail, so the row's exit plays first, as on a real network. */
const FAIL_MS = 800;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const offline = () => new Error("The lab made this call fail.");

/**
 * Every type once, plus the second shape of the ones that have two (with and without a source, a reason): the
 * world's newest event of each. Nobody in the world cancelled without a reason, so that shape is Kira's cancel
 * with the reason left out.
 */
function everyType(): AdminNotification[] {
  const events = allEvents();
  const first = (match: (n: AdminNotification) => boolean) => events.find(match);
  const picked = [
    ...NOTIFICATION_TYPES.filter((t) => t !== "memberJoins" && t !== "cancels").map((t) => first((n) => n.type === t)),
    first((n) => n.type === "memberJoins" && !!n.data.source),
    first((n) => n.type === "memberJoins" && !n.data.source),
  ].filter((n): n is AdminNotification => !!n);
  const cancel = first((n) => n.type === "cancels");
  if (cancel?.type === "cancels") {
    picked.push(cancel);
    picked.push({ ...cancel, id: `${cancel.id}-no-reason`, occurredAt: ago(30), data: { person: cancel.data.person } });
  }
  const all = picked.sort(newest);
  // Kept honest: a new type in types.ts shows up here as a missing one.
  const missing = NOTIFICATION_TYPES.filter((t) => !all.some((n) => n.type === t));
  if (missing.length) console.warn(`Notifications lab: no example for ${missing.join(", ")}`);
  return all;
}

/** The count types at 1 and at more than 1, and a payment at $1 and at $1,234.50. */
function counts(): AdminNotification[] {
  return [
    { id: "c1", type: "outboxWaiting", occurredAt: ago(0.2), data: { count: 1 } },
    { id: "c2", type: "outboxPastDue", occurredAt: ago(0.4), data: { count: 1 } },
    { id: "c3", type: "outboxFailed", occurredAt: ago(0.6), data: { count: 1 } },
    { id: "c4", type: "outboxWaiting", occurredAt: ago(25), data: { count: 3 } },
    { id: "c5", type: "outboxPastDue", occurredAt: ago(26), data: { count: 3 } },
    { id: "c6", type: "outboxFailed", occurredAt: ago(27), data: { count: 3 } },
    { id: "c7", type: "paymentReceived", occurredAt: ago(48), data: { person: person("m14"), amount: 100 } },
    { id: "c8", type: "paymentUnmatched", occurredAt: ago(49), data: { amount: 123450, paymentId: UNMATCHED_PAYMENTS[0].id } },
  ];
}

/**
 * The world's longest name (Maria-Alexandra Fitzgerald-Montgomery) and signup link name, with the counts, amounts
 * and reasons pushed past anything the world has.
 */
function longText(): AdminNotification[] {
  const long = person("m28");
  const link = DEMO_LINKS.reduce((a, b) => (b.name.length > a.name.length ? b : a));
  return [
    { id: "l1", type: "referralJoins", occurredAt: ago(0.2), data: { person: long, referrer: person("m1") } },
    { id: "l2", type: "memberJoins", occurredAt: ago(1), data: { person: long, source: link.name } },
    { id: "l3", type: "cancels", occurredAt: ago(2), data: { person: long, reason: "We're moving across the country for a new job and won't be able to come to events anymore, but we loved being part of it" } },
    { id: "l4", type: "pausesOrTierChanges", occurredAt: ago(3), data: { person: long, change: "tier", tier: "Community Champion Plus (sliding scale, with family add-on)" } },
    { id: "l5", type: "refunds", occurredAt: ago(4), data: { person: long, amount: 1_234_567, kind: "reversal" } },
    { id: "l6", type: "outboxWaiting", occurredAt: ago(5), data: { count: 1248 } },
    { id: "l7", type: "paymentsStopped", occurredAt: ago(6), data: { person: long } },
    { id: "l8", type: "paymentUnmatched", occurredAt: ago(24 * 40), data: { amount: 99_999_999, paymentId: UNMATCHED_PAYMENTS[0].id } },
  ];
}

/** `n` notifications a few minutes apart: the world's joins, payments, declines and unsubscribes, repeated over time. */
function many(n: number, prefix: string): AdminNotification[] {
  const kinds = new Set<AdminNotification["type"]>(["memberJoins", "paymentReceived", "paymentDeclined", "unsubscribes"]);
  const events = allEvents().filter((e) => kinds.has(e.type));
  return Array.from({ length: n }, (_, i): AdminNotification => ({ ...events[i % events.length], id: `${prefix}${i}`, occurredAt: ago(0.05 + i * 0.4) }));
}

/** A fresh in-memory source for one data choice. Marking done and seen last until the choice changes. */
export function labSource(data: LabDataId): NotificationsSource {
  switch (data) {
    case "mixed":
      return createDemoSource(seed, { seenAt: () => ago(4) });
    case "never-opened":
      return createDemoSource(seed, { seenAt: () => null });
    case "all-seen":
      return createDemoSource(seed, { seenAt: () => new Date().toISOString() });
    case "empty":
      return createDemoSource(() => [], { seenAt: () => null });
    case "every-type":
      return createDemoSource(everyType, { seenAt: () => ago(7) });
    case "counts":
      return createDemoSource(counts, { seenAt: () => ago(12) });
    case "long-text":
      return createDemoSource(longText, { seenAt: () => ago(2.5) });
    case "unread-99":
      return createDemoSource(() => many(150, "u"), { seenAt: () => null });
    case "many-pages":
      return createDemoSource(() => many(200, "m"), { seenAt: () => ago(2) });
    case "closed-by-run":
      return createDemoSource(seed, { seenAt: () => ago(4), closeByRun: { id: "n1", afterMs: 10_000 } });
  }
}

/** Wraps a source so its calls are slow or fail, as switched on in the lab. */
export function withFaults(source: NotificationsSource, faults: ReadonlySet<LabFaultId>): NotificationsSource {
  if (faults.size === 0) return source;
  const slow = () => (faults.has("slow") ? wait(SLOW_MS) : Promise.resolve());
  return {
    async loadNewCount() {
      if (faults.has("count-fails")) {
        await wait(FAIL_MS);
        throw offline();
      }
      return source.loadNewCount();
    },
    async openPanel() {
      await slow();
      if (faults.has("first-page-fails")) {
        await wait(FAIL_MS);
        throw offline();
      }
      return source.openPanel();
    },
    async loadPage(cursor) {
      await slow();
      if (faults.has("next-page-fails")) {
        await wait(FAIL_MS);
        throw offline();
      }
      return source.loadPage(cursor);
    },
    async setDone(id, done) {
      await slow();
      if (faults.has(done ? "done-fails" : "undo-fails")) {
        await wait(FAIL_MS);
        throw offline();
      }
      return source.setDone(id, done);
    },
  };
}
