import { expect, test } from "@playwright/test";
import { signupLinksCsv } from "@/features/signup-links/csv";
import { conversion, slugify } from "@/features/signup-links/links";

/**
 * Signup links without a database: the slug and CSV rules, and the join page counting a click. Joins
 * are counted in the database once someone has paid (supabase/tests/join.test.sql).
 */

test("slugs are lowercase, unaccented and hyphenated", () => {
  expect(slugify("Fall community fair")).toBe("fall-community-fair");
  expect(slugify("  Library pop-up: Kitchener!  ")).toBe("library-pop-up-kitchener");
  expect(slugify("Soirée des nouveaux arrivants")).toBe("soiree-des-nouveaux-arrivants");
  expect(slugify("🎉")).toBe("link");
  expect(slugify("Straße Łódź Øre")).toBe("strasse-lodz-ore");
  expect(slugify("a".repeat(500))).toHaveLength(60);
  expect(slugify(`A ${"b".repeat(80)}`)).toHaveLength(60);
  expect(slugify("Ride for Refuge community fundraising walk and ride, Kitchener-Waterloo 2026")).toBe("ride-for-refuge-community-fundraising-walk-and-ride");
});

test("conversion is joins over clicks, and a dash before anyone clicks", () => {
  expect(conversion({ clicks: 0, joins: 0 })).toBe("–");
  expect(conversion({ clicks: 3, joins: 1 })).toBe("33%");
  expect(conversion({ clicks: 201, joins: 1 })).toBe("<1%");
  expect(conversion({ clicks: 201, joins: 0 })).toBe("0%");
});

test("the CSV quotes commas and keeps formulas as text", () => {
  const csv = signupLinksCsv([
    { id: "1", name: "Fair, fall", slug: "fair-fall", clicks: 4, joins: 1 },
    { id: "2", name: "=1+1", slug: "1-1", clicks: 0, joins: 0 },
  ]);
  const [header, first, second] = csv.replace(/^﻿/, "").split("\r\n");
  expect(header).toBe("Name,Link,Clicks,Joins,Conversion");
  // A full address: SDC's join page, the Vercel domain, or local dev's (http) when neither is set.
  expect(first).toMatch(/^"Fair, fall",https?:\/\/.+\/join\?source=fair-fall,4,1,25%$/);
  expect(second).toMatch(/^'=1\+1,.+,0,0,$/);
});

/** Server action calls the join page makes to count a click. */
function countRequests(page: import("@playwright/test").Page) {
  const paths: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.headers()["next-action"]) paths.push(new URL(request.url()).pathname);
  });
  return paths;
}

test("opening the join page from a signup link counts one click", async ({ page }) => {
  const counted = countRequests(page);
  await page.goto("/join?source=fall-community-fair");
  await expect(page.getByRole("heading", { name: "Your community, your say" })).toBeVisible();
  await expect.poll(() => counted).toEqual(["/join"]);
});

test("without a source the join page counts nothing", async ({ page }) => {
  const counted = countRequests(page);
  await page.goto("/join");
  await page.getByRole("button", { name: "Become a member" }).click();
  await expect(page.getByRole("heading", { name: "Become an SDC member" })).toBeVisible();
  expect(counted).toEqual([]);
});
