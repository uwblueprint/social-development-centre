import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/*
 * A toast that arrives while a Sheet or Dialog is open stays reachable by assistive tech. On the showcase, the toast
 * buttons sit behind the open overlay, so the test presses them with a dispatched click (the overlay stays open).
 */

async function open(page: Page, trigger: string) {
  await page.goto("/components");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: trigger, exact: true }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

for (const overlay of [
  { kind: "Sheet", trigger: "View partner" },
  { kind: "Dialog", trigger: "Edit profile" },
]) {
  test(`an Undo toast shown while a ${overlay.kind} is open is not hidden from assistive tech`, async ({ page }) => {
    await open(page, overlay.trigger);
    const dialog = page.getByRole("dialog");
    await page.locator("button", { hasText: "Show toast with Undo" }).first().dispatchEvent("click");

    const toast = page.getByRole("region", { name: /^Notifications/ }).getByRole("listitem").filter({ hasText: "Deleted Jane Doe" });
    await expect(toast).toBeVisible();
    await expect(toast.getByRole("button", { name: "Undo" })).toBeVisible();
    expect(await toast.evaluate((el) => el.closest("[aria-hidden='true']") === null)).toBe(true);

    const results = await new AxeBuilder({ page }).withRules(["aria-hidden-focus"]).analyze();
    expect(results.violations).toEqual([]);

    await expect(dialog).toBeVisible();
    expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]"))).toBe(true);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]"))).toBe(true);
    await expect(page.getByRole("button", { name: overlay.trigger, exact: true })).toHaveCount(0);
    expect(await page.locator("button", { hasText: overlay.trigger }).first().evaluate((el) => el.closest("[aria-hidden='true']") !== null)).toBe(true);
  });
}

test("a toast already showing when a Sheet opens stays reachable too", async ({ page }) => {
  await page.goto("/components");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Show toast with Undo", exact: true }).first().click();
  await page.getByRole("button", { name: "View partner", exact: true }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const toast = page.getByRole("region", { name: /^Notifications/ }).getByRole("listitem").filter({ hasText: "Deleted Jane Doe" });
  await expect(toast.getByRole("button", { name: "Undo" })).toBeVisible();
});
