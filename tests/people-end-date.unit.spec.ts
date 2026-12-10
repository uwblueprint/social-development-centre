import { expect, test } from "@playwright/test";
import { membershipDateLine, type Member, type Payment } from "../src/app/admin/people/data";
import { toMembers } from "../src/app/admin/people/real";
import { dayKey } from "../src/lib/date";
import type { DirectoryPerson } from "../src/features/members/types";
import { renewalDay } from "../src/features/payments/types";

/* Unit tests (no browser, no database) for the person panel's "Renews" / "Ends" line. */

const row = (more: Partial<DirectoryPerson> = {}): Member =>
  toMembers(
    [
      {
        id: "p1",
        firstName: "Zed",
        lastName: "Q",
        email: "zed@example.org",
        joinedAt: "2026-12-01T15:00:00+00:00",
        endsAt: "2027-12-01",
        renewsOn: null,
        unsubscribedAt: null,
        tags: [],
        referredBy: null,
        tier: null,
        cancelledAt: null,
        paymentProblem: null,
        payPalLive: false,
        ...more,
      },
    ],
    [],
  )[0];

const paid = (method: Payment["method"], date: string): Payment => ({ id: date, amount: 25, date, method });

test("an active subscription renews on its next billing day, even when the membership ends later", () => {
  expect(membershipDateLine(row({ payPalLive: true, renewsOn: "2027-03-01", endsAt: "2027-12-09" }))).toBe("Renews Mar 1, 2027");
});

test("the next billing day is Waterloo Region's", () => {
  expect(dayKey("2027-03-01T03:30:00Z")).toBe("2027-02-28");
  expect(membershipDateLine(row({ payPalLive: true, renewsOn: dayKey("2027-03-01T03:30:00Z") }))).toBe("Renews Feb 28, 2027");
});

test("an active subscription with no next billing day ends", () => {
  expect(membershipDateLine(row({ payPalLive: true }))).toBe("Ends Dec 1, 2027");
});

test("a failed, suspended or cancelling subscription ends", () => {
  expect(membershipDateLine(row({ payPalLive: true, paymentProblem: { status: "payment_problem", updateToken: "t" } }))).toBe("Ends Dec 1, 2027");
  expect(membershipDateLine(row({ payPalLive: true, paymentProblem: { status: "suspended", updateToken: "t" } }))).toBe("Ends Dec 1, 2027");
  expect(membershipDateLine(row({ payPalLive: true }))).toBe("Ends Dec 1, 2027");
});

test("no subscription, or a cancelled one, ends", () => {
  expect(membershipDateLine(row())).toBe("Ends Dec 1, 2027");
});

test("a past end date keeps the same word", () => {
  expect(membershipDateLine(row({ endsAt: "2026-11-20" }))).toBe("Ends Nov 20, 2026");
});

test("no membership shows nothing", () => {
  expect(membershipDateLine(row({ endsAt: null, cancelledAt: "2026-12-05T15:00:00+00:00" }))).toBeNull();
  expect(membershipDateLine(row({ cancelledAt: "2026-12-05T15:00:00+00:00", renewsOn: "2027-03-01" }))).toBeNull();
});

test("no end date shows nothing", () => {
  expect(membershipDateLine(row({ endsAt: null }))).toBeNull();
});

test("demo data: the latest payment decides", () => {
  const demo = { ...row(), payPalLive: undefined };
  expect(membershipDateLine({ ...demo, payments: [paid("online", "2026-12-01"), paid("cash", "2025-12-01")] })).toBe("Renews Dec 1, 2027");
  expect(membershipDateLine({ ...demo, payments: [paid("cash", "2026-12-01"), paid("online", "2025-12-01")] })).toBe("Ends Dec 1, 2027");
  expect(membershipDateLine({ ...demo, payments: [] })).toBe("Ends Dec 1, 2027");
});

test("only an active subscription with a next charge today or later has a renewal day", () => {
  const day = (status: string, next: string | null) => renewalDay({ status, next_billing_at: next }, "2026-12-09", dayKey);
  expect(day("active", "2027-03-01T15:00:00Z")).toBe("2027-03-01");
  expect(day("active", "2026-12-09T15:00:00Z")).toBe("2026-12-09");
  expect(day("active", "2026-12-08T15:00:00Z")).toBeNull();
  expect(day("active", null)).toBeNull();
  for (const status of ["payment_problem", "suspended", "cancelling", "pending", "cancelled"]) expect(day(status, "2027-03-01T15:00:00Z"), status).toBeNull();
});
