import { expect, test } from "@playwright/test";
import { membershipDateLine, type Member, type Payment } from "../src/app/admin/people/data";
import { toMembers } from "../src/app/admin/people/real";
import type { DirectoryPerson } from "../src/features/members/types";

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

test("someone PayPal is billing renews", () => {
  expect(membershipDateLine(row({ payPalLive: true }))).toBe("Renews Dec 1, 2027");
});

test("a failed PayPal payment that PayPal still holds renews", () => {
  expect(membershipDateLine(row({ payPalLive: true, paymentProblem: { status: "suspended", updateToken: "t" } }))).toBe("Renews Dec 1, 2027");
});

test("no subscription, or a cancelled one, ends", () => {
  expect(membershipDateLine(row({ payPalLive: false }))).toBe("Ends Dec 1, 2027");
});

test("a past end date keeps the same words", () => {
  expect(membershipDateLine(row({ endsAt: "2026-11-20" }))).toBe("Ends Nov 20, 2026");
  expect(membershipDateLine(row({ endsAt: "2026-11-20", payPalLive: true }))).toBe("Renews Nov 20, 2026");
});

test("no membership shows nothing", () => {
  expect(membershipDateLine(row({ endsAt: null, cancelledAt: "2026-12-05T15:00:00+00:00" }))).toBeNull();
  expect(membershipDateLine(row({ cancelledAt: "2026-12-05T15:00:00+00:00", payPalLive: true }))).toBeNull();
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
