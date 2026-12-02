import { expect, test } from "@playwright/test";
import { comparedTo } from "../src/app/admin/payments/data";

/* Unit tests for what the Raised change on Payments is measured against (no browser). */

test("this month in January compares with the same days of December, with last year's date once", () => {
  expect(comparedTo({ from: "2027-01", to: "2027-01" }, "2027-01-15")).toBe("Dec 1–15, 2026");
});

test("this month later in the year compares with the same days of last month, without a year", () => {
  expect(comparedTo({ from: "2026-11", to: "2026-11" }, "2026-11-22")).toBe("Oct 1–22");
});

test("a finished month compares with the whole month before", () => {
  expect(comparedTo({ from: "2026-10", to: "2026-10" }, "2026-11-22")).toBe("Sep 2026");
});
