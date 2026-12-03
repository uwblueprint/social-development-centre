import { expect, test } from "@playwright/test";

/* On demo data the join page keeps its demo tiers: the failed-load page is for real data only. */
test("the join page on demo data offers the demo tiers", async ({ page }) => {
  await page.goto("/join?step=details");
  await expect(page.getByRole("heading", { name: "Become an SDC member" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "We couldn’t load this page" })).toHaveCount(0);
  await page.getByRole("combobox", { name: /Membership tier/ }).click();
  await expect(page.getByRole("option", { name: "Supporter: $5 a year" })).toBeVisible();
});

test("the thank-you page without a payment goes to the join page", async ({ page }) => {
  await page.goto("/join/thank-you");
  await expect(page).toHaveURL(/\/join$/);
  await expect(page.getByRole("heading", { name: "Your community, your say" })).toBeVisible();
});
