import { expect, test } from "@playwright/test";
import { stepFromUrl } from "../src/features/referrals/recipient";

/* Unit tests (no browser): which step of the refer page a `?step=` shows. */

test("a step for the person typed on step 1 shows as it is", () => {
  expect(stepFromUrl("how", true)).toBe("how");
  expect(stepFromUrl("thanks", true)).toBe("thanks");
  expect(stepFromUrl(null, true)).toBe("who");
});

test("a step with nobody typed (opened fresh, or Back after a reload) is step 1", () => {
  expect(stepFromUrl("how", false)).toBe("who");
  expect(stepFromUrl("thanks", false)).toBe("who");
  expect(stepFromUrl(null, false)).toBe("who");
});

test("anything else in ?step= is step 1", () => {
  expect(stepFromUrl("junk", true)).toBe("who");
  expect(stepFromUrl("", true)).toBe("who");
});
