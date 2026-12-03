import { expect, test, type Page } from "@playwright/test";

/*
 * Add person and Edit person on People, on demo data (a keyless dev server: no .env.local): a field's error goes
 * when that field is edited, and the other fields' errors stay.
 */

const NO_FIRST_NAME = "Enter a first name";
const BAD_EMAIL = "Enter an email like name@example.com";
/* The browser lets this through as an email; the form doesn't (no dot after the @). */
const NOT_AN_EMAIL = "zed@tester";
const BAD_AMOUNT = "Enter an amount, for example 25";

async function openPeople(page: Page) {
  await page.goto("/admin/people");
  await expect(page.getByRole("heading", { level: 1, name: "People" })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

test("Add person: fixing a field clears its error and leaves the others", async ({ page }) => {
  await openPeople(page);
  await page.getByRole("button", { name: "Add person" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add person" });
  const submit = dialog.getByRole("button", { name: "Add person" });

  await dialog.getByLabel("First payment").fill("abc");
  await submit.click();
  await expect(dialog.getByText(NO_FIRST_NAME)).toBeVisible();
  await expect(dialog.getByText(BAD_EMAIL)).toBeVisible();
  await expect(dialog.getByText(BAD_AMOUNT)).toBeVisible();

  await dialog.getByLabel("Last name").fill("Tester");
  await expect(dialog.getByText(NO_FIRST_NAME)).toBeVisible();
  await expect(dialog.getByText(BAD_EMAIL)).toBeVisible();

  await dialog.getByLabel("First name").fill("Zed");
  await expect(dialog.getByText(NO_FIRST_NAME)).toBeHidden();
  await expect(dialog.getByLabel("First name")).not.toHaveAttribute("aria-invalid", "true");
  await expect(dialog.getByText(BAD_EMAIL)).toBeVisible();
  await expect(dialog.getByText(BAD_AMOUNT)).toBeVisible();

  await dialog.getByLabel("Email").fill(NOT_AN_EMAIL);
  await expect(dialog.getByText(BAD_EMAIL)).toBeHidden();
  await expect(dialog.getByText(BAD_AMOUNT)).toBeVisible();

  await dialog.getByLabel("First payment").fill("25");
  await expect(dialog.getByText(BAD_AMOUNT)).toBeHidden();

  // Still wrong when submitted again: the error comes back, for that field only.
  await submit.click();
  await expect(dialog.getByText(BAD_EMAIL)).toBeVisible();
  await expect(dialog.getByText(NO_FIRST_NAME)).toBeHidden();
  await dialog.getByLabel("Email").fill("zed.tester@example.org");
  await expect(dialog.getByText(BAD_EMAIL)).toBeHidden();
  await submit.click();
  await expect(dialog).toBeHidden();
});

test("Edit person: fixing a field clears its error and leaves the others", async ({ page }) => {
  await openPeople(page);
  await page.goto("/admin/people?person=m1");
  await page.getByRole("button", { name: "Edit person" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit person" });

  await dialog.getByLabel("First name").fill("");
  await dialog.getByLabel("Email").fill(NOT_AN_EMAIL);
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog.getByText(NO_FIRST_NAME)).toBeVisible();
  await expect(dialog.getByText(BAD_EMAIL)).toBeVisible();

  await dialog.getByLabel("Email").fill("dan@example.org");
  await expect(dialog.getByText(BAD_EMAIL)).toBeHidden();
  await expect(dialog.getByText(NO_FIRST_NAME)).toBeVisible();

  await dialog.getByLabel("First name").fill("Dan");
  await expect(dialog.getByText(NO_FIRST_NAME)).toBeHidden();
});
