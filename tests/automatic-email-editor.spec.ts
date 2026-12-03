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

test.describe("Delay", () => {
  async function openDelay(page: Page) {
    await openNewEmail(page);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: /Then send/ }).click();
    await page.getByRole("option", { name: "After a delay" }).or(page.getByRole("menuitemradio", { name: "After a delay" })).click();
    const days = main.getByRole("textbox", { name: "How many days" });
    await expect(days).toHaveValue("30");
    await expect(page.getByText("Saved as a draft")).toBeVisible();
    return { main, days };
  }

  for (const typed of ["1.5", "-3"]) {
    test(`"${typed}" is shown as typed, not saved, and put back on leaving the field`, async ({ page }) => {
      const { main, days } = await openDelay(page);
      await days.click();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type(typed);
      await expect(days).toHaveValue(typed);
      await expect(main.getByText("Not saved")).toBeVisible();
      await expect(page.getByText("Saved as a draft")).toBeHidden();
      expect((await savedEmail(page)).days).toBe(typed);
      await days.blur();
      await expect(days).toHaveValue("30");
      await expect(page.getByText("Saved as a draft")).toBeVisible();
    });
  }

  test("pasted junk is put back too, and letters still can't be typed", async ({ page }) => {
    const { days } = await openDelay(page);
    await days.fill("12 days");
    await days.blur();
    await expect(days).toHaveValue("30");
    await days.fill("7");
    await days.click();
    await page.keyboard.press("End");
    await page.keyboard.type("x");
    await expect(days).toHaveValue("7");
    await days.fill("007");
    await days.blur();
    await expect(days).toHaveValue("7");
    await days.fill("");
    await days.blur();
    await expect(days).toHaveValue("30");
  });

  test("a delay over the limit says Not saved, never Saved, until it is shortened", async ({ page }) => {
    const { main, days } = await openDelay(page);
    await days.fill("9999");
    await days.blur();
    await expect(days).toHaveValue("9999");
    await expect(main.getByText("Not saved")).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.getByText("Saved as a draft")).toBeHidden();
    await main.getByRole("button", { name: "Retry" }).click();
    await expect(main.getByText("Not saved")).toBeVisible();
    await days.fill("365");
    await days.blur();
    await expect(page.getByText("Saved as a draft")).toBeVisible();
    await expect(main.getByText("Not saved")).toBeHidden();
  });
});
