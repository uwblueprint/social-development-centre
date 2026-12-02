import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readdirSync } from "node:fs";
import path from "node:path";
import { plain } from "../src/features/documentation/load";

/*
 * The Documentation page: the home page, a search, and every guide (with Developer mode on, as in
 * playwright.config.ts, so the developer reference is scanned too), at desktop and the narrowest phone.
 * Plus the behaviour people rely on: search finds the right section, and a heading copies its link.
 */
const guides = readdirSync(path.join(process.cwd(), "docs", "user-guide"))
  .filter((f) => /^admin-.+\.md$/.test(f))
  .map((f) => f.slice("admin-".length, -".md".length));

const pages = ["/admin/documentation", "/admin/documentation?q=didn%27t%20get%20the%20email", "/admin/documentation?q=zzqxv", ...guides.map((g) => `/admin/documentation?guide=${g}`)];

async function scan(page: import("@playwright/test").Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
}

test.describe("accessibility (WCAG 2.2 AA)", () => {
  for (const width of [1280, 320]) {
    for (const url of pages) {
      test(`${url} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(url);
        await scan(page);
      });
    }
  }
});

test("search puts the right section first", async ({ page }) => {
  await page.goto("/admin/documentation?q=voting%20list");
  await expect(page.getByRole("region", { name: "Search results" }).getByRole("link").first()).toContainText("Get ready for the AGM");
});

test("selecting a heading copies a link to it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/admin/documentation?guide=people");
  // Wait for the guide to settle: its screenshots and diagrams load in and push the headings down, and a heading that
  // moves between the press and the release never gets the click.
  await page.waitForLoadState("networkidle");
  const heading = page.locator("a.doc-anchor", { hasText: "Add a person" });
  await heading.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await heading.click();
  await expect(page).toHaveURL(/guide=people#people-add-a-person$/);
  await expect(page.getByText("Link copied").first()).toBeVisible();
});

test("search text leaves out table rules and list dashes", () => {
  expect(plain("| Email | Who sends it |\n|---|---|\n| Welcome | Potluck |")).toBe("Email Who sends it Welcome Potluck");
  expect(plain("- **Not sent:** they unsubscribed\n- Scheduled")).toBe("Not sent: they unsubscribed Scheduled");
});
