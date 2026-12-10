import { expect, test } from "@playwright/test";
import { newestFirst, type ActivityItem, type Member } from "../src/app/admin/people/data";
import { toMembers, withDetail } from "../src/app/admin/people/real";
import type { PersonDetail, PersonPayment, TimelineEntry, TimelineKind } from "../src/features/members/types";

/* Unit tests (no browser, no database) for the order of a person's Activity on real data: newest first by the stored time, within a day too. */

const entry = (kind: TimelineKind, at: string, more: Partial<TimelineEntry> = {}): TimelineEntry => ({
  at,
  kind,
  tagName: null,
  referralId: null,
  noteId: null,
  sendId: null,
  emailStatus: null,
  body: null,
  by: null,
  edited: false,
  ...more,
});

const payment = (id: string, method: PersonPayment["method"], paidAt: string, recordedAt: string): PersonPayment => ({
  id,
  personId: "p1",
  kind: "payment",
  paypalTransactionId: null,
  amountCents: 2500,
  currency: "CAD",
  paidAt,
  recordedAt,
  method,
  note: null,
  tier: null,
});

const person = (payments: PersonPayment[] = []): Member =>
  toMembers(
    [
      {
        id: "p1",
        firstName: "Zed",
        lastName: "Q",
        email: "zed@example.org",
        joinedAt: "2026-12-03T22:03:00+00:00",
        endsAt: "2027-12-03",
        renewsOn: null,
        unsubscribedAt: null,
        tags: [],
        referredBy: null,
        tier: null,
        cancelledAt: null,
        paymentProblem: null,
        payPalLive: false,
      },
    ],
    payments,
  )[0];

const detail = (timeline: TimelineEntry[], payments: PersonPayment[] = []): PersonDetail => ({
  member: { referredBy: null, referrals: [], notes: [], emails: [], timeline } as unknown as PersonDetail["member"],
  payments,
  survey: [],
});

const titles = (rows: ActivityItem[]) => rows.map((a) => a.title);

test("someone cancelled and added again the same day: the newer Joined is above Cancelled", () => {
  const timeline = [
    entry("joined", "2026-12-03T22:03:10.120000+00:00"),
    entry("cancelled", "2026-12-03T22:02:41.5+00:00"),
    entry("joined", "2026-12-03T21:58:00+00:00"),
  ];
  const expected = ["Joined", "Cancelled membership", "Joined"];
  expect(titles(withDetail(person(), detail(timeline)).activity)).toEqual(expected);
  expect(titles(withDetail(person(), detail([...timeline].reverse())).activity)).toEqual(expected);
  expect(titles(withDetail(person(), detail([timeline[1], timeline[2], timeline[0]])).activity)).toEqual(expected);
});

test("every kind of row carries its time, and a day is ordered by it", () => {
  const timeline = [
    entry("joined", "2026-12-03T14:00:00+00:00"),
    entry("email", "2026-12-03T14:05:00+00:00", { body: "Welcome", sendId: "s1", emailStatus: "sent" }),
    entry("unsubscribed", "2026-12-03T15:00:00+00:00", { body: "admin" }),
    entry("resubscribed", "2026-12-03T15:30:00+00:00"),
    entry("name_edited", "2026-12-03T16:00:00+00:00", { body: "Zed" }),
    entry("tag_added", "2026-12-03T17:00:00+00:00", { tagName: "Volunteer", by: "Ada" }),
    entry("cancelled", "2026-12-03T18:00:00+00:00"),
    entry("joined", "2026-12-03T19:00:00+00:00"),
  ];
  const survey = [{ id: "r1", versionNumber: 2, completedAt: "2026-12-03T18:30:00+00:00", lastActivityAt: "2026-12-03T18:20:00+00:00" }];
  const shown = withDetail(person(), { ...detail(timeline), survey: survey as unknown as PersonDetail["survey"] }).activity;
  expect(shown.every((a) => a.time)).toBe(true);
  expect(titles(shown)).toEqual([
    "Joined",
    "Filled in the community survey",
    "Cancelled membership",
    "Tagged Volunteer",
    "Name edited",
    "Resubscribed",
    "Unsubscribed from emails",
    "Welcome",
    "Joined",
  ]);
});

test("the day is Waterloo Region's: late evening there stays under the next morning", () => {
  const timeline = [entry("cancelled", "2026-12-04T04:30:00+00:00"), entry("joined", "2026-12-04T05:10:00+00:00"), entry("joined", "2026-12-03T15:00:00+00:00")];
  const shown = withDetail(person(), detail(timeline)).activity;
  expect(shown.map((a) => [a.title, a.at])).toEqual([
    ["Joined", "2026-12-04"],
    ["Cancelled membership", "2026-12-03"],
    ["Joined", "2026-12-03"],
  ]);
});

test("rows written at the same moment come in one order however the database returned them", () => {
  const at = "2026-12-03T17:00:00.123456+00:00";
  const timeline = [
    entry("joined", at),
    entry("tag_added", at, { tagName: "Board", by: "Ada" }),
    entry("tag_added", at, { tagName: "Volunteer", by: "Ada" }),
    entry("tag_added", at, { tagName: "Alumni", by: "Ada" }),
    entry("email", at, { body: "Welcome", sendId: "s1", emailStatus: "scheduled" }),
    entry("email", at, { body: "A month in", sendId: "s2", emailStatus: "scheduled" }),
  ];
  const expected = titles(withDetail(person(), detail(timeline)).activity);
  expect(expected[expected.length - 1]).toBe("Joined");
  expect(expected).toContain("Tagged Alumni, Board and Volunteer");
  const orders = [[5, 4, 3, 2, 1, 0], [2, 0, 5, 1, 4, 3], [3, 5, 0, 4, 2, 1]];
  for (const order of orders) {
    expect(titles(withDetail(person(), detail(order.map((i) => timeline[i]))).activity)).toEqual(expected);
  }
});

test("a payment's time: PayPal's is when it was paid; one recorded by an admin the day it was paid is when it was recorded", () => {
  const payments = [
    payment("paypal", "online", "2026-12-03T22:10:00+00:00", "2026-12-03T22:10:04+00:00"),
    payment("cash-today", "cash", "2026-12-03T17:00:00+00:00", "2026-12-03T22:05:00+00:00"),
    payment("cheque-backdated", "cheque", "2026-11-20T17:00:00+00:00", "2026-12-03T22:06:00+00:00"),
  ];
  const paid = withDetail(person(payments), detail([], payments)).payments;
  expect(Object.fromEntries(paid.map((p) => [p.id, [p.date, p.time]]))).toEqual({
    paypal: ["2026-12-03", "2026-12-03T22:10:00+00:00"],
    "cash-today": ["2026-12-03", "2026-12-03T22:05:00+00:00"],
    "cheque-backdated": ["2026-11-20", "2026-11-20T17:00:00+00:00"],
  });
  expect(paid.map((p) => p.id)).toEqual(payments.map((p) => p.id));
});

test("payments among the day's activity: added at 5:03, paid cash at 5:05, cancelled at 5:08", () => {
  const payments = [payment("cash", "cash", "2026-12-03T17:00:00+00:00", "2026-12-03T22:05:00+00:00")];
  const m = withDetail(person(payments), detail([entry("cancelled", "2026-12-03T22:08:00+00:00"), entry("joined", "2026-12-03T22:03:00+00:00")], payments));
  const rows = [...m.activity, ...m.payments.map((p) => ({ kind: "payment" as const, title: "Paid", at: p.date, time: p.time }))].sort(newestFirst);
  expect(rows.map((r) => r.title)).toEqual(["Cancelled membership", "Paid", "Joined"]);
});

test("rows with no stored time (demo data) are ordered as before: by day, Joined last within its day", () => {
  const rows: Pick<ActivityItem, "kind" | "at" | "title">[] = [
    { kind: "joined", title: "Joined", at: "2026-12-03" },
    { kind: "tag", title: "Tagged Volunteer", at: "2026-12-03" },
    { kind: "email", title: "Welcome", at: "2026-12-04" },
    { kind: "cancelled", title: "Cancelled membership", at: "2026-12-03" },
    { kind: "joined", title: "Joined earlier", at: "2026-12-01" },
  ];
  const before = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
    a.at < b.at ? 1 : a.at > b.at ? -1 : (a.kind === "joined" ? 1 : 0) - (b.kind === "joined" ? 1 : 0);
  expect([...rows].sort(newestFirst)).toEqual([...rows].sort(before));
  expect([...rows].sort(newestFirst).map((r) => r.title)).toEqual(["Welcome", "Tagged Volunteer", "Cancelled membership", "Joined", "Joined earlier"]);
});
