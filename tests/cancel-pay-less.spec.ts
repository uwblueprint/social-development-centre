import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/*
 * "Pay less instead" on the cancel page, on demo data (no Supabase keys: a Sustainer at $60 offered Supporter at $25;
 * `?demo=lowest` has no lower tier). PayPal's return page is /cancel/plan/<token>; `?demo=switched` there is back
 * with the change approved. Skipped on a server with a database, where the demo member doesn't exist.
 */

const TOKEN = "11111111-1111-4111-8111-111111111111";
const url = (query = "") => `/cancel/${TOKEN}${query}`;
const RETURN = "/cancel/plan/22222222-2222-4222-8222-222222222222";
const heading = (page: Page) => page.getByRole("heading", { level: 1 });

async function openOffer(page: Page) {
  await page.goto(url());
  await page.getByRole("radio", { name: "It's too expensive right now" }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto(url("?step=offer&reason=budget"));
  test.skip((await heading(page).innerText()) !== "Pay less instead", "needs a server without Supabase keys");
});

test("too expensive offers the next tier down beside the current plan", async ({ page }) => {
  await openOffer(page);
  await expect(heading(page)).toHaveText("Pay less instead");
  await expect(page.getByText("A lower tier starts at your next renewal on")).toContainText("April 15, 2027");
  await expect(page.getByRole("heading", { level: 3 })).toHaveText(["Sustainer", "Supporter"]);
  await expect(page.getByText("Current plan")).toHaveCount(1);
  await expect(page.getByText("$60 a year")).toBeVisible();
  await expect(page.getByText("$25 a year")).toBeVisible();
  await expect(page.getByRole("button", { name: "Keep membership" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to cancel" })).toBeVisible();
});

test("choosing the lower tier asks to confirm, and says PayPal comes next", async ({ page }) => {
  await openOffer(page);
  await page.getByRole("button", { name: "Continue with Supporter" }).click();
  await expect(heading(page)).toHaveText("Confirm your plan change");
  await expect(heading(page)).toBeFocused();
  await expect(page.getByText("You still have 20 days left on your Sustainer plan.")).toBeVisible();
  await expect(page.getByText("From April 15, 2027, your membership will be Supporter at $25 a year.")).toBeVisible();
  await expect(page.getByText("Next, PayPal will ask you to approve this change.")).toBeVisible();
  await expect(page).toHaveURL(/step=plan&reason=budget/);
});

test("a change that can't be started says so and leaves them on the step", async ({ page }) => {
  await openOffer(page);
  await page.getByRole("button", { name: "Continue with Supporter" }).click();
  await page.getByRole("button", { name: "Confirm plan change" }).click();
  await expect(page.getByText("Payments aren’t set up yet. Please try again later.", { exact: true })).toBeVisible();
  await expect(heading(page)).toHaveText("Confirm your plan change");
  await expect(page.getByRole("button", { name: "Confirm plan change" })).toBeEnabled();
});

test("back goes from confirm to the offer to the reasons, keeping the answer", async ({ page }) => {
  await openOffer(page);
  await page.getByRole("button", { name: "Continue with Supporter" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(heading(page)).toHaveText("Pay less instead");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(heading(page)).toHaveText("Before you go");
  await expect(page.getByRole("radio", { name: "It's too expensive right now" })).toBeChecked();
});

test("continuing with the current plan keeps the membership", async ({ page }) => {
  await openOffer(page);
  await page.getByRole("button", { name: "Continue with Sustainer" }).click();
  await expect(heading(page)).toHaveText("Your membership is kept active");
});

test("continue to cancel still reaches the confirmation, and back returns to the offer", async ({ page }) => {
  await openOffer(page);
  await page.getByRole("button", { name: "Continue to cancel" }).click();
  await expect(heading(page)).toHaveText("Cancel your membership?");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(heading(page)).toHaveText("Pay less instead");
});

test("the lowest tier has no offer: too expensive goes straight to the confirmation", async ({ page }) => {
  await page.goto(url("?demo=lowest"));
  await page.getByRole("radio", { name: "It's too expensive right now" }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(heading(page)).toHaveText("Cancel your membership?");
  for (const step of ["offer", "plan"]) {
    await page.goto(url(`?demo=lowest&step=${step}&reason=budget`));
    await expect(heading(page)).toHaveText("Before you go");
  }
});

test("other answers are unchanged: emails offers unsubscribing, no answer goes to the confirmation", async ({ page }) => {
  await page.goto(url());
  await page.getByRole("radio", { name: "I get too many emails" }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(heading(page)).toHaveText("Unsubscribe from emails instead?");
  await page.goto(url("?step=plan&reason=emails"));
  await expect(heading(page)).toHaveText("Before you go");
  await page.goto(url());
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(heading(page)).toHaveText("Cancel your membership?");
});

test("back from PayPal with the change approved: switched, with nothing to press", async ({ page }) => {
  await page.goto(`${RETURN}?demo=switched&subscription_id=I-1&ba_token=BA-1&token=T`);
  await expect(heading(page)).toHaveText("You've switched to Supporter");
  await expect(page.getByText("From April 15, 2027, you'll pay $25 a year.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
});

test("the cancel page itself never says switched, and always offers the lower tier again", async ({ page }) => {
  await page.goto(url("?step=switched&reason=budget"));
  await expect(heading(page)).toHaveText("Before you go");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(heading(page)).toHaveText("Pay less instead");
  await expect(page.getByRole("button", { name: "Continue to cancel" })).toBeVisible();
});

test("back from PayPal without an approved change: says so, and Go back returns to the offer", async ({ page }) => {
  await openOffer(page);
  await page.getByRole("button", { name: "Continue with Supporter" }).click();
  await page.evaluate(() => window.sessionStorage.setItem("sdc-cancel-page", window.location.pathname));
  await page.goto(RETURN);
  await expect(heading(page)).toHaveText("Pay less instead");
  await expect(page.getByText("PayPal hasn't confirmed your plan change.")).toBeVisible();
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(page).toHaveURL(new RegExp(`/cancel/${TOKEN}\\?step=offer&reason=budget`));
  await expect(heading(page)).toHaveText("Pay less instead");
  await expect(page.getByRole("button", { name: "Continue to cancel" })).toBeVisible();
});

test("PayPal's Cancel returns straight to the offer, even if PayPal shows the new plan", async ({ page }) => {
  await page.goto(url());
  await page.evaluate(() => window.sessionStorage.setItem("sdc-cancel-page", window.location.pathname));
  await page.goto(`${RETURN}?paypal=cancelled&demo=switched`);
  await expect(page).toHaveURL(new RegExp(`/cancel/${TOKEN}\\?step=offer&reason=budget`));
  await expect(heading(page)).toHaveText("Pay less instead");
  await expect(page.getByText("PayPal hasn't confirmed")).toHaveCount(0);
});

test("the return link in another browser: no switched claim after Cancel, and the way back is the email", async ({ page }) => {
  await page.goto(`${RETURN}?paypal=cancelled&demo=switched`);
  await expect(heading(page)).toHaveText("Pay less instead");
  await expect(page.getByText("PayPal hasn't confirmed your plan change.")).toBeVisible();
  await expect(page.getByText("Open Cancel membership from your latest SDC email.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Go back" })).toHaveCount(0);
  await page.goto("/cancel/plan/not-a-token");
  await expect(heading(page)).toHaveText("This link doesn’t work");
});

test("a remembered page that isn't a cancel page is never followed", async ({ page }) => {
  await page.goto(url());
  await page.evaluate(() => window.sessionStorage.setItem("sdc-cancel-page", "//evil.example/cancel"));
  await page.goto(`${RETURN}?paypal=cancelled`);
  await expect(heading(page)).toHaveText("Pay less instead");
  await expect(page.getByRole("button", { name: "Go back" })).toHaveCount(0);
});

for (const width of [1280, 360]) {
  test(`fits ${width}px and passes axe on the offer, confirm and switched steps`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const query of [url("?step=offer&reason=budget"), url("?step=plan&reason=budget"), RETURN, `${RETURN}?demo=switched`]) {
      await page.goto(query);
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(700);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), query).toBe(0);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`), query).toEqual([]);
    }
  });
}

test("the whole offer works from the keyboard", async ({ page }) => {
  await page.goto(url("?step=offer&reason=budget"));
  await page.waitForLoadState("networkidle");
  const focusOn = async (name: string) => {
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      if (await page.getByRole("button", { name, exact: true }).evaluate((el) => el === document.activeElement)) return;
    }
    throw new Error(`Tab never reached ${name}`);
  };
  await focusOn("Continue with Supporter");
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText("Confirm your plan change");
  await expect(heading(page)).toBeFocused();
  await focusOn("Confirm plan change");
  await focusOn("Back");
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText("Pay less instead");
  await focusOn("Continue with Sustainer");
  await page.keyboard.press("Space");
  await expect(heading(page)).toHaveText("Your membership is kept active");
});
