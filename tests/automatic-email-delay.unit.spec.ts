import { expect, test } from "@playwright/test";
import { emailFromRow, patchFromEmail, type AutomaticEmailRow } from "../src/features/automatic-emails/mapping";

/* Unit tests for the delay in an automatic email's save (no browser). */

const row: AutomaticEmailRow = {
  id: "e1",
  name: "Welcome",
  description: "",
  state: "draft",
  trigger: "join_any",
  trigger_tag_id: null,
  delay_amount: 7,
  delay_unit: "days",
  send_on: null,
  conditions: {},
  mode: "auto",
  send_to_unsubscribed: false,
  subject: "Hi",
  subject_doc: {},
  body: {},
  published_at: null,
};
const patch = (days: string, unit: "days" | "weeks" | "months" | "years" = "days") => patchFromEmail({ ...emailFromRow(row), days, unit });

test("a whole number within the unit's limit is saved as it is", () => {
  expect(patch("1")).toMatchObject({ delay_amount: 1, delay_unit: "days" });
  expect(patch("365")).toMatchObject({ delay_amount: 365, delay_unit: "days" });
  expect(patch(" 12 ")).toMatchObject({ delay_amount: 12 });
  expect(patch("52", "weeks")).toMatchObject({ delay_amount: 52, delay_unit: "weeks" });
});

test("anything else leaves the delay out of the save, never a different number", () => {
  for (const days of ["1.5", "-3", "", "0", "abc", "1e2", "0x10", "12 days", "9999", "366"]) {
    const p = patch(days);
    expect(p, days).not.toHaveProperty("delay_amount");
    expect(p, days).not.toHaveProperty("delay_unit");
    expect(p.name).toBe("Welcome");
  }
  expect(patch("53", "weeks")).not.toHaveProperty("delay_amount");
});

test("within 24 hours saves no delay at all", () => {
  expect(patchFromEmail({ ...emailFromRow(row), delay: "same", days: "abc" })).toMatchObject({ delay_amount: 0 });
});
