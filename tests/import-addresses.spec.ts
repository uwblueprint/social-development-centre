import { expect, test } from "@playwright/test";
import { checkRows } from "../src/app/admin/people/csv";
import { usableEmail } from "../src/lib/email";

/* Unit tests for which typed addresses the People import and Add person accept (no browser). */

const refused = [
  "<name@x.org>",
  "mailto:name@x.org",
  "name@x.org.",
  "name@.x.org",
  "name@x..org",
  "Name <name@x.org>",
  "name@x.org, other@x.org",
  "name@x.org;other@x.org",
  "na me@x.org",
  "name@x .org",
  '"name"@x.org',
  "'name@x.org'",
  "(name)@x.org",
  "name@[10.0.0.1]",
  "name@x",
  "name@x.o",
  "name@@x.org",
  "name.x.org",
  "@x.org",
  "name@",
  `${"a".repeat(249)}@x.org`,
  "\u200bname@x.org",
  "na\u200dme@x.org",
  "na\u00adme@x.org",
  "na\u0001me@x.org",
];

const accepted: [typed: string, stored: string][] = [
  ["name@x.org", "name@x.org"],
  ["first.last+sdc@example.org", "first.last+sdc@example.org"],
  ["o'brien@example.org", "o'brien@example.org"],
  ["name@mail.city.example.co.uk", "name@mail.city.example.co.uk"],
  ["name@example.photography", "name@example.photography"],
  ["name@my-org.example.ca", "name@my-org.example.ca"],
  ["  Name@Example.ORG ", "name@example.org"],
  ["zoë@example.org", "zoë@example.org"],
  [`${"a".repeat(248)}@x.org`, `${"a".repeat(248)}@x.org`],
];

test("refuses anything that isn't one plain address", () => {
  for (const typed of refused) expect(usableEmail(typed), typed).toBeNull();
});

test("accepts ordinary addresses, trimmed and lowercased", () => {
  for (const [typed, stored] of accepted) expect(usableEmail(typed), typed).toBe(stored);
});

test("the import lists unusable addresses under can't be added, and the rest as ready", () => {
  const data = [...refused.map((email) => [email, "Bad"]), ...accepted.map(([email]) => [email, "Good"])];
  const rows = checkRows(data, ["email", "firstName"], new Set(), []);
  expect(rows.filter((r) => r.firstName === "Bad").map((r) => r.issue)).toEqual(refused.map(() => "invalid"));
  expect(rows.filter((r) => r.firstName === "Good").map((r) => r.issue)).toEqual(accepted.map(() => undefined));
});

test("a refused address doesn't make a later good row a repeat", () => {
  const rows = checkRows([["<name@x.org>"], ["name@x.org"], ["NAME@x.org"]], ["email"], new Set(), []);
  expect(rows.map((r) => r.issue)).toEqual(["invalid", undefined, "duplicate"]);
});
