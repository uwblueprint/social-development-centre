import { expect, test } from "@playwright/test";
import { splitTags } from "../src/app/admin/people/csv";
import { existingTag } from "../src/lib/tagMatch";

/* Unit tests for which typed tag names count as an existing tag (no browser). */

const known = ["Paid cash", "Volunteer 2025", "Speaker", "Ride for Refuge"];

test("only the same tag, ignoring case, spaces and punctuation, is an existing tag", () => {
  expect(existingTag("paid CASH", known)).toBe("Paid cash");
  expect(existingTag(" ride-for-refuge ", known)).toBe("Ride for Refuge");
  expect(existingTag("Paid card", known)).toBeUndefined();
  expect(existingTag("Volunteer 2026", known)).toBeUndefined();
  expect(existingTag("Speakers", known)).toBeUndefined();
  expect(existingTag("", known)).toBeUndefined();
  expect(existingTag("--", known)).toBeUndefined();
});

test("the import keeps a tag as written unless it is the same tag", () => {
  expect(splitTags("Paid card; speaker | Volunteer 2026;ride for refuge", known)).toEqual([
    "Paid card",
    "Speaker",
    "Volunteer 2026",
    "Ride for Refuge",
  ]);
  expect(splitTags("Speakers;  Speakers ; speakers", known)).toEqual(["Speakers"]);
  expect(splitTags("  New   tag  ;;", known)).toEqual(["New tag"]);
});

test("the import drops a tag name too long to be a tag, and keeps the rest", () => {
  expect(splitTags(`Board;${"x".repeat(61)};Speaker`, known)).toEqual(["Board", "Speaker"]);
  expect(splitTags("x".repeat(60), known)).toEqual(["x".repeat(60)]);
});
