import { expect, test, type Page } from "@playwright/test";

const DEMO_KEY = "sdc-design-automatic-emails";

async function openNewEmail(page: Page) {
  await page.goto("/admin/automatic-emails");
  await page.getByRole("button", { name: "New automatic email" }).first().click();
  await page.getByRole("main").getByRole("textbox", { name: "Title" }).fill("Zz editor test");
  await expect(page.getByText("Saved as a draft")).toBeVisible();
}

async function savedEmail(page: Page) {
  const list = await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key) ?? "[]") as { name: string; audience: unknown; days: string }[], DEMO_KEY);
  return list.find((e) => e.name === "Zz editor test")!;
}

test.describe("Join date condition", () => {
  for (const dismiss of ["Escape", "click away"] as const) {
    test(`opening it and leaving with ${dismiss} adds no condition`, async ({ page }) => {
      await openNewEmail(page);
      const main = page.getByRole("main");
      const before = (await savedEmail(page)).audience;

      await main.getByRole("button", { name: "Join date", exact: true }).click();
      await expect(page.getByRole("radiogroup", { name: "Join date rule" })).toBeVisible();
      await expect(main.getByRole("button", { name: /^Join date: Pick dates/ })).toBeVisible();
      if (dismiss === "Escape") await page.keyboard.press("Escape");
      else await main.getByRole("heading").first().click();

      await expect(page.getByRole("radiogroup", { name: "Join date rule" })).toBeHidden();
      await expect(main.getByRole("button", { name: /^Join date:/ })).toHaveCount(0);
      await expect(main.getByRole("button", { name: "Join date", exact: true })).toBeVisible();
      if (dismiss === "Escape") await expect(main.getByRole("button", { name: "Join date", exact: true })).toBeFocused();
      await page.waitForTimeout(1200);
      expect((await savedEmail(page)).audience).toEqual(before);
    });
  }

  test("switching to Before without picking a date adds no condition", async ({ page }) => {
    await openNewEmail(page);
    const main = page.getByRole("main");
    const before = (await savedEmail(page)).audience;
    await main.getByRole("button", { name: "Join date", exact: true }).click();
    await page.getByRole("radio", { name: "Before" }).click();
    await expect(page.getByRole("radio", { name: "Before" })).toBeChecked();
    await page.keyboard.press("Escape");
    await expect(main.getByRole("button", { name: /^Join date:/ })).toHaveCount(0);
    await page.waitForTimeout(1200);
    expect((await savedEmail(page)).audience).toEqual(before);
  });

  test("picking dates adds the condition, and one undo takes it away", async ({ page }) => {
    await openNewEmail(page);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Join date", exact: true }).click();
    const days = page.getByRole("grid", { name: "Join date" }).getByRole("gridcell");
    await days.filter({ hasText: /^10$/ }).first().click();
    await days.filter({ hasText: /^20$/ }).first().click();
    await page.keyboard.press("Escape");
    await expect(main.getByRole("button", { name: /^Join date: Between .* 10 and .* 20, \d{4}/ })).toBeVisible();
    await expect.poll(async () => (await savedEmail(page)).audience).toMatchObject({ rows: ["joined"], joined: { op: "between" } });

    await main.getByRole("combobox", { name: "Send to" }).focus();
    await page.keyboard.press("Control+z");
    await expect(main.getByRole("button", { name: /^Join date:/ })).toHaveCount(0);
    await expect.poll(async () => (await savedEmail(page)).audience).toMatchObject({ rows: [] });
  });
});
