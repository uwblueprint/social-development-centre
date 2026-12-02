import { expect, test } from "@playwright/test";
import { usableEmail } from "../src/lib/email";

/* Unit tests for the addresses the public join form and startJoin accept (no browser): the admin paths' rule. */

test("the join form refuses addresses the admin paths refuse", () => {
  for (const typed of ["x@example.org.", "a,b@example.org", "<a@example.org>", "a@example.org; b@example.org", "Alex <a@example.org>"]) {
    expect(usableEmail(typed), typed).toBeNull();
  }
});

test("the join form accepts ordinary addresses, trimmed and lowercased", () => {
  expect(usableEmail(" Alex.Morgan@Example.org ")).toBe("alex.morgan@example.org");
  expect(usableEmail("alex+sdc@mail.example.ca")).toBe("alex+sdc@mail.example.ca");
});
