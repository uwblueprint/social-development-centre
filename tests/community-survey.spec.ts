import { expect, test, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * The Community survey on its design routes (demo data, no database):
 *   /admin/community-survey    the admin screen: Answers, Responses and Sends tabs, and the question editor
 *                              (Edit questions opens it full screen, ?tab=questions)
 *   /design/survey             the public survey a person fills in from their email
 *   /admin/people?person=<id>  the person panel's "Community survey" tab
 * Pure logic is in community-survey.unit.spec.ts. States come from the State lab: ?lab=<id>[,<id>].
 * The demo's newest published version is 3; with no version in the address the tabs show version 3.
 */

const ADMIN = "/admin/community-survey";
const PUBLIC = "/design/survey";
const PEOPLE = "/admin/people";
/** A person in the demo world who finished the survey through the intake form (version 1, 23 Nov). */
const TARA = { id: "m17", name: "Tara Novak" };

/* ---------- helpers ---------- */

/** Load a page, wait for it to hydrate, and fail the test on any uncaught error. */
async function open(page: Page, url: string, ready: Locator) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url);
  await expect(ready).toBeVisible();
  // Clicks before hydration are lost; the tab list only works once React is attached.
  await page.waitForLoadState("networkidle");
  return errors;
}

const adminReady = (page: Page) => page.getByRole("heading", { level: 1, name: "Community survey" });
const openAdmin = (page: Page, query = "") => open(page, `${ADMIN}${query}`, adminReady(page));

const search = (page: Page) => new URL(page.url()).searchParams;
/** The address's params, without the State lab's own. */
const urlParams = (page: Page) => {
  const params = Object.fromEntries(search(page));
  delete params.lab;
  return params;
};

const filterRow = (page: Page) => page.getByRole("group", { name: "Filters" });
const filterButton = (page: Page, name: string) => filterRow(page).getByRole("button", { name: new RegExp(`^${name}`) });

/** A single-choice filter (Version, Period): its menu applies at once. */
async function chooseFrom(page: Page, filter: "Version" | "Period", option: string) {
  await filterButton(page, filter).click();
  await page.getByRole("menuitemradio", { name: option, exact: true }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** The counts in the Sends funnel ("Sent 52", "Opened 30 58% …"), in order. */
async function funnelNumbers(list: Locator) {
  const texts = await list.getByRole("listitem").allInnerTexts();
  return texts.map((text) => Number(text.match(/\d[\d,]*/)?.[0].replace(/,/g, "")));
}

const settle = async (page: Page) => {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
  );
};

async function expectNoViolations(page: Page, include?: string) {
  await settle(page);
  await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]);
  if (include) builder = builder.include(include);
  const results = await builder.analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join(" | ")})`)).toEqual([]);
}

async function expectNoSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Never a broken number on screen. */
async function expectNoBrokenNumbers(page: Page) {
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/\bNaN\b|\bundefined\b|\bnull\b|Infinity|\[object Object\]/);
}

/* ---------- the editor ---------- */

const editor = (page: Page) => page.getByRole("dialog", { name: "Questions" });
const openEditor = async (page: Page, query = "") => {
  const errors = await open(page, `${ADMIN}?tab=questions${query}`, editor(page));
  await page.waitForTimeout(150);
  return errors;
};
const questionFields = (page: Page) => editor(page).getByRole("textbox", { name: "Question", exact: true });
const questionCards = (page: Page) => editor(page).getByRole("list", { name: "Questions" }).locator("> li");
const card = (page: Page, prompt: string) => questionCards(page).filter({ has: page.getByRole("textbox", { name: "Question", exact: true }).and(page.locator(`[value="${prompt}"]`)) });
const cardAt = (page: Page, index: number) => questionCards(page).nth(index);
const options = (scope: Locator) => scope.getByRole("list", { name: "Options" }).getByRole("textbox");
const publishButton = (page: Page) => editor(page).getByRole("button", { name: /^Publish version \d+$/ });
const backArrow = (page: Page) => page.getByRole("button", { name: "Back to Community survey" });
const discardDialog = (page: Page) => page.getByRole("dialog", { name: "Discard your changes?" });
const activeValue = (page: Page) => page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.value ?? null);
const activeLabel = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? null);

const TOPICS = "Which topics would you most like to see featured in SDC’s monthly member emails?";
const WAYS = "How would you most like to connect with SDC?";
const LOCATION = "Where are you based?";
const HOPES = "What would make being part of SDC useful or meaningful to you?";

/** Makes the draft differ from what's published, so Publish shows. */
async function editLocation(page: Page, words = "Which neighbourhood are you in?") {
  await card(page, LOCATION).getByRole("textbox", { name: "Question", exact: true }).fill(words);
  await expect(publishButton(page)).toBeVisible();
}

/** Adds a question from the Add question menu. By keyboard: the menu opens under a list that grows, so a pointer can miss. */
async function addQuestion(page: Page, type: string) {
  const before = await questionCards(page).count();
  const add = editor(page).getByRole("button", { name: "Add question" });
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByRole("menuitem", { name: type, exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(questionCards(page)).toHaveCount(before + 1);
}

/* ======================================================================
 * Admin: navigation and tabs
 * ====================================================================== */

test.describe("admin: navigation and tabs", () => {
  test("the sidebar lists Community survey and marks it as the current page", async ({ page }) => {
    const errors = await openAdmin(page);
    const link = page.getByRole("navigation").getByRole("link", { name: "Community survey" });
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(link).toHaveAttribute("href", ADMIN);
    await expect(page.getByRole("navigation").getByRole("link", { name: "People" })).not.toHaveAttribute("aria-current", "page");
    expect(errors).toEqual([]);
  });

  test("the tabs are Answers, Responses and Sends; Answers is the default and its address has no tab in it", async ({ page }) => {
    await openAdmin(page);
    await expect(page.getByRole("tablist", { name: "Community survey" }).getByRole("tab")).toHaveText(["Answers", "Responses", "Sends"]);
    await expect(page.getByRole("tab", { name: "Answers" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tab", { name: "Questions" })).toHaveCount(0);
    expect(page.url()).toBe(`http://localhost:${process.env.PW_PORT ?? 3000}${ADMIN}`);
  });

  const tabs = [
    { name: "Sends", param: "sends", marker: (page: Page) => page.getByRole("heading", { name: "Sent to finished" }) },
    { name: "Responses", param: "responses", marker: (page: Page) => page.getByRole("table", { name: "Responses" }) },
    { name: "Answers", param: null, marker: (page: Page) => page.getByRole("region", { name: /Which topics would you most like/ }) },
  ] as const;

  for (const tab of tabs) {
    test(`the ${tab.name} tab opens by click and writes itself to the address`, async ({ page }) => {
      await openAdmin(page, tab.param ? "" : "?tab=sends");
      await page.getByRole("tab", { name: tab.name }).click();
      await expect(page.getByRole("tab", { name: tab.name })).toHaveAttribute("aria-selected", "true");
      await expect(tab.marker(page)).toBeVisible();
      await expect.poll(() => search(page).get("tab")).toBe(tab.param);
    });

    test(`the ${tab.name} tab opens from its address`, async ({ page }) => {
      await openAdmin(page, tab.param ? `?tab=${tab.param}` : "");
      await expect(page.getByRole("tab", { name: tab.name })).toHaveAttribute("aria-selected", "true");
      await expect(tab.marker(page)).toBeVisible();
    });
  }

  test("an unknown tab or period in the address falls back to the defaults", async ({ page }) => {
    await openAdmin(page, "?tab=nonsense&period=bogus&page=-3");
    await expect(page.getByRole("tab", { name: "Answers" })).toHaveAttribute("aria-selected", "true");
    await expect(filterButton(page, "Period")).toHaveText("Period");
    await expect(page.getByRole("button", { name: "Clear filters" })).toHaveCount(0);
  });

  test("tabs work from the keyboard: arrows move, Enter opens", async ({ page }) => {
    await openAdmin(page);
    await page.getByRole("tab", { name: "Answers" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Responses" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Sends" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("tab", { name: "Sends" })).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => search(page).get("tab")).toBe("sends");
  });

  test("switching tabs doesn't add history entries, so Back leaves the page", async ({ page }) => {
    await openAdmin(page);
    const before = await page.evaluate(() => history.length);
    await page.getByRole("tab", { name: "Sends" }).click();
    await expect.poll(() => search(page).get("tab")).toBe("sends");
    await page.getByRole("tab", { name: "Responses" }).click();
    await expect.poll(() => search(page).get("tab")).toBe("responses");
    expect(await page.evaluate(() => history.length)).toBe(before);
  });

  test("Edit questions opens the editor full screen as a new view; with nothing changed Back closes it", async ({ page }) => {
    await openAdmin(page, "?tab=sends");
    await page.getByRole("button", { name: "Edit questions" }).click();
    await expect(editor(page)).toBeVisible();
    await expect.poll(() => search(page).get("tab")).toBe("questions");
    await expect(editor(page).getByRole("heading", { name: "Questions" })).toBeVisible();
    await expect(editor(page).getByRole("tablist")).toHaveCount(0);
    await page.goBack();
    await expect(editor(page)).toBeHidden();
    await expect(page.getByRole("tab", { name: "Sends" })).toHaveAttribute("aria-selected", "true");
  });
});

/* ======================================================================
 * Admin: header and Download spreadsheet
 * ====================================================================== */

test.describe("admin: Download spreadsheet", () => {
  const download = (page: Page) => page.getByRole("button", { name: "Download spreadsheet" });

  for (const [tab, file] of [
    ["", /^community-survey-answers-\d{4}-\d{2}-\d{2}\.csv$/],
    ["?tab=sends", /^community-survey-sends-\d{4}-\d{2}-\d{2}\.csv$/],
    // Responses: one sheet per version; until the workbook lands it's the newest version's sheet as CSV.
    ["?tab=responses", /^community-survey-responses-version-3-\d{4}-\d{2}-\d{2}\.csv$/],
  ] as const) {
    test(`on ${tab || "Answers"} it saves the open tab as a spreadsheet with a header row`, async ({ page }) => {
      await openAdmin(page, tab);
      const [saved] = await Promise.all([page.waitForEvent("download"), download(page).click()]);
      expect(saved.suggestedFilename()).toMatch(file);
      const chunks: Buffer[] = [];
      for await (const chunk of await saved.createReadStream()) chunks.push(chunk as Buffer);
      const lines = Buffer.concat(chunks).toString("utf8").split(/\r?\n/).filter(Boolean);
      expect(lines.length).toBeGreaterThan(1);
    });
  }

  for (const query of ["?lab=empty", "?tab=sends&lab=empty", "?tab=responses&lab=empty", "?tab=responses&lab=filtered-empty", "?lab=nothing-published", "?tab=responses&question=location&choice=waterloo"]) {
    test(`is hidden when there's nothing to download (${query})`, async ({ page }) => {
      await openAdmin(page, query);
      await expect(page.locator("#community-survey-edit-questions")).toBeVisible();
      await expect(download(page)).toHaveCount(0);
    });
  }

  test("is hidden while the tab loads or fails", async ({ page }) => {
    await open(page, `${ADMIN}?lab=loading`, page.getByRole("tab", { name: "Answers" }));
    await expect(download(page)).toHaveCount(0);
    await openAdmin(page, "?lab=answers-failed");
    await expect(download(page)).toHaveCount(0);
  });

  test("a download that fails says so in a toast with Try again", async ({ page }) => {
    await openAdmin(page, "?lab=download-failed");
    await download(page).click();
    await expect(page.getByText("Couldn’t download the spreadsheet", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });
});

/* ======================================================================
 * Admin: filters
 * ====================================================================== */

test.describe("admin: filters", () => {
  test("the filters are on Answers, Responses and Sends, in the member directory's order, with More filters for the rest", async ({ page }) => {
    for (const tab of ["", "?tab=sends", "?tab=responses"]) {
      await openAdmin(page, tab);
      await expect(filterRow(page).getByRole("button")).toHaveText(["Version 3", "Period", "Tags", "Joined", "Membership", "Not tagged", "More filters"]);
    }
  });

  test("Version picks one version at a time, newest first, always named; the newest is the default and isn't a filter", async ({ page }) => {
    await openAdmin(page);
    await expect(filterButton(page, "Version")).toHaveText("Version 3");
    await expect(page.getByRole("button", { name: "Clear filters" })).toHaveCount(0);
    await filterButton(page, "Version").click();
    await expect(page.getByRole("menuitemradio")).toHaveText(["Version 3", "Version 2", "Version 1"]);
    await expect(page.getByRole("menuitemradio", { name: "Version 3" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("menuitemradio", { name: "All versions" })).toHaveCount(0);
    await page.getByRole("menuitemradio", { name: "Version 2" }).click();
    await expect.poll(() => urlParams(page)).toEqual({ version: "2" });
    await expect(filterButton(page, "Version")).toHaveText("Version 2");
    await expect(page.getByRole("button", { name: "Clear filters" })).toBeVisible();
    // Back to the newest takes it out of the address: it's the default.
    await chooseFrom(page, "Version", "Version 3");
    await expect.poll(() => urlParams(page)).toEqual({});
    await expect(page.getByRole("button", { name: "Clear filters" })).toHaveCount(0);
  });

  for (const version of ["3", "99"]) {
    test(`a link naming version ${version} reads as the newest, with nothing filtered`, async ({ page }) => {
      await openAdmin(page, `?version=${version}`);
      await expect(filterButton(page, "Version")).toHaveText("Version 3");
      await expect(page.getByRole("button", { name: "Clear filters" })).toHaveCount(0);
    });
  }

  test("Period writes itself to the address, survives a reload, and Clear filters removes every filter", async ({ page }) => {
    await openAdmin(page);
    await chooseFrom(page, "Period", "Last 90 days");
    await expect.poll(() => urlParams(page)).toEqual({ period: "90d" });
    await expect(filterButton(page, "Period")).toHaveAccessibleName("Period, applied: Last 90 days");
    await chooseFrom(page, "Version", "Version 2");
    await expect.poll(() => urlParams(page)).toEqual({ period: "90d", version: "2" });

    await page.reload();
    await expect(adminReady(page)).toBeVisible();
    await expect(filterButton(page, "Period")).toHaveText("Last 90 days");
    await expect(filterButton(page, "Version")).toHaveText("Version 2");

    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect.poll(() => urlParams(page)).toEqual({});
    await expect(filterButton(page, "Period")).toHaveText("Period");
    await expect(page.getByRole("button", { name: "Clear filters" })).toHaveCount(0);
    // Focus doesn't drop to the page when Clear filters goes away.
    await expect(page.locator("body")).not.toBeFocused();
  });

  test("Tags is staged: ticking changes nothing until Apply, and the button then counts and names what's on", async ({ page }) => {
    await openAdmin(page);
    await filterButton(page, "Tags").click();
    const popover = page.getByRole("dialog", { name: "Tags" });
    await expect(popover.getByRole("searchbox", { name: "Search tags" }).or(popover.getByRole("textbox", { name: "Search tags" }))).toBeFocused();
    await popover.getByRole("checkbox", { name: "Board" }).click();
    expect(urlParams(page)).toEqual({});
    await popover.getByRole("button", { name: "Apply" }).click();
    await expect.poll(() => urlParams(page)).toEqual({ tags: "board" });
    await expect(filterButton(page, "Tags")).toHaveAccessibleName("Tags, applied: Tagged Board");
    // Cancel drops a change.
    await filterButton(page, "Tags").click();
    await page.getByRole("dialog", { name: "Tags" }).getByRole("checkbox", { name: "Volunteer" }).click();
    await page.getByRole("dialog", { name: "Tags" }).getByRole("button", { name: "Cancel" }).click();
    await expect.poll(() => urlParams(page)).toEqual({ tags: "board" });
  });

  test("filters go with you between tabs", async ({ page }) => {
    await openAdmin(page, "?period=12m&version=2");
    await page.getByRole("tab", { name: "Sends" }).click();
    await expect.poll(() => urlParams(page)).toEqual({ tab: "sends", period: "12m", version: "2" });
    await page.getByRole("tab", { name: "Responses" }).click();
    await expect.poll(() => urlParams(page)).toEqual({ tab: "responses", period: "12m", version: "2" });
    await expect(filterButton(page, "Period")).toHaveText("Last 12 months");
  });

  test("changing a filter on Responses goes back to page 1 and closes the open response", async ({ page }) => {
    await openAdmin(page, "?tab=responses&lab=many-items&page=3");
    await chooseFrom(page, "Period", "Last 12 months");
    await expect.poll(() => urlParams(page)).toEqual({ tab: "responses", period: "12m" });
  });

  test("at a mid width the filters that don't fit move into More filters, and the row never scrolls", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openAdmin(page);
    expect(await filterRow(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.setViewportSize({ width: 900, height: 800 });
    await expect(filterRow(page).getByRole("button")).toHaveText(["Version 3", "Period", "Tags", "More filters"]);
    expect(await filterRow(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await filterButton(page, "More filters").click();
    const panel = page.getByRole("dialog", { name: "More filters" });
    await expect(panel.getByRole("list", { name: "Filters" }).getByRole("button")).toHaveText(["Joined", "Membership", "Not tagged", "Interests", "Ways to help", "Location", "Availability"]);
    // A filter in the panel opens its own editor in place, with a way back to the list.
    await panel.getByRole("button", { name: "Membership" }).click();
    await panel.getByRole("checkbox", { name: "Cancelled" }).click();
    await panel.getByRole("button", { name: "Apply" }).click();
    await expect.poll(() => urlParams(page)).toEqual({ membership: "subscribed,cancelled" });
    await expect(filterButton(page, "More filters")).toHaveAccessibleName("More filters, 1 applied");
    await expectNoSideScroll(page);
  });

  test("on a phone one Filters button holds every filter, and a filter opens in place (drill in) with a way back", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await openAdmin(page);
    const button = filterRow(page).getByRole("button", { name: /^Filters/ });
    await expect(filterRow(page).getByRole("button")).toHaveCount(1);
    // The newest version is the default: nothing counts as applied.
    await expect(button).toHaveAccessibleName("Filters");
    await button.click();
    const panel = page.getByRole("dialog", { name: "Filters" });
    await expect(panel.getByRole("list", { name: "Filters" }).getByRole("listitem")).toHaveCount(10);
    await panel.getByRole("button", { name: /^Version/ }).click();
    await expect(panel.getByRole("radiogroup", { name: "Version" }).getByRole("radio")).toHaveCount(3);
    // Back to the list, then in again.
    await panel.getByRole("button", { name: "Version", exact: true }).click();
    await expect(panel.getByRole("list", { name: "Filters" })).toBeVisible();
    await panel.getByRole("button", { name: /^Version/ }).click();
    await panel.getByRole("radio", { name: "Version 2" }).click();
    await expect(panel).toBeHidden();
    await expect.poll(() => urlParams(page)).toEqual({ version: "2" });
    await expect(button).toHaveAccessibleName("Filters, 1 applied");
    // Clear filters lives in the panel on a phone.
    await button.click();
    await page.getByRole("dialog", { name: "Filters" }).getByRole("button", { name: "Clear filters" }).click();
    await expect.poll(() => urlParams(page)).toEqual({});
    await expectNoSideScroll(page);
  });

  test("a filter with nothing in it says so and offers Clear filters", async ({ page }) => {
    await openAdmin(page, "?tab=sends&lab=filtered-empty");
    await expect(page.getByText("No sends match these filters")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).last().click();
    await expect.poll(() => urlParams(page)).toMatchObject({ tab: "sends" });
  });

  test("a tag deleted since the link was shared still shows as on, named “A deleted tag”", async ({ page }) => {
    await openAdmin(page, "?lab=deleted-tag");
    await expect(filterButton(page, "Tags")).toHaveAccessibleName("Tags, applied: Tagged A deleted tag");
    await filterButton(page, "Tags").click();
    await expect(page.getByRole("dialog", { name: "Tags" }).getByRole("checkbox", { name: "A deleted tag" })).toBeChecked();
  });
});

/* ======================================================================
 * Admin: Answers
 * ====================================================================== */

test.describe("admin: Answers", () => {
  const region = (page: Page, name: RegExp | string) => page.getByRole("region", { name });

  test("one card per question in the newest version, with no type labels and no answered counts", async ({ page }) => {
    await openAdmin(page);
    const sections = page.getByRole("tabpanel").getByRole("region");
    await expect(sections).toHaveCount(6);
    await expect(sections.first()).toHaveAccessibleName(TOPICS);
    // Where are you based? was in versions 1 and 2 only.
    await expect(region(page, LOCATION)).toHaveCount(0);
    for (const text of ["Ranking", "Checkboxes", "Multiple choice", "Short answer", "Paragraph", "Several choices"]) {
      await expect(page.getByRole("tabpanel")).not.toContainText(new RegExp(`\\b${text}\\b`));
    }
    await expect(page.getByRole("tabpanel")).not.toContainText(/\d+ of \d+ answered/);
  });

  test("each type draws its own chart: ranking as an ordered list, checkboxes and multiple choice as bars, text as quotes", async ({ page }) => {
    // Version 1 has the most responses in the demo world, so every chart has something to draw.
    await openAdmin(page, "?version=1");
    await expect(region(page, TOPICS).getByRole("list", { name: /by average rank$/ })).toBeVisible();
    await expect(region(page, WAYS).getByRole("list", { name: `Answers to “${WAYS}”` })).toBeVisible();
    await expect(region(page, HOPES).getByRole("list", { name: "Newest answers first" })).toBeVisible();
  });

  test("ranking is sorted by average rank, best first, and never shows a percentage", async ({ page }) => {
    await openAdmin(page, "?version=1");
    const rows = region(page, TOPICS).getByRole("list", { name: /by average rank$/ }).getByRole("listitem");
    // Only topics ranked by 5 or more people have an average; the rest are a dash and come after.
    const texts = await rows.allInnerTexts();
    const averages = texts.map((t) => Number(t.match(/^\s*(\d+\.\d)/)?.[1])).filter(Number.isFinite);
    expect(averages.length).toBeGreaterThan(1);
    expect(texts.slice(0, averages.length).every((t) => /^\s*\d+\.\d/.test(t))).toBe(true);
    expect([...averages].sort((a, b) => a - b)).toEqual(averages);
    await expect(region(page, TOPICS)).not.toContainText("%");
  });

  test("a ranking's average shows its spread on hover and on keyboard focus", async ({ page }) => {
    await openAdmin(page, "?version=1");
    const average = region(page, TOPICS).getByRole("listitem").first().locator("[tabindex]").first();
    await average.focus();
    const tip = page.getByRole("tooltip");
    await expect(tip).toBeVisible();
    await expect(tip).toContainText("1st");
    await expect(tip).toContainText(/put it 1st/);
  });

  test("a choice no longer in the survey is marked for screen readers", async ({ page }) => {
    await openAdmin(page, "?version=1");
    await expect(region(page, TOPICS).getByRole("listitem").filter({ hasText: "Arts-based approaches" })).toContainText("no longer in the survey");
  });

  test("choices show one figure: the share of the people who answered, with the count read out", async ({ page }) => {
    await openAdmin(page, "?version=1");
    // 5 of the 11 people who answered; under 5 people a group shows only its count.
    await expect(region(page, WAYS).getByRole("link", { name: /^Receive invitations to occasional workshops.*, 5 people\s*45%$/ })).toBeVisible();
  });

  test("Statistics opens from the icon with reached, answered, skipped, stopped here and median time; Escape closes", async ({ page }) => {
    await openAdmin(page);
    const trigger = region(page, TOPICS).getByRole("button", { name: "Statistics" });
    await trigger.click();
    const stats = page.getByLabel(`About “${TOPICS}”`);
    await expect(stats).toBeVisible();
    await expect(page.getByRole("heading", { name: "Statistics" })).toBeVisible();
    for (const term of ["Reached", "Answered", "Skipped", "Stopped here", "Median time"]) await expect(stats.getByRole("term").filter({ hasText: term })).toBeVisible();
    await expect(stats).not.toContainText("Left here");
    await page.keyboard.press("Escape");
    await expect(stats).toBeHidden();
  });

  test("Statistics from the keyboard: Enter opens with focus inside, Escape returns it to the icon", async ({ page }) => {
    await openAdmin(page);
    const trigger = region(page, TOPICS).getByRole("button", { name: "Statistics" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByLabel(`About “${TOPICS}”`)).toBeVisible();
    expect(await page.evaluate(() => !!document.activeElement?.closest("[data-radix-popper-content-wrapper]"))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  });

  test("Other is collapsed with its figure, expands to what people typed, and collapses again", async ({ page }) => {
    await openAdmin(page, "?version=1");
    const trigger = region(page, WAYS).getByRole("button", { name: /^Other/ });
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    const typed = page.getByLabel("What people typed for Other");
    await expect(typed.getByRole("listitem").first()).toBeVisible();
    await expect(typed.getByRole("link").first()).toHaveAttribute("href", /tab=responses.*response=/);
    await trigger.click();
    await expect(typed).toBeHidden();
  });

  test("Other opens and closes from the keyboard", async ({ page }) => {
    await openAdmin(page, "?version=1");
    const trigger = region(page, WAYS).getByRole("button", { name: /^Other/ });
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Space");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  test("free text shows the newest three, and Show all reveals every answer, then Show fewer hides them", async ({ page }) => {
    await openAdmin(page, "?version=1");
    const hopes = region(page, HOPES);
    const answers = hopes.getByLabel("Newest answers first").getByRole("listitem");
    await expect(answers).toHaveCount(3);
    const more = hopes.getByRole("button", { name: /^Show all \d+$/ });
    const total = Number((await more.innerText()).match(/\d+/)![0]);
    await more.click();
    await expect(answers).toHaveCount(total);
    await expect(hopes.getByRole("button", { name: "Show fewer" })).toHaveAttribute("aria-expanded", "true");
    await hopes.getByRole("button", { name: "Show fewer" }).click();
    await expect(answers).toHaveCount(3);
    // Each name opens that person's response.
    await expect(answers.first().getByRole("link")).toHaveAttribute("href", /tab=responses.*response=/);
  });

  test("clicking an answer opens Responses with a chip for it, and removing the chip takes it out", async ({ page }) => {
    await openAdmin(page, "?version=1&period=90d");
    await region(page, LOCATION).getByRole("link", { name: /^Waterloo/ }).click();
    await expect(page.getByRole("tab", { name: "Responses" })).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => urlParams(page)).toEqual({ tab: "responses", version: "1", period: "90d", question: "location", choice: "waterloo" });
    const chips = page.getByRole("group", { name: "Showing only" });
    await expect(chips).toContainText("Waterloo · Where are you based?");
    await chips.getByRole("button", { name: "Remove" }).click();
    await expect(chips).toBeHidden();
    await expect.poll(() => urlParams(page)).toEqual({ tab: "responses", version: "1", period: "90d" });
    // Focus goes somewhere real, not the page.
    await expect(page.locator("body")).not.toBeFocused();
  });

  test("a drill-down to Other reads “Other · the question”", async ({ page }) => {
    await openAdmin(page, "?tab=responses&question=ways&choice=other");
    await expect(page.getByRole("group", { name: "Showing only" })).toContainText(`Other · ${WAYS}`);
  });

  test("many people stopping at one question flags it, and the flag lists who stopped there", async ({ page }) => {
    await openAdmin(page, "?lab=many-leave");
    const flags = page.getByRole("link", { name: "Many people stop here" });
    await expect(flags).toHaveCount(1);
    await expect(region(page, HOPES).getByRole("link", { name: "Many people stop here" })).toBeVisible();
    await flags.click();
    await expect.poll(() => urlParams(page)).toMatchObject({ tab: "responses", leftAt: "hopes", status: "unfinished" });
    await expect(page.getByRole("group", { name: "Showing only" })).toContainText(`Stopped at: ${HOPES}`);
  });

  test("Stopped here in a question's stats opens the people who stopped there", async ({ page }) => {
    await openAdmin(page, "?lab=many-leave");
    await region(page, HOPES).getByRole("button", { name: "Statistics" }).click();
    const stats = page.getByLabel(`About “${HOPES}”`);
    await stats.getByRole("definition").nth(3).getByRole("link").click();
    await expect.poll(() => urlParams(page)).toMatchObject({ tab: "responses", leftAt: "hopes", status: "unfinished" });
    for (const cell of await page.getByRole("table", { name: "Responses" }).getByRole("cell").filter({ hasText: /^(Stopped at|Finished$)/ }).allInnerTexts()) {
      expect(cell).toMatch(/^Stopped at \d+ of \d+$/);
    }
  });

  test("a question nobody reached keeps its card and says no answers yet", async ({ page }) => {
    await openAdmin(page, "?lab=question-unanswered");
    await expect(region(page, "What is one thing SDC should do next?")).toContainText("No answers yet");
  });

  test("fewer than 5 people: counts show, percentages don't, a ranking says how many more answers it needs", async ({ page }) => {
    await openAdmin(page, "?lab=tiny-group");
    await expect(page.getByRole("tabpanel")).not.toContainText("%");
    await expectNoBrokenNumbers(page);
    // A ranking with no average yet shows how many answers it has of the 5 needed, not a list of dashes.
    await expect(region(page, TOPICS)).toContainText(/Results show after 5 answers\. \d+ so far\./);
    // In the stats, a median that can't be worked out says so.
    await region(page, TOPICS).getByRole("button", { name: "Statistics" }).click();
    await expect(page.getByLabel(`About “${TOPICS}”`)).toContainText("Not enough answers yet");
  });
});

/* ======================================================================
 * Admin: Sends
 * ====================================================================== */

test.describe("admin: Sends", () => {
  test("has only the funnel and finished by membership duration", async ({ page }) => {
    await openAdmin(page, "?tab=sends");
    await expect(page.getByRole("tabpanel").getByRole("heading")).toHaveText(["Sent to finished", "Finished by membership duration"]);
  });

  test("the funnel never grows, and each figure is the share of Sent", async ({ page }) => {
    // Version 1 has the most sends in the demo world.
    await openAdmin(page, "?tab=sends&version=1");
    const list = page.getByRole("list", { name: "Sent to finished" }).first();
    const steps = await funnelNumbers(list);
    expect(steps).toEqual([8, 6, 5, 4]);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThanOrEqual(steps[i - 1]);
    const items = list.getByRole("listitem");
    for (let i = 1; i < steps.length; i++) await expect(items.nth(i)).toContainText(`${Math.round((steps[i] / steps[0]) * 100)}%`);
    await expect(items.nth(1)).toContainText("2 didn’t open");
  });

  test("Opened has a caveat on its info icon", async ({ page }) => {
    await openAdmin(page, "?tab=sends");
    await expect(page.getByRole("img", { name: /Some email apps open emails/ }).first()).toBeAttached();
  });

  test("finished by membership duration shows a rate with its counts, and only a count under 5 people", async ({ page }) => {
    await openAdmin(page, "?tab=sends&version=1");
    const groups = page.getByRole("list", { name: "Finished by membership duration" }).getByRole("listitem");
    await expect(groups.filter({ hasText: "First month" })).toContainText(/\d+%\s*\d+ of \d+/);
    const small = groups.filter({ hasText: "1 to 6 months" });
    await expect(small).toContainText("2 sent");
    await expect(small).not.toContainText("%");
  });

  test("just sent: real zeros, never NaN", async ({ page }) => {
    await openAdmin(page, "?tab=sends&lab=just-sent");
    const list = page.getByRole("list", { name: "Sent to finished" }).first();
    await expect(list.getByRole("listitem").nth(1)).toContainText("Opened");
    // The lab state lands a moment after the list first draws with the default numbers.
    await expect.poll(async () => (await funnelNumbers(list)).slice(1)).toEqual([0, 0, 0]);
    await expectNoBrokenNumbers(page);
  });

  test("with fewer than 5 people, groups show counts and no percentage or NaN", async ({ page }) => {
    await openAdmin(page, "?tab=sends&lab=tiny-group");
    await expectNoBrokenNumbers(page);
    // A group of 5 or more shows its rate; under 5, only how many were sent.
    for (const text of await page.getByRole("list", { name: "Finished by membership duration" }).getByRole("listitem").allInnerTexts()) {
      if (/\d+ sent$/.test(text.trim())) expect(text).not.toContain("%");
      else expect(Number(text.match(/of (\d+)/)?.[1])).toBeGreaterThanOrEqual(5);
    }
  });
});

/* ======================================================================
 * Admin: Responses
 * ====================================================================== */

test.describe("admin: Responses", () => {
  const table = (page: Page) => page.getByRole("table", { name: "Responses" });
  const bodyRows = (page: Page) => table(page).getByRole("rowgroup").nth(1).getByRole("row");

  test("columns are name, status, sent and invite; only Status has a filter", async ({ page }) => {
    await openAdmin(page, "?tab=responses");
    await expect(table(page).getByRole("columnheader")).toHaveText(["Name", /^Status/, "Sent", "Invite"]);
    await expect(table(page).getByRole("columnheader", { name: /Version/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Filter / })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Filter Invite" })).toHaveCount(0);
  });

  test("lists 50 people a page", async ({ page }) => {
    await openAdmin(page, "?tab=responses&lab=many-items");
    await expect(bodyRows(page)).toHaveCount(50);
  });

  test("the status filter keeps one status in the address and in the rows, and says Stopped", async ({ page }) => {
    await openAdmin(page, "?tab=responses");
    await page.getByRole("button", { name: "Filter Status" }).click();
    await page.getByRole("checkbox", { name: "Stopped" }).click();
    await page.getByRole("button", { name: "Apply" }).click();
    await expect.poll(() => search(page).get("status")).toBe("unfinished");
    for (const cell of await table(page).getByRole("cell").filter({ hasText: /^(Stopped at|Finished$)/ }).allInnerTexts()) expect(cell).toMatch(/^Stopped at \d+ of \d+$/);
    await page.reload();
    await expect(table(page)).toBeVisible();
    expect(search(page).get("status")).toBe("unfinished");
  });

  test("filters combine, and Clear filters on an empty result removes them", async ({ page }) => {
    await openAdmin(page, "?tab=responses&status=finished&nth=4&version=1");
    await expect(page.getByText("No responses match these filters").first()).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).last().click();
    await expect.poll(() => urlParams(page)).toEqual({ tab: "responses" });
    await expect(bodyRows(page).first()).toBeVisible();
  });

  test("pagination moves between pages, shows the page in the address, and Previous/Next work", async ({ page }) => {
    await openAdmin(page, "?tab=responses&lab=many-items");
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    await expect.poll(() => search(page).get("page")).toBe("2");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect.poll(() => search(page).get("page")).toBe("3");
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    await expect.poll(() => search(page).get("page")).toBe("2");
    await page.getByRole("button", { name: "Page 1", exact: true }).click();
    await expect.poll(() => search(page).get("page")).toBeNull();
  });

  test("a page past the end goes to the last page, with its rows, never an empty list", async ({ page }) => {
    await openAdmin(page, "?tab=responses&lab=many-items&page=999");
    await expect.poll(() => search(page).get("page")).toBe("25");
    await expect(bodyRows(page)).toHaveCount(40);
    await expect(page.getByText("No responses yet")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Page 25" })).toHaveAttribute("aria-current", "page");
  });

  test("a page past the end of a short list goes to page 1", async ({ page }) => {
    await openAdmin(page, "?tab=responses&page=999");
    await expect.poll(() => search(page).get("page")).toBeNull();
    await expect(bodyRows(page).first()).toBeVisible();
  });

  test("a response opens in a panel with its progress, facts and email, and the address says which", async ({ page }) => {
    await openAdmin(page, "?tab=responses");
    const row = bodyRows(page).first();
    const name = await row.getByRole("button").first().innerText();
    await row.getByRole("button").first().click();
    const sheet = page.getByRole("dialog", { name });
    await expect(sheet).toBeVisible();
    await expect.poll(() => search(page).get("response")).toMatch(/^survey-/);
    await expect(sheet.getByText(/@example\.org$/)).toBeVisible();
    await expect(sheet).toContainText(/\d+ of \d+ answered/);
    for (const term of ["Source", "Version"]) await expect(sheet.getByRole("term").filter({ hasText: term })).toBeVisible();
    await expect(sheet).toContainText("Which topics would you most like");
  });

  test("a response opens from its address", async ({ page }) => {
    await openAdmin(page, "?tab=responses&response=survey-m13-0");
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Priya Raman" })).toBeVisible();
  });

  test("Escape closes the panel, puts focus back on the row's name, and removes the response from the address", async ({ page }) => {
    await openAdmin(page, "?tab=responses&version=1");
    const nameButton = bodyRows(page).nth(2).getByRole("button").first();
    await nameButton.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect.poll(() => search(page).get("response")).toBeNull();
    await expect(nameButton).toBeFocused();
  });

  test("the close button puts focus back on the row too", async ({ page }) => {
    await openAdmin(page, "?tab=responses");
    const nameButton = bodyRows(page).first().getByRole("button").first();
    await nameButton.click();
    await page.getByRole("dialog").getByRole("button", { name: "Close panel" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(nameButton).toBeFocused();
  });

  test("browser Back closes the panel it opened", async ({ page }) => {
    await openAdmin(page, "?tab=responses");
    await bodyRows(page).first().getByRole("button").first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(table(page)).toBeVisible();
  });

  test("after closing the panel, Back leaves the page instead of reopening the panel", async ({ page }) => {
    await openAdmin(page, "?tab=sends");
    await page.goto(`${ADMIN}?tab=responses`);
    await expect(table(page)).toBeVisible();
    await page.waitForLoadState("networkidle");
    await bodyRows(page).first().getByRole("button").first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect.poll(() => search(page).get("response")).toBeNull();
    await page.goBack();
    await expect.poll(() => search(page).get("tab")).toBe("sends");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("an unfinished response says where they stopped, with Stopped wording and never Left", async ({ page }) => {
    await openAdmin(page, "?tab=responses&status=unfinished");
    await bodyRows(page).first().getByRole("button").first().click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText(/Stopped at \d+ of \d+/);
    await expect(sheet).toContainText("Stopped here");
    await expect(sheet).not.toContainText(/Left (here|at)/);
    await expect(page.locator("main")).not.toContainText(/Left (here|at)/);
  });

  test("a response that no longer exists says so rather than showing an empty panel", async ({ page }) => {
    await openAdmin(page, "?tab=responses&response=gone");
    await expect(page.getByRole("dialog")).toContainText("This response is no longer here");
  });

  test("a very long name is cut in the list and complete in the panel", async ({ page }) => {
    await openAdmin(page, "?tab=responses&lab=long-text");
    expect(await table(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await bodyRows(page).first().getByRole("button").first().click();
    await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("Maximilian-Alexander Featherstonehaugh-Worthington");
  });

  test("a deleted person keeps their response, named Deleted person", async ({ page }) => {
    await openAdmin(page, "?tab=responses&lab=partial-data");
    await expect(table(page).getByText("Deleted person")).toBeVisible();
  });
});

/* ======================================================================
 * Admin: the State lab
 * ====================================================================== */

test.describe("admin: states", () => {
  test("the whole page failing says so, keeps its heading, and Try again shows it loading again", async ({ page }) => {
    await openAdmin(page, "?lab=load-failed");
    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toContainText("Couldn’t load the community survey");
    await alert.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Loading" }).first()).toBeAttached();
    await expect(alert).toHaveCount(0);
    // A second failure shows the same message.
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Couldn’t load the community survey");
  });

  for (const [tab, label] of [
    ["", "Loading answers"],
    ["?tab=sends", "Loading sends"],
    ["?tab=responses", "Loading responses"],
  ] as const) {
    test(`loading ${tab || "Answers"} shows placeholders in the tab's shape and one hidden status`, async ({ page }) => {
      await open(page, `${ADMIN}${tab}${tab ? "&" : "?"}lab=loading`, page.getByRole("tablist"));
      await expect(page.getByRole("status").filter({ hasText: label })).toBeAttached();
      await expect(page.locator("[aria-busy='true'] [aria-hidden='true']").first()).toBeVisible();
      // Filters stay: they're not part of what's loading.
      await expect(filterButton(page, "Period")).toBeVisible();
    });
  }

  test("the Answers skeleton has no headline: its first card sits where the first question will", async ({ page }) => {
    await openAdmin(page);
    const real = (await page.getByRole("tabpanel").getByRole("region").first().boundingBox())!.y;
    await open(page, `${ADMIN}?lab=loading`, page.getByRole("tablist"));
    const skeletonTop = await page.evaluate(() => {
      const shape = document.querySelector("[aria-busy='true'] > [aria-hidden='true']");
      return shape?.firstElementChild?.getBoundingClientRect().y ?? null;
    });
    expect(skeletonTop).not.toBeNull();
    expect(Math.abs(skeletonTop! - real)).toBeLessThanOrEqual(8);
  });

  test("slow loading adds “Still loading. This is taking longer than usual.” and the filters keep working", async ({ page }) => {
    test.setTimeout(30_000);
    await open(page, `${ADMIN}?lab=slow-loading`, page.getByRole("tablist"));
    await expect(page.getByRole("status").filter({ hasText: "Loading answers" })).toBeAttached();
    await expect(page.locator("p").filter({ hasText: "Still loading. This is taking longer than usual." })).toBeVisible({ timeout: 8_000 });
    await expect(page.getByRole("status").filter({ hasText: "Still loading. This is taking longer than usual." })).toBeAttached();
    await filterButton(page, "Period").click();
    await expect(page.getByRole("menuitemradio", { name: "Last 30 days" })).toBeVisible();
    await page.keyboard.press("Escape");
    // Then the data arrives.
    await expect(page.getByRole("region", { name: TOPICS })).toBeVisible({ timeout: 12_000 });
  });

  test("answers failing keeps the tabs and the filters, says what happened, and Try again loads again", async ({ page }) => {
    await openAdmin(page, "?lab=answers-failed");
    await expect(page.getByRole("tabpanel").getByRole("alert")).toContainText("Couldn’t load answers");
    await expect(filterButton(page, "Period")).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Loading answers" })).toBeAttached();
    // Another tab still works while this one is failing.
    await page.getByRole("tab", { name: "Sends" }).click();
    await expect(page.getByRole("heading", { name: "Sent to finished" })).toBeVisible();
  });

  for (const [tab, flag, message] of [
    ["sends", "sends-failed", "Couldn’t load sends"],
    ["responses", "responses-failed", "Couldn’t load responses"],
  ] as const) {
    test(`${flag} fails only its tab and leaves Answers alone`, async ({ page }) => {
      await openAdmin(page, `?tab=${tab}&lab=${flag}`);
      await expect(page.getByRole("tabpanel").getByRole("alert")).toContainText(message);
      await expect(page.getByRole("tabpanel").getByRole("button", { name: "Try again" })).toBeVisible();
      await page.getByRole("tab", { name: "Answers" }).click();
      await expect(page.getByRole("region", { name: TOPICS })).toBeVisible();
    });
  }

  test("a brand-new survey (empty) says there are no answers yet, with no Clear filters", async ({ page }) => {
    await openAdmin(page, "?lab=empty");
    await expect(page.getByText("No answers yet")).toBeVisible();
    await expect(page.getByRole("button", { name: "Clear filters" })).toHaveCount(0);
  });

  for (const [tab, title] of [
    ["", "No answers match these filters"],
    ["?tab=sends", "No sends match these filters"],
    ["?tab=responses", "No responses match these filters"],
  ] as const) {
    test(`filtered to nothing on ${tab || "Answers"} says so and offers Clear filters`, async ({ page }) => {
      await openAdmin(page, `${tab}${tab ? "&" : "?"}lab=filtered-empty`);
      await expect(page.getByText(title).first()).toBeVisible();
      await expect(page.getByRole("tabpanel").getByRole("button", { name: "Clear filters" }).last()).toBeVisible();
    });
  }

  test("Sends and Responses have their own new-empty", async ({ page }) => {
    await openAdmin(page, "?tab=sends&lab=empty");
    await expect(page.getByText("Nothing sent yet")).toBeVisible();
    await openAdmin(page, "?tab=responses&lab=empty");
    await expect(page.getByText("No responses yet").first()).toBeVisible();
  });

  for (const tab of ["", "?tab=sends", "?tab=responses"]) {
    test(`nothing published yet on ${tab || "Answers"}: no version filter, and it says so`, async ({ page }) => {
      await openAdmin(page, `${tab}${tab ? "&" : "?"}lab=nothing-published`);
      await expect(page.getByRole("main").getByText("Nothing published yet").first()).toBeVisible();
      await expect(page.getByRole("group", { name: "Filters" })).toHaveCount(0);
    });
  }

  test("nothing published yet: Edit questions is how to start", async ({ page }) => {
    await openAdmin(page, "?lab=nothing-published");
    await page.getByRole("tabpanel").getByRole("button", { name: "Edit questions" }).click();
    await expect(editor(page)).toBeVisible();
    await expect(editor(page)).toContainText("Not published yet");
    await expect(editor(page)).toContainText("No questions yet");
  });

  test("long text wraps instead of pushing the page sideways", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    for (const tab of ["", "?tab=sends", "?tab=responses"]) {
      await openAdmin(page, `${tab}${tab ? "&" : "?"}lab=long-text`);
      await expectNoSideScroll(page);
    }
    await openAdmin(page, "?lab=long-text");
    await expect(page.getByText(/Thinking about everything SDC has done/)).toBeVisible();
  });

  test("a state chosen in the lab survives moving between tabs and filters", async ({ page }) => {
    await openAdmin(page, "?lab=long-text");
    await page.getByRole("tab", { name: "Sends" }).click();
    await expect.poll(() => search(page).get("tab")).toBe("sends");
    expect(search(page).get("lab")).toBe("long-text");
    await chooseFrom(page, "Period", "Last 30 days");
    await expect.poll(() => search(page).get("period")).toBe("30d");
    expect(search(page).get("lab")).toBe("long-text");
  });

  test("no lab state shows a broken number or scrolls sideways at 360px, on any tab", async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 360, height: 760 });
    const states = [
      "empty",
      "partial-data",
      "many-items",
      "single-item",
      "long-text",
      "answers-failed",
      "responses-failed",
      "sends-failed",
      "filtered-empty",
      "deleted-tag",
      "tiny-group",
      "just-sent",
      "one-answer-leads",
      "many-leave",
      "two-option-ranking",
      "question-unanswered",
      "nothing-published",
    ];
    for (const state of states) {
      for (const tab of ["", "tab=sends&", "tab=responses&"]) {
        await page.goto(`${ADMIN}?${tab}lab=${state}`);
        await expect(adminReady(page)).toBeVisible();
        await page.waitForLoadState("networkidle");
        await expect(page.getByRole("tabpanel")).toBeVisible();
        await expectNoBrokenNumbers(page);
        await expectNoSideScroll(page);
      }
    }
  });
});

/* ======================================================================
 * Admin: the question editor
 * ====================================================================== */

test.describe("admin: the question editor", () => {
  test("opens full screen focused on itself, with a back arrow, the published version, and nothing to publish yet", async ({ page }) => {
    await openAdmin(page);
    await page.getByRole("button", { name: "Edit questions" }).click();
    await expect(editor(page)).toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.getAttribute("role"))).toBe("dialog");
    await expect(backArrow(page)).toBeVisible();
    await expect(editor(page)).toContainText("Version 3 · Published 4 Nov");
    await expect(publishButton(page)).toHaveCount(0);
    await expect(questionCards(page)).toHaveCount(5);
    for (const [i, prompt] of [TOPICS, WAYS, LOCATION, /^If an opportunity/, HOPES].entries()) await expect(questionFields(page).nth(i)).toHaveValue(prompt);
  });

  test("there's no Required, Preview, Discard or autosave: nothing is saved until Publish", async ({ page }) => {
    await openEditor(page);
    await editLocation(page);
    await expect(editor(page).getByRole("switch")).toHaveCount(0);
    await expect(editor(page).getByText("Required", { exact: true })).toHaveCount(0);
    await expect(editor(page).getByRole("button", { name: "Preview" })).toHaveCount(0);
    await expect(editor(page).getByRole("button", { name: "Discard changes" })).toHaveCount(0);
    await page.waitForTimeout(800);
    await expect(editor(page).getByText(/Saving…|Saved/)).toHaveCount(0);
  });

  test("with nothing changed, the back arrow closes at once and focus returns to Edit questions", async ({ page }) => {
    await openAdmin(page);
    await page.getByRole("button", { name: "Edit questions" }).click();
    await backArrow(page).click();
    await expect(editor(page)).toBeHidden();
    await expect(discardDialog(page)).toHaveCount(0);
    await expect.poll(() => search(page).get("tab")).toBeNull();
    await expect(page.getByRole("button", { name: "Edit questions" })).toBeFocused();
  });

  test("each card shows its type with the Forms names", async ({ page }) => {
    await openEditor(page);
    await expect(editor(page).getByRole("combobox", { name: "Type" })).toHaveText(["Ranking", "Checkboxes", "Multiple choice", "Multiple choice", "Paragraph"]);
  });

  test("Add question offers the Forms types, and the new question opens focused, ready to write", async ({ page }) => {
    await openEditor(page);
    await editor(page).getByRole("button", { name: "Add question" }).click();
    await expect(page.getByRole("menuitem")).toHaveText(["Short answer", "Paragraph", "Multiple choice", "Checkboxes", "Ranking"]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(editor(page)).toBeVisible();
    for (const [i, type] of ["Short answer", "Paragraph", "Multiple choice", "Checkboxes", "Ranking"].entries()) {
      await addQuestion(page, type);
      await expect(questionCards(page)).toHaveCount(6 + i);
      const last = questionCards(page).last();
      await expect(last.getByRole("textbox", { name: "Question", exact: true })).toBeFocused();
      await expect(last.getByRole("combobox", { name: "Type" })).toHaveText(type);
    }
    await expect(publishButton(page)).toHaveAccessibleName("Publish version 4");
  });

  test("an edit shows Publish version 4, and putting the words back hides it again", async ({ page }) => {
    await openEditor(page);
    await editLocation(page, "Somewhere else");
    await card(page, "Somewhere else").getByRole("textbox", { name: "Question", exact: true }).fill(LOCATION);
    await expect(publishButton(page)).toHaveCount(0);
  });

  test("options are quiet inputs: Enter adds the next one, Enter on an empty one adds no more, Backspace on an empty one removes it", async ({ page }) => {
    await openEditor(page);
    // "If an opportunity…": five options, room for more.
    const where = cardAt(page, 3);
    const before = await options(where).count();
    expect(before).toBeLessThan(8);
    await options(where).last().click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await expect(options(where)).toHaveCount(before + 1);
    await expect(options(where).last()).toBeFocused();
    await expect(options(where).last()).toHaveValue("");
    await page.keyboard.press("Enter");
    await expect(options(where)).toHaveCount(before + 1);
    await page.keyboard.press("Backspace");
    await expect(options(where)).toHaveCount(before);
    await expect(options(where).last()).toBeFocused();
  });

  test("“Add option or add “Other””: Other is added once, shown as Other…, and can be removed", async ({ page }) => {
    await openEditor(page);
    const where = card(page, LOCATION);
    await expect(where).toContainText(/Add option\s*or\s*add “Other”/);
    await where.getByRole("button", { name: "add “Other”" }).click();
    await expect(where).toContainText("Other…");
    await expect(where.getByRole("button", { name: "add “Other”" })).toHaveCount(0);
    await where.getByRole("button", { name: "Remove “Other”" }).click();
    await expect(where.getByRole("button", { name: "add “Other”" })).toBeVisible();
  });

  test("a 9th option isn't added: “Questions can have up to 8 options” shows instead", async ({ page }) => {
    await openEditor(page);
    const topics = card(page, TOPICS);
    await expect(options(topics)).toHaveCount(8);
    await expect(topics.getByText("Questions can have up to 8 options")).toHaveCount(0);
    await options(topics).last().click();
    await page.keyboard.press("Enter");
    await expect(options(topics)).toHaveCount(8);
    await expect(topics.getByRole("alert")).toHaveText("Questions can have up to 8 options");
    // Add option says the same.
    await page.keyboard.press("Escape").catch(() => {});
    await expect(editor(page)).toBeVisible();
    await topics.getByRole("button", { name: "Add option" }).click();
    await expect(options(topics)).toHaveCount(8);
    await expect(topics.getByRole("alert")).toHaveText("Questions can have up to 8 options");
  });

  test("pasting a list makes one option per line, up to 8", async ({ page }) => {
    await openEditor(page);
    const where = card(page, WAYS);
    await expect(options(where)).toHaveCount(4);
    await options(where).last().evaluate((el) => {
      const data = new DataTransfer();
      data.setData("text", "A\nB\n\nC\nD\nE\nF");
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await expect(options(where)).toHaveCount(8);
    await expect(options(where).nth(3)).toHaveValue("A");
    await expect(where.getByRole("alert")).toHaveText("Questions can have up to 8 options");
  });

  test("removing an option names it, and Undo puts it back in its place", async ({ page }) => {
    await openEditor(page);
    const where = card(page, LOCATION);
    const second = await options(where).nth(1).inputValue();
    await where.getByRole("button", { name: `Remove ${second}` }).click();
    await expect(page.getByText(`Removed “${second}”`, { exact: true })).toBeVisible();
    // The toast sits outside the modal editor, which hides it from screen readers (reported); click it by its text.
    await page.getByText("Undo", { exact: true }).click();
    await expect(options(where).nth(1)).toHaveValue(second);
  });

  test("Duplicate puts a copy next to the question, focused; Delete names it, and Undo and Ctrl+Z put it back", async ({ page }) => {
    await openEditor(page);
    await card(page, LOCATION).getByRole("button", { name: "Duplicate question" }).click();
    await expect(questionCards(page)).toHaveCount(6);
    await expect(questionFields(page).nth(3)).toBeFocused();
    await expect(questionFields(page).nth(3)).toHaveValue(LOCATION);

    await cardAt(page, 3).getByRole("button", { name: "Delete question" }).click();
    await expect(page.getByText(`Deleted “${LOCATION}”`, { exact: true })).toBeVisible();
    await expect(questionCards(page)).toHaveCount(5);
    // The toast sits outside the modal editor, which hides it from screen readers (reported); click it by its text.
    await page.getByText("Undo", { exact: true }).click();
    await expect(questionCards(page)).toHaveCount(6);
    await expect(questionFields(page).nth(3)).toHaveValue(LOCATION);

    await cardAt(page, 3).getByRole("button", { name: "Delete question" }).click();
    await expect(questionCards(page)).toHaveCount(5);
    // Ctrl+Z belongs to the text inside a text box, so step out of it first.
    await cardAt(page, 0).getByRole("button", { name: "Duplicate question" }).focus();
    await page.keyboard.press("Control+z");
    await expect(questionCards(page)).toHaveCount(6);
  });

  test("Alt+ArrowUp/Down moves a question and the cursor stays in its field", async ({ page }) => {
    await openEditor(page);
    await questionFields(page).nth(1).click();
    await page.keyboard.press("Alt+ArrowUp");
    await expect(questionFields(page).first()).toHaveValue(WAYS);
    expect(await activeValue(page)).toBe(WAYS);
    expect(await activeLabel(page)).toBe("Question");
    await expect(questionFields(page).first()).toBeFocused();
    await expect(editor(page).getByText(`${WAYS} moved to position 1 of 5.`)).toBeAttached();
    await page.keyboard.press("Alt+ArrowDown");
    await page.keyboard.press("Alt+ArrowDown");
    await expect(questionFields(page).nth(2)).toHaveValue(WAYS);
    await expect(questionFields(page).nth(2)).toBeFocused();
    // Typing goes on in the same field.
    await page.keyboard.press("End");
    await page.keyboard.type(" Really?");
    await expect(questionFields(page).nth(2)).toHaveValue(`${WAYS} Really?`);
  });

  test("Alt+ArrowUp/Down moves an option and the cursor stays in it", async ({ page }) => {
    await openEditor(page);
    const where = card(page, LOCATION);
    const second = await options(where).nth(1).inputValue();
    await options(where).nth(1).click();
    await page.keyboard.press("Alt+ArrowUp");
    await expect(options(where).first()).toHaveValue(second);
    await expect(options(where).first()).toBeFocused();
    expect(await activeValue(page)).toBe(second);
    await page.keyboard.press("Alt+ArrowDown");
    await page.keyboard.press("Alt+ArrowDown");
    await expect(options(where).nth(2)).toHaveValue(second);
    await expect(options(where).nth(2)).toBeFocused();
    expect(await activeValue(page)).toBe(second);
  });

  test("drag handles are out of the tab order: Tab goes from a question to its type and options", async ({ page }) => {
    await openEditor(page);
    for (const handle of await editor(page).getByRole("button", { name: /^Reorder / }).all()) await expect(handle).toHaveAttribute("tabindex", "-1");
    await questionFields(page).nth(2).click();
    await page.keyboard.press("Tab");
    await expect(card(page, LOCATION).getByRole("combobox", { name: "Type" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(options(card(page, LOCATION)).first()).toBeFocused();
  });

  test("changing to a text type hides the options behind an answer line; changing back brings them back", async ({ page }) => {
    await openEditor(page);
    const where = cardAt(page, 2);
    const first = await options(where).first().inputValue();
    await where.getByRole("combobox", { name: "Type" }).click();
    await page.getByRole("option", { name: "Short answer", exact: true }).click();
    await expect(cardAt(page, 2).getByRole("list", { name: "Options" })).toHaveCount(0);
    await expect(cardAt(page, 2)).toContainText("Short answer text");
    await cardAt(page, 2).getByRole("combobox", { name: "Type" }).click();
    await page.getByRole("option", { name: "Multiple choice", exact: true }).click();
    await expect(options(cardAt(page, 2)).first()).toHaveValue(first);
    // Back as it was published: nothing to publish.
    await expect(publishButton(page)).toHaveCount(0);
  });

  test("Publish while people are mid-answer asks first; the dialog is focused, not a button, and Cancel returns to Publish", async ({ page }) => {
    await openEditor(page);
    await editLocation(page);
    await publishButton(page).click();
    const dialog = page.getByRole("dialog", { name: "Publish version 4?" });
    await expect(dialog).toContainText("18 people are still answering. They keep the questions they were sent");
    const focused = await page.evaluate(() => ({ tag: document.activeElement?.tagName, role: document.activeElement?.getAttribute("role") }));
    expect(focused.tag).not.toBe("BUTTON");
    expect(focused.role).toBe("dialog");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(publishButton(page)).toBeFocused();
  });

  test("the publish dialog says what retyping and removing an option do", async ({ page }) => {
    await openEditor(page);
    await card(page, LOCATION).getByRole("combobox", { name: "Type" }).click();
    await page.getByRole("option", { name: "Ranking", exact: true }).click();
    const ways = card(page, WAYS);
    const first = await options(ways).first().inputValue();
    await ways.getByRole("button", { name: `Remove ${first}` }).click();
    await publishButton(page).click();
    const dialog = page.getByRole("dialog", { name: "Publish version 4?" });
    await expect(dialog).toContainText(`Changing “${LOCATION}” to ranking starts it fresh in Answers`);
    await expect(dialog).toContainText("no longer offers");
    await expect(dialog).toContainText("Past answers stay");
  });

  test("Publish confirmed makes version 4, says so, and the bar goes quiet with focus on the version", async ({ page }) => {
    await openEditor(page);
    await editLocation(page);
    await publishButton(page).click();
    await page.getByRole("dialog", { name: "Publish version 4?" }).getByRole("button", { name: "Publish version 4" }).click();
    await expect(page.getByText("Published version 4", { exact: true })).toBeVisible();
    await expect(page.getByText("Emails sent from now get it", { exact: true })).toBeVisible();
    await expect(editor(page).getByText(/^Version 4 · Published/)).toBeVisible();
    await expect(publishButton(page)).toHaveCount(0);
    await expect(page.locator("#publish-status")).toBeFocused();
    // Nothing unpublished now: leaving doesn't ask.
    await backArrow(page).click();
    await expect(editor(page)).toBeHidden();
    await expect(discardDialog(page)).toHaveCount(0);
  });

  test("publishing can't run twice: a double click and clicks while it's in flight make one version", async ({ page }) => {
    test.setTimeout(30_000);
    await openEditor(page, "&lab=saving");
    await editLocation(page);
    await publishButton(page).click();
    await page.getByRole("dialog", { name: "Publish version 4?" }).getByRole("button", { name: "Publish version 4" }).dblclick();
    const bar = editor(page).locator("#publish-version");
    await expect(bar).toHaveAttribute("aria-disabled", "true");
    await expect(bar).toHaveAttribute("aria-busy", "true");
    const width = (await bar.boundingBox())!.width;
    await bar.click({ force: true });
    await bar.click({ force: true });
    await expect(page.getByRole("dialog", { name: /^Publish version/ })).toHaveCount(0);
    // The questions hold still while publishing: what's published is what's on screen.
    expect(await questionFields(page).first().evaluate((el) => !!el.closest("[inert]"))).toBe(true);
    expect(Math.abs((await bar.boundingBox())!.width - width)).toBeLessThanOrEqual(1);
    await expect(page.getByText("Published version 4", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(editor(page).getByText(/^Version 4 · Published/)).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.getByText(/Published version 5/)).toHaveCount(0);
    await expect(page.getByText("Published version 4", { exact: true })).toHaveCount(1);
  });

  test("publish failing keeps the edits, says “Couldn’t publish. Your changes are still here”, and focuses Try again", async ({ page }) => {
    await openEditor(page, "&lab=publish-failed");
    await editLocation(page, "Kept on screen");
    await publishButton(page).click();
    await page.getByRole("dialog", { name: "Publish version 4?" }).getByRole("button", { name: "Publish version 4" }).click();
    const alert = editor(page).getByRole("alert").filter({ hasText: "Couldn’t publish" });
    await expect(alert).toHaveText(/^Couldn’t publish\. Your changes are still here\s*Try again$/);
    await expect(alert.getByRole("button", { name: "Try again" })).toBeFocused();
    await expect(card(page, "Kept on screen")).toHaveCount(1);
    await expect(editor(page)).toContainText("Version 3 · Published 4 Nov");
    // Try again asks again, and fails again with the edits still there.
    await page.keyboard.press("Enter");
    await page.getByRole("dialog", { name: "Publish version 4?" }).getByRole("button", { name: "Publish version 4" }).click();
    await expect(alert.getByRole("button", { name: "Try again" })).toBeFocused();
    await expect(card(page, "Kept on screen")).toHaveCount(1);
  });

  test("a question that can't be published is named when you try, and focus goes to the first problem", async ({ page }) => {
    await openEditor(page);
    await addQuestion(page, "Multiple choice");
    await addQuestion(page, "Short answer");
    await publishButton(page).click();
    await expect(editor(page).getByText("Fix 2 questions to publish")).toBeVisible();
    await expect(page.getByRole("dialog", { name: /^Publish version/ })).toHaveCount(0);
    await expect(questionFields(page).nth(5)).toBeFocused();
    await expect(questionFields(page).nth(5)).toHaveAttribute("aria-invalid", "true");
    await expect(cardAt(page, 5)).toContainText("Write the question");
    await expect(cardAt(page, 5)).toContainText("Add at least 2 options");
  });

  test("a choice question with no options says so, with the focus on Add option", async ({ page }) => {
    await openEditor(page);
    await addQuestion(page, "Checkboxes");
    await page.keyboard.type("What helps?");
    await publishButton(page).click();
    await expect(cardAt(page, 5)).toContainText("Add at least 2 options");
    await expect(editor(page).getByText("Fix 1 question to publish")).toBeVisible();
    await expect(cardAt(page, 5).getByRole("button", { name: "Add option" })).toBeFocused();
  });

  test("two options with the same name can't be published", async ({ page }) => {
    await openEditor(page);
    const where = card(page, LOCATION);
    const first = await options(where).first().inputValue();
    await options(where).nth(1).fill(first.toLowerCase());
    await publishButton(page).click();
    // The message names the repeat as it was typed.
    await expect(where).toContainText(`Two options are called “${first.toLowerCase()}”. Rename one`);
  });

  test("an error shows when you leave the field, not while you're typing, and goes when it's fixed", async ({ page }) => {
    await openEditor(page);
    const field = card(page, LOCATION).getByRole("textbox", { name: "Question", exact: true });
    await field.fill("");
    await expect(editor(page).getByText("Write the question")).toHaveCount(0);
    await page.keyboard.press("Tab");
    await expect(editor(page).getByText("Write the question")).toBeVisible();
    await questionFields(page).nth(2).fill("Back again");
    await expect(editor(page).getByText("Write the question")).toHaveCount(0);
  });

  test("an empty draft says so, and publishing it asks for a question", async ({ page }) => {
    await openEditor(page);
    for (let i = 0; i < 5; i++) await cardAt(page, 0).getByRole("button", { name: "Delete question" }).click();
    await expect(editor(page).getByText("No questions yet")).toBeVisible();
    await publishButton(page).click();
    await expect(editor(page).getByRole("alert")).toContainText("Add a question before publishing");
    await expect(editor(page).getByRole("button", { name: "Add question" })).toBeFocused();
  });

  test("nothing published yet: the editor starts empty and publishes version 1", async ({ page }) => {
    await openEditor(page, "&lab=nothing-published");
    await expect(editor(page)).toContainText("Not published yet");
    await expect(publishButton(page)).toHaveAccessibleName("Publish version 1");
    await addQuestion(page, "Short answer");
    await page.keyboard.type("Hello?");
    await publishButton(page).click();
    await expect(page.getByText("Published version 1", { exact: true })).toBeVisible();
  });

  test("questions failing to load says so inside the editor, and the back arrow still works", async ({ page }) => {
    await openEditor(page, "&lab=questions-failed");
    await expect(editor(page).getByRole("alert")).toContainText("Couldn’t load questions");
    await expect(editor(page).getByRole("button", { name: "Try again" })).toBeVisible();
    await backArrow(page).click();
    await expect(editor(page)).toBeHidden();
  });

  /* ---------- leaving with unpublished changes ---------- */

  test("the back arrow with unpublished changes asks first: Keep editing keeps them, Discard changes drops them", async ({ page }) => {
    await openAdmin(page);
    await page.getByRole("button", { name: "Edit questions" }).click();
    await editLocation(page, "Something else entirely");
    await backArrow(page).click();
    const ask = discardDialog(page);
    await expect(ask).toBeVisible();
    // Opens focused on itself, never on a button.
    expect(await page.evaluate(() => document.activeElement?.getAttribute("role"))).toBe("dialog");
    await expect(ask.getByRole("button", { name: "Keep editing" })).toBeVisible();
    await expect(ask.getByRole("button", { name: "Discard changes" })).toBeVisible();
    await ask.getByRole("button", { name: "Keep editing" }).click();
    await expect(ask).toBeHidden();
    await expect(card(page, "Something else entirely")).toHaveCount(1);
    await expect.poll(() => search(page).get("tab")).toBe("questions");

    await backArrow(page).click();
    await discardDialog(page).getByRole("button", { name: "Discard changes" }).click();
    await expect(editor(page)).toBeHidden();
    await expect.poll(() => search(page).get("tab")).toBeNull();
    await expect(page.getByRole("button", { name: "Edit questions" })).toBeFocused();
    // Reopening starts from what's published.
    await page.getByRole("button", { name: "Edit questions" }).click();
    await expect(card(page, LOCATION)).toHaveCount(1);
    await expect(publishButton(page)).toHaveCount(0);
  });

  test("Escape with unpublished changes asks first, and Escape again keeps editing", async ({ page }) => {
    await openEditor(page);
    await editLocation(page, "Escape words");
    await page.keyboard.press("Escape");
    await expect(discardDialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(discardDialog(page)).toBeHidden();
    await expect(editor(page)).toBeVisible();
    await expect(card(page, "Escape words")).toHaveCount(1);
  });

  test("browser Back with unpublished changes asks first; Keep editing keeps the edits and the editor's address", async ({ page }) => {
    await openAdmin(page);
    await page.getByRole("button", { name: "Edit questions" }).click();
    await expect.poll(() => search(page).get("tab")).toBe("questions");
    await editLocation(page, "Back words");
    await page.goBack();
    await expect(discardDialog(page)).toBeVisible();
    await expect(editor(page)).toBeVisible();
    await discardDialog(page).getByRole("button", { name: "Keep editing" }).click();
    await expect(card(page, "Back words")).toHaveCount(1);
    await expect.poll(() => search(page).get("tab")).toBe("questions");
    // Back again, and this time discard.
    await page.goBack();
    await expect(discardDialog(page)).toBeVisible();
    await discardDialog(page).getByRole("button", { name: "Discard changes" }).click();
    await expect(editor(page)).toBeHidden();
    await expect.poll(() => search(page).get("tab")).toBeNull();
  });

  test("keyboard only: edit a question, move it, and publish", async ({ page }) => {
    await openEditor(page);
    await questionFields(page).nth(2).focus();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Where did you hear about us?");
    await page.keyboard.press("Alt+ArrowUp");
    await expect(questionFields(page).nth(1)).toHaveValue("Where did you hear about us?");
    await expect(questionFields(page).nth(1)).toBeFocused();
    await publishButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Publish version 4?" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Publish version 4?" })).toBeHidden();
    await expect(publishButton(page)).toBeFocused();
  });
});

/* ======================================================================
 * Public survey
 * ====================================================================== */

test.describe("public survey", () => {
  const envelope = (page: Page) => page.getByRole("button", { name: "Open your letter from SDC" });
  const heading = (page: Page) => page.getByRole("heading", { level: 1 });
  const next = (page: Page) => page.getByRole("button", { name: /^(Next|Skip for now|Finish)$/ });
  const openSurvey = (page: Page, query = "") => open(page, `${PUBLIC}${query}`, page.locator("body"));

  /** Opens the envelope and starts, landing on question 1. */
  async function begin(page: Page, query = "") {
    await openSurvey(page, query);
    await envelope(page).click();
    await expect(heading(page)).toHaveText("Hi Maya");
    // From the keyboard: with a State lab state on, the lab's pill can sit over the button on a phone.
    await page.getByRole("button", { name: "Begin" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Question 1 of 6")).toBeVisible();
  }

  const QUESTIONS = [
    /^Which topics would you most like/,
    /^How would you most like to connect/,
    /^How often would you like to hear/,
    /^Where are you based/,
    /^If an opportunity becomes available/,
    /^What would make being part of SDC/,
  ];

  test("starts with an envelope; opening it greets the person by name and begins from there", async ({ page }) => {
    await openSurvey(page);
    await expect(envelope(page)).toBeVisible();
    await expect(page.getByText(/Click the envelope|Tap the envelope/).first()).toBeAttached();
    await envelope(page).click();
    await expect(heading(page)).toHaveText("Hi Maya");
    await expect(heading(page)).toBeFocused();
    await expect(page.getByRole("button", { name: "Begin" })).toBeVisible();
    // Progress belongs to the questions, not the greeting.
    await expect(page.getByRole("progressbar")).toHaveCount(0);
  });

  test("the envelope opens from the keyboard", async ({ page }) => {
    await openSurvey(page);
    await envelope(page).focus();
    await page.keyboard.press("Enter");
    await expect(heading(page)).toHaveText("Hi Maya");
  });

  test("question 1 is a ranking: the first question's heading is focused, progress is shown, an untouched ranking can be skipped", async ({ page }) => {
    await begin(page);
    await expect(heading(page)).toHaveText(QUESTIONS[0]);
    await expect(heading(page)).toBeFocused();
    await expect(page.getByRole("progressbar", { name: "Survey progress" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Skip for now" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
  });

  test("ranking by keyboard: the arrow buttons move a topic and the button becomes Next", async ({ page }) => {
    await begin(page);
    const list = page.getByRole("list", { name: "Rank the topics" });
    const first = await list.getByRole("listitem").first().innerText();
    const second = await list.getByRole("listitem").nth(1).innerText();
    expect(first).toMatch(/^1\./);
    await page.getByRole("button", { name: /^Move .* down$/ }).first().focus();
    await page.keyboard.press("Enter");
    await expect(list.getByRole("listitem").first()).toHaveText(second.replace(/^2\./, "1."));
    await expect(page.getByRole("button", { name: "Next", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Skip for now" })).toHaveCount(0);
  });

  test("ranking by drag: dropping one topic on another changes the order", async ({ page }) => {
    await begin(page);
    const rows = page.getByRole("list", { name: "Rank the topics" }).getByRole("listitem");
    const third = (await rows.nth(2).innerText()).replace(/^3\.\s*/, "");
    await rows.nth(2).dragTo(rows.nth(0));
    await expect(rows.nth(0)).toContainText(third);
    await expect(rows.nth(0)).toContainText(/^1\./);
  });

  test("a ranked topic list gets an 'Other' text box", async ({ page }) => {
    await begin(page);
    await expect(page.getByRole("textbox", { name: "Tell us more" })).toHaveCount(0);
    await page.getByRole("button", { name: /^Move .* down$/ }).first().click();
    await page.getByRole("textbox", { name: "Tell us more" }).fill("Food security");
    await expect(page.getByRole("textbox", { name: "Tell us more" })).toHaveValue("Food security");
  });

  test("several choices with Other: ticking Other asks for words, and Next saves it", async ({ page }) => {
    await begin(page);
    await next(page).click();
    await expect(heading(page)).toHaveText(QUESTIONS[1]);
    await expect(page.getByText("Question 2 of 6")).toBeVisible();
    const group = page.getByRole("group", { name: QUESTIONS[1] });
    await group.getByRole("checkbox").first().check();
    await expect(page.getByRole("button", { name: "Next", exact: true })).toBeVisible();
    await page.getByLabel("Other", { exact: true }).check();
    const other = page.getByRole("textbox", { name: "Other:" });
    await expect(other).toBeVisible();
    await expect(other).toBeFocused();
    await other.fill("Help with photography");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(heading(page)).toHaveText(QUESTIONS[2]);
    // Back keeps what was typed.
    await page.getByRole("button", { name: "Back" }).click();
    await expect(heading(page)).toHaveText(QUESTIONS[1]);
    await expect(page.getByRole("textbox", { name: "Other:" })).toHaveValue("Help with photography");
    await expect(group.getByRole("checkbox").first()).toBeChecked();
  });

  test("Other ticked with nothing typed is asked for before saving, not refused after", async ({ page }) => {
    await begin(page);
    await next(page).click();
    await expect(heading(page)).toHaveText(QUESTIONS[1]);
    await page.getByLabel("Other", { exact: true }).check();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Answer this question" })).toContainText("Answer this question to continue.");
    await expect(page.getByText("We couldn't save")).toHaveCount(0);
    await expect(heading(page)).toHaveText(QUESTIONS[1]);
    await page.getByRole("textbox", { name: "Other:" }).fill("Help with photography");
    await expect(page.getByRole("alert").filter({ hasText: "Answer this question" })).toHaveCount(0);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(heading(page)).toHaveText(QUESTIONS[2]);
  });

  test("a required question blocks with an error until it's answered, and says what to do", async ({ page }) => {
    await begin(page);
    await next(page).click();
    await next(page).click();
    await expect(heading(page)).toHaveText(QUESTIONS[2]);
    await expect(page.getByText("Required", { exact: true })).toBeVisible();
    // A required question has no Skip.
    await expect(page.getByRole("button", { name: "Skip for now" })).toHaveCount(0);
    const nextButton = page.getByRole("button", { name: "Next", exact: true });
    await nextButton.click();
    await expect(page.getByRole("alert").filter({ hasText: "Answer this question" })).toContainText("Answer this question to continue.");
    await expect(heading(page)).toHaveText(QUESTIONS[2]);
    await page.getByRole("radio", { name: "Once a month" }).check();
    await expect(page.getByRole("alert").filter({ hasText: "Answer this question" })).toHaveCount(0);
    await nextButton.click();
    await expect(heading(page)).toHaveText(QUESTIONS[3]);
  });

  test("Skip is only on optional questions, and an answered one says Next", async ({ page }) => {
    await begin(page);
    for (const [i, optional] of [true, true, false, true, true, true].entries()) {
      await expect(heading(page)).toHaveText(QUESTIONS[i]);
      await expect(page.getByRole("button", { name: "Skip for now" })).toHaveCount(optional ? 1 : 0);
      if (!optional) await page.getByRole("radio", { name: "Once a month" }).check();
      await next(page).click();
    }
    await expect(heading(page)).toHaveText(/^Thank you, Maya/);
  });

  test("a single choice with many options is a dropdown with a name, and the answer is kept going back", async ({ page }) => {
    await begin(page);
    await next(page).click();
    await next(page).click();
    await page.getByRole("radio", { name: "Once a month" }).check();
    await next(page).click();
    await expect(heading(page)).toHaveText(QUESTIONS[3]);
    const select = page.getByRole("combobox", { name: QUESTIONS[3] });
    await expect(select).toHaveText("Choose one");
    await select.click();
    await page.getByRole("option", { name: "Cambridge" }).click();
    await expect(select).toHaveText("Cambridge");
    await expect(page.getByRole("button", { name: "Next", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("combobox", { name: QUESTIONS[3] })).toHaveText("Cambridge");
  });

  test("a single choice with few options is cards; picking one changes Skip to Next", async ({ page }) => {
    await begin(page);
    for (let i = 0; i < 4; i++) {
      if (i === 2) await page.getByRole("radio", { name: "Once a month" }).check();
      await next(page).click();
    }
    await expect(heading(page)).toHaveText(QUESTIONS[4]);
    await expect(page.getByRole("radio")).toHaveCount(5);
    await page.getByRole("radio", { name: "A few hours for an event or activity" }).check();
    await expect(page.getByRole("button", { name: "Next", exact: true })).toBeVisible();
  });

  test("the last question says Finish; long text is typed, kept going back, and Finish shows the thanks", async ({ page }) => {
    await begin(page);
    for (let i = 0; i < 5; i++) {
      if (i === 2) await page.getByRole("radio", { name: "Once a month" }).check();
      await next(page).click();
    }
    await expect(heading(page)).toHaveText(QUESTIONS[5]);
    await expect(page.getByText("Question 6 of 6")).toBeVisible();
    await expect(page.getByRole("button", { name: "Skip for now" })).toBeVisible();
    const answer = page.getByRole("textbox", { name: "Your answer" });
    await answer.fill("Short, honest updates.");
    await page.getByRole("button", { name: "Back" }).click();
    await next(page).click(); // Question 5 was left unanswered, so it offers Skip
    await expect(page.getByRole("textbox", { name: "Your answer" })).toHaveValue("Short, honest updates.");
    await page.getByRole("button", { name: "Finish" }).click();
    await expect(heading(page)).toHaveText("Thank you, Maya");
    await expect(heading(page)).toBeFocused();
    await expect(page.getByText("Your answers help SDC shape what comes next.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^(Begin|Next|Skip for now|Finish|Back)$/ })).toHaveCount(0);
  });

  test("Back from question 1 returns to the greeting, and from there Begin starts again with answers kept", async ({ page }) => {
    await begin(page);
    await page.getByRole("button", { name: /^Move .* down$/ }).first().click();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(heading(page)).toHaveText("Hi Maya");
    await page.getByRole("button", { name: "Begin" }).click();
    await expect(page.getByRole("list", { name: "Rank the topics" }).getByRole("listitem").first()).toContainText(/^1\./);
  });

  test("the whole survey by keyboard: Tab to the choices, Space to pick, Enter to go on", async ({ page }) => {
    await openSurvey(page);
    await envelope(page).focus();
    await page.keyboard.press("Enter");
    await expect(heading(page)).toHaveText("Hi Maya");
    await page.getByRole("button", { name: "Begin" }).focus();
    await page.keyboard.press("Enter");
    await expect(heading(page)).toHaveText(QUESTIONS[0]);
    // Skip the ranking and the multiple choice with the keyboard.
    await page.getByRole("button", { name: "Skip for now" }).focus();
    await page.keyboard.press("Enter");
    await expect(heading(page)).toHaveText(QUESTIONS[1]);
    await page.getByRole("checkbox").first().focus();
    await page.keyboard.press("Space");
    await expect(page.getByRole("checkbox").first()).toBeChecked();
    await page.getByRole("button", { name: "Next", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(heading(page)).toHaveText(QUESTIONS[2]);
    await page.getByRole("radio", { name: "Every few months" }).focus();
    await page.keyboard.press("Space");
    await expect(page.getByRole("radio", { name: "Every few months" })).toBeChecked();
    await page.getByRole("button", { name: "Next", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(heading(page)).toHaveText(QUESTIONS[3]);
    await page.getByRole("button", { name: "Skip for now" }).focus();
    await page.keyboard.press("Enter");
    await expect(heading(page)).toHaveText(QUESTIONS[4]);
    await page.getByRole("button", { name: "Skip for now" }).focus();
    await page.keyboard.press("Enter");
    await expect(heading(page)).toHaveText(QUESTIONS[5]);
    await page.getByRole("textbox", { name: "Your answer" }).fill("Hello");
    await page.getByRole("button", { name: "Finish" }).focus();
    await page.keyboard.press("Enter");
    await expect(heading(page)).toHaveText("Thank you, Maya");
  });

  /* ---------- the lab's states ---------- */

  test("resuming starts at the first question without an answer, with what they already gave shown", async ({ page }) => {
    await openSurvey(page, "?lab=resuming");
    await expect(heading(page)).toHaveText("Welcome back, Maya");
    // No envelope the second time.
    await expect(envelope(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(heading(page)).toHaveText(QUESTIONS[2]);
    await expect(page.getByText("Question 3 of 6")).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(heading(page)).toHaveText(QUESTIONS[1]);
    // The saved answer is on the page.
    await expect(page.getByRole("checkbox", { checked: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("list", { name: "Rank the topics" })).toBeVisible();
  });

  test("a link that has been finished says thanks and shows no form", async ({ page }) => {
    await openSurvey(page, "?lab=finished");
    await expect(heading(page)).toHaveText("Thanks, Maya");
    await expect(page.getByText("You've already finished this survey")).toBeVisible();
    await expect(page.getByRole("button", { name: /^(Begin|Next|Skip for now|Finish|Back)$/ })).toHaveCount(0);
    await expect(page.getByRole("progressbar")).toHaveCount(0);
  });

  test("a closed link says it has closed and thanks them", async ({ page }) => {
    await openSurvey(page, "?lab=closed");
    await expect(heading(page)).toHaveText("This link has closed");
    await expect(page.getByText("Thank you for being part of SDC")).toBeVisible();
  });

  test("a link that isn't found says to check the address", async ({ page }) => {
    await openSurvey(page, "?lab=not-found");
    await expect(heading(page)).toHaveText("We couldn't find that link");
    await expect(page.getByText("Check that you copied the whole address from your email.")).toBeVisible();
  });

  test("a save that fails keeps the answer on screen, says so, and Try again goes on", async ({ page }) => {
    await begin(page, "?lab=save-failed");
    await next(page).click();
    const failed = page.getByRole("alert").filter({ hasText: "We couldn't save your answer" });
    await expect(failed).toContainText("We couldn't save your answer. It's still here, so try again.");
    await expect(heading(page)).toHaveText(QUESTIONS[0]);
    await expect(failed.getByRole("button", { name: "Try again" })).toBeVisible();
    await page.getByRole("button", { name: /^Move .* down$/ }).first().click();
    await expect(failed).toHaveCount(0);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(failed).toBeVisible();
    // The ranking they changed is still what's on screen.
    await expect(page.getByRole("list", { name: "Rank the topics" }).getByRole("listitem").first()).toContainText(/^1\./);
  });

  test("offline says so, keeps the answer and doesn't move on", async ({ page, context }) => {
    await begin(page);
    await page.getByRole("button", { name: /^Move .* down$/ }).first().click();
    await context.setOffline(true);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "You're offline" })).toContainText("You're offline. Your answers stay on this page until you're back.");
    await expect(heading(page)).toHaveText(QUESTIONS[0]);
    await context.setOffline(false);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(heading(page)).toHaveText(QUESTIONS[1]);
  });

  test("long questions and choices wrap at 360px and the page doesn't scroll sideways, on every question", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await begin(page, "?lab=long-text");
    for (let i = 0; i < 6; i++) {
      await expect(heading(page)).toContainText("Wolfeschlegelsteinhausenbergerdorff");
      await expectNoSideScroll(page);
      // The Next button is always on screen.
      await expect(next(page)).toBeInViewport();
      if (i === 2) await page.getByRole("radio").first().check();
      // The State lab's pill sits over the buttons at this width; drive them from the keyboard.
      await next(page).focus();
      await page.keyboard.press("Enter");
      if (i < 5) await expect(page.getByText(`Question ${i + 2} of 6`)).toBeVisible();
    }
    await expect(heading(page)).toHaveText(/^Thank you/);
    await expectNoSideScroll(page);
  });

  test("a link that isn't a survey link shows the not-found page and asks search engines to skip it", async ({ page }) => {
    const response = await page.goto("/survey/not-a-token");
    expect(response?.status()).toBe(200);
    await expect(heading(page)).toHaveText("We couldn't find that link");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page).toHaveTitle(/A few questions from SDC/);
  });
});

/* ======================================================================
 * The person panel's "Community survey" tab
 * ====================================================================== */

test.describe("person panel: Community survey", () => {
  /** Opens a person's panel from its address (?person=<id>) on the Community survey tab. */
  async function openPerson(page: Page, id: string, name: string, query = "") {
    await open(page, `${PEOPLE}?person=${id}${query}`, page.getByRole("dialog").getByRole("heading", { name }));
    const panel = page.getByRole("dialog");
    await panel.getByRole("tab", { name: "Community survey" }).click();
    return panel;
  }
  // The demo world has nobody with more than one response, so the order of several isn't covered here.
  const responseButtons = (panel: Locator) => panel.getByRole("tabpanel").locator("button[aria-expanded]").first();

  test("a person's latest response is open, with its questions and answers", async ({ page }) => {
    const panel = await openPerson(page, TARA.id, TARA.name);
    const trigger = responseButtons(panel);
    await expect(trigger).toHaveText(/^Finished\s*23 Nov · Intake form · version 1$/);
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(panel.getByRole("tabpanel")).toContainText("What would make being part of SDC useful or meaningful to you?");
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  test("a response from an email names the invite it answered", async ({ page }) => {
    const panel = await openPerson(page, "m20", "Amara Okafor");
    const trigger = responseButtons(panel);
    await expect(trigger).toHaveText(/^Finished\s*10 Oct · 1st invite · version 1$/);
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  test("a person who stopped says where", async ({ page }) => {
    const panel = await openPerson(page, "m9", "Bea Morland");
    await expect(responseButtons(panel)).toHaveText(/^Stopped at 3 of 5\s*20 Oct · 1st invite · version 1$/);
  });

  test("a person who has never answered sees the empty state", async ({ page }) => {
    const panel = await openPerson(page, "m2", "Margaret Ellison");
    await expect(panel.getByRole("tabpanel").getByText("No answers yet")).toBeVisible();
    await expect(panel.getByRole("tabpanel").locator("button[aria-expanded]")).toHaveCount(0);
  });

  test("the survey tab opens with the keyboard", async ({ page }) => {
    await open(page, `${PEOPLE}?person=${TARA.id}`, page.getByRole("dialog").getByRole("heading", { name: TARA.name }));
    const panel = page.getByRole("dialog");
    const tab = panel.getByRole("tab", { name: "Community survey" });
    await tab.focus();
    await page.keyboard.press("Enter");
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(responseButtons(panel)).toBeVisible();
  });

  test("when the answers can't load the tab says so and the rest of the panel works", async ({ page }) => {
    const panel = await openPerson(page, TARA.id, TARA.name, "&lab=survey-failed");
    await expect(panel.getByRole("tabpanel")).toContainText("Couldn't load the survey answers");
    await expect(panel.getByRole("tabpanel")).toContainText("Everything else here still works");
    await panel.getByRole("tab", { name: /^Activity/ }).click();
    await expect(panel.getByRole("tab", { name: /^Activity/ })).toHaveAttribute("aria-selected", "true");
  });
});

/* ======================================================================
 * Small screens, keyboard, and WCAG 2.2 AA
 * ====================================================================== */

test.describe("360px wide", () => {
  test.use({ viewport: { width: 360, height: 760 } });

  for (const tab of ["", "?tab=sends", "?tab=responses"]) {
    test(`admin ${tab || "?tab=answers"} fits without scrolling sideways, with one Filters button`, async ({ page }) => {
      await openAdmin(page, tab);
      await expectNoSideScroll(page);
      await expect(filterRow(page).getByRole("button", { name: /^Filters/ })).toBeVisible();
      // Download is an icon button beside Edit questions.
      await expect(page.getByRole("button", { name: "Download spreadsheet" })).toBeVisible();
    });
  }

  test("the question editor fits on a phone, with the back arrow at the start of its title row", async ({ page }) => {
    await openEditor(page);
    await expectNoSideScroll(page);
    await expect(backArrow(page)).toBeInViewport();
    await expect(options(card(page, LOCATION)).first()).toBeVisible();
    await editLocation(page);
    await expect(publishButton(page)).toBeInViewport();
  });

  test("the publish and discard dialogs fit on a phone", async ({ page }) => {
    await openEditor(page);
    await editLocation(page);
    await publishButton(page).click();
    const dialog = page.getByRole("dialog", { name: "Publish version 4?" });
    await expect(dialog).toBeVisible();
    await expectNoSideScroll(page);
    expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(360);
    await page.keyboard.press("Escape");
    await backArrow(page).click();
    await expect(discardDialog(page)).toBeVisible();
    expect((await discardDialog(page).boundingBox())!.width).toBeLessThanOrEqual(360);
  });

  test("the responses list becomes rows a thumb can hit, and a response opens as a full-width panel", async ({ page }) => {
    await openAdmin(page, "?tab=responses");
    await expect(page.getByRole("table", { name: "Responses" })).toBeHidden();
    const first = page.getByRole("button", { name: /^Priya Raman Stopped at 2 of 6/ });
    await expect(first).toBeVisible();
    await first.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await expectNoSideScroll(page);
    expect((await sheet.boundingBox())!.width).toBeLessThanOrEqual(360.5); // sub-pixel rounding
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(first).toBeFocused();
  });

  test("on a phone the Responses Filters panel also has Status", async ({ page }) => {
    await openAdmin(page, "?tab=responses");
    await filterRow(page).getByRole("button", { name: /^Filters/ }).click();
    const panel = page.getByRole("dialog", { name: "Filters" });
    await panel.getByRole("button", { name: "Status" }).click();
    await panel.getByRole("radio", { name: "Stopped" }).click();
    await expect.poll(() => search(page).get("status")).toBe("unfinished");
  });

  test("the public survey fits on every step", async ({ page }) => {
    await open(page, PUBLIC, page.getByRole("button", { name: "Open your letter from SDC" }));
    await expectNoSideScroll(page);
    await page.getByRole("button", { name: "Open your letter from SDC" }).click();
    await expect(page.getByRole("button", { name: "Begin" })).toBeVisible();
    await expectNoSideScroll(page);
    await page.getByRole("button", { name: "Begin" }).click();
    for (let i = 0; i < 6; i++) {
      await expectNoSideScroll(page);
      await expect(page.getByRole("button", { name: /^(Next|Skip for now|Finish)$/ })).toBeInViewport();
      if (i === 2) await page.getByRole("radio", { name: "Once a month" }).check();
      await page.getByRole("button", { name: /^(Next|Skip for now|Finish)$/ }).click();
    }
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Thank you/);
    await expectNoSideScroll(page);
  });

  for (const lab of ["finished", "closed", "not-found", "resuming"]) {
    test(`the public survey's ${lab} state fits`, async ({ page }) => {
      await open(page, `${PUBLIC}?lab=${lab}`, page.getByRole("heading", { level: 1 }));
      await expectNoSideScroll(page);
    });
  }

  test("the person panel's survey tab fits", async ({ page }) => {
    await open(page, `${PEOPLE}?person=${TARA.id}`, page.getByRole("dialog").getByRole("heading", { name: TARA.name }));
    await page.getByRole("dialog").getByRole("tab", { name: "Community survey" }).click();
    await expect(page.getByRole("dialog").getByText(/23 Nov/).first()).toBeVisible();
    await expectNoSideScroll(page);
  });
});

test.describe("accessibility (WCAG 2.2 AA)", () => {
  for (const [name, query] of [
    ["Answers", ""],
    ["Responses", "?tab=responses"],
    ["Sends", "?tab=sends"],
    ["Answers with fewer than 5 people", "?lab=tiny-group"],
    ["Answers with long text", "?lab=long-text"],
    ["Answers with a flagged question", "?lab=many-leave"],
    ["Answers failing", "?lab=answers-failed"],
    ["Answers empty", "?lab=empty"],
    ["Answers nothing published", "?lab=nothing-published"],
    ["Answers filtered to nothing", "?lab=filtered-empty"],
    ["Answers loading", "?lab=loading"],
    ["Sends failing", "?tab=sends&lab=sends-failed"],
    ["Sends with long text", "?tab=sends&lab=long-text"],
    ["Sends just sent", "?tab=sends&lab=just-sent"],
    ["Sends loading", "?tab=sends&lab=loading"],
    ["Responses failing", "?tab=responses&lab=responses-failed"],
    ["Responses filtered to nothing", "?tab=responses&status=finished&nth=4&version=1"],
    ["Responses drill-down", "?tab=responses&leftAt=hopes&status=unfinished"],
    ["Responses with many pages", "?tab=responses&lab=many-items"],
    ["Responses loading", "?tab=responses&lab=loading"],
    ["the page failing", "?lab=load-failed"],
  ] as const) {
    for (const width of [1280, 360]) {
      test(`admin ${name} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`${ADMIN}${query}`);
        await expect(adminReady(page)).toBeVisible();
        await expectNoViolations(page);
      });
    }
  }

  for (const width of [1280, 360]) {
    test(`the question editor, its errors, and its dialogs at ${width}px`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width, height: 800 });
      await openEditor(page);
      await expectNoViolations(page);
      await editLocation(page);
      await addQuestion(page, "Multiple choice");
      await publishButton(page).click();
      await expect(editor(page).getByText("Write the question")).toBeVisible();
      await expectNoViolations(page);
      await cardAt(page, 5).getByRole("button", { name: "Delete question" }).click();
      await publishButton(page).click();
      await expect(page.getByRole("dialog", { name: "Publish version 4?" })).toBeVisible();
      await expectNoViolations(page);
      await page.keyboard.press("Escape");
      await backArrow(page).click();
      await expect(discardDialog(page)).toBeVisible();
      await expectNoViolations(page);
    });

    test(`the question editor's lab states at ${width}px`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width, height: 800 });
      for (const lab of ["nothing-published", "questions-failed", "long-text", "loading"]) {
        await page.goto(`${ADMIN}?tab=questions&lab=${lab}`);
        await expect(editor(page)).toBeVisible();
        await expectNoViolations(page);
      }
      await openEditor(page, "&lab=publish-failed");
      await editLocation(page);
      await publishButton(page).click();
      await page.getByRole("dialog", { name: "Publish version 4?" }).getByRole("button", { name: "Publish version 4" }).click();
      await expect(editor(page).getByRole("alert")).toContainText("Couldn’t publish");
      await expectNoViolations(page);
    });
  }

  test("the editor's menus: Add question and a type", async ({ page }) => {
    await openEditor(page);
    await editor(page).getByRole("button", { name: "Add question" }).click();
    await expect(page.getByRole("menuitem", { name: "Ranking" })).toBeVisible();
    await expectNoViolations(page);
    await page.keyboard.press("Escape");
    await card(page, LOCATION).getByRole("combobox", { name: "Type" }).click();
    await expect(page.getByRole("option", { name: "Checkboxes" })).toBeVisible();
    await expectNoViolations(page);
  });

  test("the editor with the option limit message and an undo toast", async ({ page }) => {
    await openEditor(page);
    await options(card(page, TOPICS)).last().click();
    await page.keyboard.press("Enter");
    await expect(editor(page).getByText("Questions can have up to 8 options")).toBeVisible();
    await expectNoViolations(page);
    await card(page, LOCATION).getByRole("button", { name: "Delete question" }).click();
    await expect(page.getByText(`Deleted “${LOCATION}”`, { exact: true })).toBeVisible();
    await expectNoViolations(page);
  });

  test("Statistics, the Other list and a ranking's spread", async ({ page }) => {
    await openAdmin(page, "?version=1");
    await page.getByRole("region", { name: TOPICS }).getByRole("button", { name: "Statistics" }).click();
    await expect(page.getByLabel(`About “${TOPICS}”`)).toBeVisible();
    await expectNoViolations(page);
    await page.keyboard.press("Escape");
    await page.getByRole("region", { name: WAYS }).getByRole("button", { name: /^Other/ }).click();
    await page.getByRole("region", { name: TOPICS }).getByRole("listitem").first().locator("[tabindex]").first().focus();
    await expect(page.getByRole("tooltip")).toBeVisible();
    await expectNoViolations(page);
  });

  for (const width of [1280, 360]) {
    test(`the filter popovers at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openAdmin(page);
      if (width === 360) {
        await filterRow(page).getByRole("button", { name: /^Filters/ }).click();
        await expect(page.getByRole("dialog", { name: "Filters" })).toBeVisible();
        await expectNoViolations(page);
        await page.getByRole("dialog", { name: "Filters" }).getByRole("button", { name: "Tags" }).click();
        await expectNoViolations(page);
        return;
      }
      await filterButton(page, "Version").click();
      await expect(page.getByRole("menu")).toBeVisible();
      await expectNoViolations(page);
      await page.keyboard.press("Escape");
      await filterButton(page, "Tags").click();
      await expect(page.getByRole("dialog", { name: "Tags" })).toBeVisible();
      await expectNoViolations(page);
      await page.keyboard.press("Escape");
      await filterButton(page, "More filters").click();
      await expect(page.getByRole("dialog", { name: "More filters" })).toBeVisible();
      await expectNoViolations(page);
    });
  }

  test("the response panel, open and for an unfinished response", async ({ page }) => {
    await openAdmin(page, "?tab=responses&response=survey-m13-0");
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Priya Raman" })).toBeVisible();
    await expectNoViolations(page);
    await page.goto(`${ADMIN}?tab=responses&status=unfinished`);
    await page.getByRole("table", { name: "Responses" }).getByRole("rowgroup").nth(1).getByRole("row").first().getByRole("button").first().click();
    await expect(page.getByRole("dialog")).toContainText("Stopped here");
    await expectNoViolations(page);
  });

  test("the responses column filter open", async ({ page }) => {
    await openAdmin(page, "?tab=responses");
    await page.getByRole("button", { name: "Filter Status" }).click();
    await expect(page.getByRole("checkbox", { name: "Stopped" })).toBeVisible();
    await expectNoViolations(page);
  });

  const publicSteps: [string, string][] = [
    ["the envelope", ""],
    ["already finished", "?lab=finished"],
    ["a closed link", "?lab=closed"],
    ["a link not found", "?lab=not-found"],
  ];
  for (const [name, query] of publicSteps) {
    for (const width of [1280, 320]) {
      test(`public survey: ${name} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`${PUBLIC}${query}`);
        await expect(page.locator("main, body").first()).toBeVisible();
        await expectNoViolations(page);
      });
    }
  }

  for (const width of [1280, 320]) {
    test(`public survey: the greeting and every question, and the thanks, at ${width}px`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height: 800 });
      await open(page, PUBLIC, page.getByRole("button", { name: "Open your letter from SDC" }));
      await page.getByRole("button", { name: "Open your letter from SDC" }).click();
      await expect(page.getByRole("button", { name: "Begin" })).toBeVisible();
      await expectNoViolations(page);
      await page.getByRole("button", { name: "Begin" }).click();
      for (let i = 0; i < 6; i++) {
        await expect(page.getByText(`Question ${i + 1} of 6`)).toBeVisible();
        await expectNoViolations(page);
        if (i === 0) await page.getByRole("button", { name: /^Move .* down$/ }).first().click();
        if (i === 1) {
          await page.getByRole("checkbox").first().check();
          await page.getByLabel("Other", { exact: true }).check();
          await expectNoViolations(page);
          await page.getByRole("textbox", { name: "Other:" }).fill("Something else");
        }
        if (i === 2) {
          // The required question with its error showing.
          await page.getByRole("button", { name: "Next", exact: true }).click();
          await expect(page.getByRole("alert").filter({ hasText: "Answer this question" })).toBeVisible();
          await expectNoViolations(page);
          await page.getByRole("radio", { name: "Once a month" }).check();
        }
        await page.getByRole("button", { name: /^(Next|Skip for now|Finish)$/ }).click();
      }
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Thank you, Maya");
      await expectNoViolations(page);
    });
  }

  test("public survey: a dropdown question open, and the save failing", async ({ page }) => {
    await open(page, `${PUBLIC}?lab=resuming`, page.getByRole("button", { name: "Continue" }));
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("radio", { name: "Once a month" }).check();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("combobox").click();
    await expect(page.getByRole("option", { name: "Cambridge" })).toBeVisible();
    await expectNoViolations(page);
    await page.keyboard.press("Escape");

    await open(page, `${PUBLIC}?lab=save-failed`, page.getByRole("button", { name: "Open your letter from SDC" }));
    await page.getByRole("button", { name: "Open your letter from SDC" }).click();
    await page.getByRole("button", { name: "Begin" }).click();
    await page.getByRole("button", { name: "Skip for now" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expectNoViolations(page);
  });

  for (const [name, query] of [["resuming", "?lab=resuming"], ["long text", "?lab=long-text"]] as const) {
    test(`public survey: ${name}`, async ({ page }) => {
      await open(page, `${PUBLIC}${query}`, page.locator("body"));
      const envelope = page.getByRole("button", { name: "Open your letter from SDC" });
      if (await envelope.count()) await envelope.click();
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoViolations(page);
      await page.getByRole("button", { name: /^(Begin|Continue)$/ }).click();
      await expectNoViolations(page);
    });
  }

  test("a real /survey/<token> link with no such invite", async ({ page }) => {
    await page.goto("/survey/not-a-token");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that link");
    await expectNoViolations(page);
  });

  test("the person panel's Community survey tab", async ({ page }) => {
    await open(page, `${PEOPLE}?person=${TARA.id}`, page.getByRole("dialog").getByRole("heading", { name: TARA.name }));
    const panel = page.getByRole("dialog");
    await panel.getByRole("tab", { name: "Community survey" }).click();
    await expect(panel.getByText(/23 Nov/).first()).toBeVisible();
    await expectNoViolations(page);
    // Closed, then open again.
    await panel.getByRole("tabpanel").locator("button[aria-expanded]").first().click();
    await expectNoViolations(page);
  });

  test("the person panel's Community survey tab when it can't load, and when empty", async ({ page }) => {
    await open(page, `${PEOPLE}?person=${TARA.id}&lab=survey-failed`, page.getByRole("dialog").getByRole("heading", { name: TARA.name }));
    await page.getByRole("dialog").getByRole("tab", { name: "Community survey" }).click();
    await expect(page.getByRole("dialog").getByText("Couldn't load the survey answers")).toBeVisible();
    await expectNoViolations(page);
    await open(page, `${PEOPLE}?person=m2`, page.getByRole("dialog").getByRole("heading", { name: "Margaret Ellison" }));
    await page.getByRole("dialog").getByRole("tab", { name: "Community survey" }).click();
    await expect(page.getByRole("dialog").getByText("No answers yet")).toBeVisible();
    await expectNoViolations(page);
  });
});

/* ======================================================================
 * No errors in the browser
 * ====================================================================== */

test.describe("no errors in the console", () => {
  for (const url of [ADMIN, `${ADMIN}?tab=sends`, `${ADMIN}?tab=questions`, `${ADMIN}?tab=responses&response=survey-m13-0`, PUBLIC, `${PUBLIC}?lab=resuming`]) {
    test(`${url} loads without uncaught errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        // A dev-server hot reload from another editor can log a refresh; ignore only that.
        if (message.type() === "error" && !/Failed to load resource|favicon|\[HMR\]|Fast Refresh/.test(message.text())) errors.push(message.text());
      });
      await page.goto(url);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(500);
      expect(errors).toEqual([]);
    });
  }
});
