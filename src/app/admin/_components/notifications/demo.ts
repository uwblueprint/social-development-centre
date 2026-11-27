import { decodeCursor, encodeCursor } from "@/features/notifications/parse";
import type {
  AdminNotification,
  NotificationsPage,
  NotificationsSource,
  PersonRef,
} from "@/features/notifications/types";
import { CAST, DEMO_LINKS, DEMO_PAYMENTS, DEMO_SENDS, DEMO_TODAY, UNMATCHED_PAYMENTS, castById, diffDays, nameOf, periodsOf, tierById } from "@/lib/demo/world";

/*
 * An in-memory stand-in for the backend, so the panel runs end to end: paging, seen and done. The default list is
 * the demo world's last three months (src/lib/demo/world.ts): its joins, payments, declined cards, a chargeback,
 * cancels, unsubscribes, tier changes and Outbox emails, about the same people People and Payments show.
 * The notifications lab (lab.ts) builds other data on the same source to show each edge case.
 */
export const HOUR = 3_600_000;
/** The same page size as the server actions (src/features/notifications/actions.ts). */
const PAGE_SIZE = 15;
/** Pretend network time, so loading states show. */
const LATENCY_MS = 400;

export const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();
export const p = (id: string, name: string): PersonRef => ({ id, name });

/** Hours from a world date to now, with the world's today as today: `at` hours into that day (10.5 is 10:30 AM). */
const hoursAgo = (date: string, at: number) => diffDays(date, DEMO_TODAY) * 24 + (14 - at);
export const person = (id: string) => {
  const c = castById(id);
  return p(id, c ? nameOf(c) : id);
};
/** How far back the default list goes. */
const SINCE = 90;

/** The world's events as notifications, from the last `since` days (Infinity: all of them). */
export function seed(since = SINCE): AdminNotification[] {
  const out: AdminNotification[] = [];
  const recent = (date: string) => date <= DEMO_TODAY && diffDays(date, DEMO_TODAY) <= since;
  const add = (id: string, date: string, at: number, n: Omit<AdminNotification, "id" | "occurredAt">) => {
    if (recent(date)) out.push({ id, occurredAt: ago(Math.max(0.1, hoursAgo(date, at))), ...n } as AdminNotification);
  };

  for (const c of CAST) {
    periodsOf(c).forEach((period, k) => {
      const link = DEMO_LINKS.find((l) => l.id === c.source);
      if (c.referredBy && k === 0) add(`join-${c.id}`, period.start, 9, { type: "referralJoins", data: { person: person(c.id), referrer: person(c.referredBy) } });
      else add(`join-${c.id}-${k}`, period.start, 9, { type: "memberJoins", data: { person: person(c.id), ...(link && k === 0 ? { source: link.name } : {}) } });
      if (period.end) add(`cancel-${c.id}-${k}`, period.end, 11, { type: "cancels", data: { person: person(c.id), ...(c.cancelReason ? { reason: c.cancelReason } : {}) } });
    });
    if (c.unsubscribedAt) add(`unsub-${c.id}`, c.unsubscribedAt, 15, { type: "unsubscribes", data: { person: person(c.id) } });
    (c.tiers ?? []).slice(1).forEach((t, k) => add(`tier-${c.id}-${k}`, t.on, 13, { type: "pausesOrTierChanges", data: { person: person(c.id), change: "tier", tier: tierById(t.tierId)?.name ?? t.tierId } }));
    if (c.renewal?.then === "stopped") add(`stopped-${c.id}`, c.renewal.declined[c.renewal.declined.length - 1], 9.5, { type: "paymentsStopped", data: { person: person(c.id) } });
  }

  const charges = new Map<string, { date: string; personId: string; cents: number }>();
  for (const x of DEMO_PAYMENTS) {
    if (!x.personId || !castById(x.personId)) continue;
    if (x.kind === "declined") add(`declined-${x.id}`, x.date, 9.2, { type: "paymentDeclined", data: { person: person(x.personId) } });
    else if (x.kind === "reversal") add(`chargeback-${x.id}`, x.date, 12, { type: "refunds", data: { person: person(x.personId), amount: Math.round(-x.amount * 100), kind: "reversal" } });
    else if (x.method === "online") {
      const c = charges.get(x.chargeId) ?? { date: x.date, personId: x.personId, cents: 0 };
      c.cents += Math.round(x.amount * 100);
      charges.set(x.chargeId, c);
    }
  }
  for (const [id, c] of charges) add(`paid-${id}`, c.date, 9.1, { type: "paymentReceived", data: { person: person(c.personId), amount: c.cents } });
  for (const u of UNMATCHED_PAYMENTS) add(`unmatched-${u.id}`, u.on, 8, { type: "paymentUnmatched", data: { amount: u.amount * 100, paymentId: u.id } });

  /* The Outbox: emails waiting for review, past due, and the ones that couldn't send, counted by day. */
  const waiting = DEMO_SENDS.filter((x) => x.status === "review" && x.date >= DEMO_TODAY).length;
  if (waiting) add("outbox-waiting", DEMO_TODAY, 13.5, { type: "outboxWaiting", data: { count: waiting } });
  const byDay = (status: "review" | "couldnt") => {
    const days = new Map<string, number>();
    for (const x of DEMO_SENDS) if (x.status === status && x.date < DEMO_TODAY) days.set(x.date, (days.get(x.date) ?? 0) + 1);
    return days;
  };
  for (const [date, count] of byDay("review")) add(`outbox-pastdue-${date}`, date, 10.6, { type: "outboxPastDue", data: { count } });
  for (const [date, count] of byDay("couldnt")) add(`outbox-failed-${date}`, date, 10.7, { type: "outboxFailed", data: { count } });
  return out;
}

export interface DemoOptions {
  /** This admin's last look before the panel opens; null = never opened, so everything is new. */
  seenAt: () => string | null;
  /**
   * The daily run closing a notification on its own (done, by nobody) this long after the list first loads,
   * e.g. the Outbox emails got approved elsewhere. An open panel keeps showing it until it loads again.
   */
  closeByRun?: { id: string; afterMs: number };
}

const byNewest = (a: AdminNotification, b: AdminNotification) =>
  b.occurredAt.localeCompare(a.occurredAt) || b.id.localeCompare(a.id);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** An in-memory source with the same paging and cursor as the server actions. Data is built on first use. */
export function createDemoSource(build: () => AdminNotification[], options: DemoOptions): NotificationsSource {
  let store: AdminNotification[] | null = null;
  const done = new Set<string>();
  let seenAt: string | null = null;
  let closing = false;

  function db() {
    if (!store) {
      store = build();
      seenAt = options.seenAt();
    }
    return store;
  }

  return {
    async loadNewCount() {
      return db().filter((n) => !done.has(n.id) && (!seenAt || n.occurredAt > seenAt)).length;
    },
    // Like open_admin_notifications: the first page, and everything up to its newest is now seen.
    async openPanel() {
      const page = await pageAfter(null);
      const newest = page.notifications[0]?.occurredAt;
      if (newest && (!seenAt || newest > seenAt)) seenAt = newest;
      return page;
    },
    loadPage: (cursor) => pageAfter(cursor),
    async setDone(id, isDone) {
      if (isDone) done.add(id);
      else done.delete(id);
    },
  };

  async function pageAfter(cursor: string | null): Promise<NotificationsPage> {
    await wait(LATENCY_MS);
    const open = db()
      .filter((n) => !done.has(n.id))
      .sort(byNewest);
    const before = decodeCursor(cursor);
    const rest = before ? open.filter((n) => byNewest(n, { occurredAt: before.at, id: before.id } as AdminNotification) > 0) : open;
    const notifications = rest.slice(0, PAGE_SIZE);
    const last = notifications.at(-1);
    const close = options.closeByRun;
    if (close && !closing) {
      closing = true;
      setTimeout(() => done.add(close.id), close.afterMs);
    }
    return {
      notifications,
      seenAt,
      nextCursor: rest.length > PAGE_SIZE && last ? encodeCursor(last) : null,
    };
  }
}

/**
 * The design screens' stand-in for the server actions. `?notifications=empty` in the URL starts with none;
 * the notifications lab (NotificationsLab.tsx) offers that and every other edge case.
 */
export const demoNotifications: NotificationsSource = createDemoSource(
  () => {
    const empty = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("notifications") === "empty";
    return empty ? [] : seed();
  },
  { seenAt: () => ago(4) },
);
