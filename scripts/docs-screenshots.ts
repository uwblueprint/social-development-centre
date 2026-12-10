/**
 * Screenshots for docs/user-guide. Run with `pnpm docs:screenshots`; rerun after UI changes.
 *
 * - Targets http://localhost:3000 and starts `pnpm dev` if nothing is listening there.
 * - Uses the seeded dev data. Dialogs, menus and confirmations are opened, never submitted.
 * - Each shot highlights the one control its step asks the reader to use (outline + glow, no layout shift)
 *   and is cropped to that part of the screen.
 * - Output: docs/user-guide/img/<guide>/<task-slug>.png, palette-compressed with sharp (from next).
 *
 * Only shoot one guide: `pnpm docs:screenshots admin-people`; one shot: `pnpm docs:screenshots admin-people/add-a-person`.
 * Runs on demo data (NEXT_PUBLIC_DEMO_DATA=1). How to write the guides: .claude/skills/user-docs/SKILL.md.
 * Runs with Node's built-in TypeScript support (Node 22.6+), so there's nothing extra to install.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Browser, Locator, Page } from "@playwright/test";

// DOCS_BASE points the script at a server that is already running (for example a demo-data worktree).
const BASE = process.env.DOCS_BASE ?? "http://localhost:3000";
const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "docs/user-guide/img");
const VIEWPORT = { width: 1280, height: 800 };
const MAX_BYTES = 200 * 1024;

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync("/opt/pw-browsers")) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = "/opt/pw-browsers";
}

/** Outline + soft glow drawn outside the box, so nothing moves. Also hides the Next.js dev badge and the caret. */
const HIGHLIGHT_CSS = `
  [data-docs-highlight] {
    outline: 2px solid var(--color-accent) !important;
    outline-offset: 2px !important;
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--color-accent) 22%, transparent),
      0 0 18px 6px color-mix(in srgb, var(--color-accent) 28%, transparent) !important;
    position: relative;
    z-index: 1;
  }
  [data-docs-highlight="inset"] {
    outline-offset: -2px !important;
    box-shadow: inset 0 0 0 5px color-mix(in srgb, var(--color-accent) 22%, transparent) !important;
  }
  nextjs-portal { display: none !important; }
  * { caret-color: transparent !important; }
`;

type Region = Locator | "page" | "viewport";
type Shot = {
  guide: string;
  slug: string;
  url: string;
  /** Gets the page into the state the task is about. */
  act?: (p: Page) => Promise<void>;
  /** The control the step tells the reader to use. */
  target?: (p: Page) => Locator;
  /** What to crop to. Defaults to the target. */
  region?: (p: Page) => Region[];
  pad?: number;
  /** Draw the highlight inside the control, for ones in a clipped container like a table cell. */
  inset?: boolean;
  /** Leave the pointer where the last click was (for hover-only feedback like "Copied"). */
  keepPointer?: boolean;
};

// ---------- helpers for common states ----------

const btn = (p: Page, name: string | RegExp) => p.getByRole("button", { name, exact: typeof name === "string" });
const item = (p: Page, name: string | RegExp) => p.getByRole("menuitem", { name, exact: typeof name === "string" });
const dialog = (p: Page) => p.getByRole("dialog").last();
const alert = (p: Page) => p.getByRole("alertdialog").last();
const menu = (p: Page) => p.getByRole("menu").last();
const sidebar = (p: Page) => p.getByRole("navigation").first();

async function openMoreActions(p: Page) {
  await dialog(p).getByRole("button", { name: "More actions" }).click();
  await menu(p).waitFor();
}
// ---------- hiding demo-only parts ----------

/*
 * Demo data shows a few controls production hides until their backend exists (docs/launch/backend-needed.md). Screenshots hide
 * them too, so the guides only show what SDC staff see.
 */
async function hideFields(p: Page, labels: string[]) {
  await p.evaluate((names) => {
    for (const label of document.querySelectorAll<HTMLLabelElement>("[role=dialog] label")) {
      if (names.includes(label.textContent?.trim() ?? "")) label.parentElement?.parentElement?.style.setProperty("display", "none");
    }
  }, labels);
}
async function hideCards(p: Page, texts: string[]) {
  await p.evaluate((names) => {
    for (const el of document.querySelectorAll<HTMLElement>("main *")) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && names.includes(n.textContent?.trim() ?? ""));
      if (own) el.closest<HTMLElement>("[class*='Card']")?.style.setProperty("display", "none");
    }
  }, texts);
}
async function hide(locator: Locator) {
  const n = await locator.count();
  for (let i = 0; i < n; i++) await locator.nth(i).evaluate((el) => (el as HTMLElement).style.setProperty("display", "none"));
}

// ---------- helpers for the admin screens ----------

const popper = (p: Page) => p.locator("[data-radix-popper-content-wrapper]").last();
const DEMO_PERSON = "Dan Petrov";

async function openPerson(p: Page, name = DEMO_PERSON) {
  await p.getByRole("row", { name: new RegExp(name) }).getByRole("cell").nth(1).click();
  await dialog(p).waitFor();
}
async function openOutboxEmail(p: Page) {
  await p.getByRole("button", { name: /^Chloe Martin,/ }).click();
  await p.getByRole("button", { name: "Approve", exact: true }).waitFor();
}
async function newAutomaticEmail(p: Page) {
  await btn(p, "New automatic email").click();
  await p.getByRole("heading", { name: "Who gets it" }).waitFor();
}

// ---------- shots, one per task, in guide order ----------

const G = {
  start: "admin-getting-started",
  people: "admin-people",
  outbox: "admin-outbox",
  emails: "admin-automatic-emails",
  tags: "admin-tags",
  join: "admin-join-page",
  payments: "admin-payments",
  survey: "admin-community-survey",
  links: "admin-signup-links",
  admins: "admin-admins",
  settings: "admin-settings",
  member: "admin-member-side",
};

const SHOTS: Shot[] = [
  // ---- Getting started ----
  { guide: G.start, slug: "overview", url: "/admin/people", region: () => ["viewport"] },
  {
    guide: G.start, slug: "find-your-way-around", url: "/admin/people",
    target: (p) => sidebar(p).getByRole("link", { name: "People" }),
    region: (p) => [p.getByText("Potluck").first(), p.getByRole("button", { name: "Sign out" })],
    pad: 12,
  },
  {
    guide: G.start, slug: "search-for-anything", url: "/admin/people",
    act: async (p) => {
      await btn(p, "Search").click();
      await p.getByRole("combobox", { name: "Search" }).waitFor();
    },
    target: (p) => p.getByRole("combobox", { name: "Search" }),
    region: (p) => [dialog(p)],
  },
  {
    guide: G.start, slug: "see-what-needs-you", url: "/admin/people",
    act: async (p) => {
      await p.getByRole("button", { name: /^Notifications/ }).click();
      await p.getByRole("heading", { name: "Notifications", level: 2 }).waitFor();
    },
    region: (p) => [p.getByRole("heading", { name: "Notifications", level: 2 }), p.getByRole("button", { name: /^Mark as done: Tomas Rivera/ })],
    pad: 24,
  },

  // ---- People ----
  { guide: G.people, slug: "overview", url: "/admin/people", region: () => ["viewport"] },
  {
    guide: G.people, slug: "find-someone", url: "/admin/people",
    act: async (p) => {
      await p.getByRole("group", { name: "Filters" }).getByRole("button", { name: "Tags" }).click();
      await popper(p).waitFor();
    },
    target: (p) => p.getByRole("group", { name: "Filters" }).getByRole("button", { name: "Tags" }),
    region: (p) => [p.getByRole("searchbox", { name: "Search names, emails and tags" }), p.getByRole("group", { name: "Filters" }), popper(p)],
  },
  {
    guide: G.people, slug: "see-someones-details", url: "/admin/people",
    act: (p) => openPerson(p),
    region: () => ["viewport"],
  },
  {
    guide: G.people, slug: "add-a-person", url: "/admin/people",
    act: async (p) => {
      await btn(p, "Add person").click();
      await dialog(p).waitFor();
      await hideFields(p, ["Tier", "First payment", "Paid by"]);
    },
    target: (p) => dialog(p).getByRole("button", { name: "Add person", exact: true }),
    region: (p) => [dialog(p)],
  },
  {
    guide: G.people, slug: "import-people-from-a-spreadsheet", url: "/admin/people",
    act: async (p) => {
      await btn(p, "More ways to add people").click();
      await item(p, "Import from a spreadsheet").click();
      await dialog(p).waitFor();
    },
    target: (p) => dialog(p).getByRole("button", { name: "Download a template" }),
    region: (p) => [dialog(p)],
  },
  {
    guide: G.people, slug: "tag-people", url: "/admin/people",
    act: async (p) => {
      await p.getByRole("checkbox", { name: "Select Ben Tran" }).check();
      await p.getByRole("checkbox", { name: `Select ${DEMO_PERSON}` }).check();
      await p.locator("[aria-label='Selected people']").waitFor();
    },
    target: (p) => p.locator("[aria-label='Selected people']").getByRole("button", { name: "Add or remove tags" }),
    region: () => ["viewport"],
  },
  {
    guide: G.people, slug: "change-someones-name-or-email", url: "/admin/people",
    act: async (p) => {
      await openPerson(p);
      await dialog(p).getByRole("button", { name: "Edit person" }).click();
      await p.getByRole("heading", { name: "Edit person" }).waitFor();
      await hideFields(p, ["Tier"]);
    },
    target: (p) => dialog(p).getByRole("textbox", { name: "Email" }),
    region: (p) => [dialog(p)],
  },
  {
    guide: G.people, slug: "unsubscribe-someone-who-asks", url: "/admin/people",
    act: async (p) => {
      await openPerson(p);
      await openMoreActions(p);
    },
    target: (p) => item(p, "Unsubscribe from emails"),
    region: (p) => [dialog(p).getByRole("heading", { level: 2 }), menu(p)],
    pad: 24,
  },
  {
    guide: G.people, slug: "delete-someone-who-asks-to-be-forgotten", url: "/admin/people",
    act: async (p) => {
      await openPerson(p);
      await dialog(p).getByRole("button", { name: "Delete person" }).click();
      await alert(p).waitFor();
    },
    target: (p) => alert(p).getByRole("textbox"),
    region: (p) => [alert(p)],
  },

  // ---- Outbox ----
  { guide: G.outbox, slug: "overview", url: "/admin/outbox", region: () => ["viewport"] },
  {
    guide: G.outbox, slug: "review-and-approve-an-email", url: "/admin/outbox",
    act: openOutboxEmail,
    target: (p) => btn(p, "Approve"),
    region: () => ["viewport"],
  },
  {
    guide: G.outbox, slug: "approve-many-emails-at-once", url: "/admin/outbox",
    act: async (p) => {
      await p.getByRole("checkbox", { name: "Select Ben Tran" }).check();
      await p.getByRole("checkbox", { name: "Select Priya Raman" }).check();
      await p.locator("[aria-label='Selected emails']").waitFor();
    },
    target: (p) => p.locator("[aria-label='Selected emails']").getByRole("button", { name: /^Approve \d/ }),
    region: () => ["viewport"],
  },
  {
    guide: G.outbox, slug: "change-one-persons-email", url: "/admin/outbox",
    act: async (p) => {
      await openOutboxEmail(p);
      await btn(p, "Edit email").click();
      await btn(p, "Save edits").waitFor();
    },
    target: (p) => btn(p, "Save edits"),
    region: () => ["viewport"],
  },

  // ---- Automatic emails ----
  { guide: G.emails, slug: "overview", url: "/admin/automatic-emails", region: () => ["viewport"] },
  {
    guide: G.emails, slug: "write-a-new-automatic-email", url: "/admin/automatic-emails",
    act: newAutomaticEmail,
    target: (p) => p.getByRole("button", { name: /^Starts when/ }),
    region: () => ["viewport"],
  },
  {
    guide: G.emails, slug: "choose-who-gets-an-email", url: "/admin/automatic-emails",
    act: newAutomaticEmail,
    target: (p) => btn(p, "Must have"),
    region: (p) => [p.getByRole("heading", { name: "Who gets it" }), btn(p, "Join date")],
    pad: 24,
  },
  {
    guide: G.emails, slug: "send-an-email-to-some-tiers-only", url: "/admin/automatic-emails",
    act: async (p) => {
      await newAutomaticEmail(p);
      await p.getByRole("combobox", { name: "Send to" }).click();
      await p.getByRole("option", { name: "Gifted membership" }).scrollIntoViewIfNeeded();
    },
    // The list closes when the box loses focus, so the box itself is the target.
    target: (p) => p.getByRole("combobox", { name: "Send to" }),
    region: (p) => [p.getByRole("heading", { name: "Who gets it" }), p.getByRole("listbox").last()],
    pad: 24,
  },
  {
    guide: G.emails, slug: "change-a-published-email", url: "/admin/automatic-emails",
    act: async (p) => {
      await p.getByText("Welcome to SDC").first().click();
      await btn(p, "Unpublish to edit").scrollIntoViewIfNeeded();
    },
    target: (p) => btn(p, "Unpublish to edit"),
    region: (p) => [p.getByText("Wait for approval before sending").first(), btn(p, "Unpublish to edit")],
    pad: 24,
  },
  {
    guide: G.emails, slug: "copy-or-delete-an-email", url: "/admin/automatic-emails",
    act: async (p) => {
      await btn(p, "More actions for Welcome to SDC").click();
      await menu(p).waitFor();
    },
    target: (p) => item(p, "Duplicate"),
    region: (p) => [p.getByText("Welcome to SDC").first(), menu(p)],
    pad: 24,
  },

  // ---- Tags ----
  { guide: G.tags, slug: "overview", url: "/admin/tags", region: () => ["viewport"] },
  {
    guide: G.tags, slug: "make-a-new-tag", url: "/admin/tags",
    act: async (p) => {
      await btn(p, "New tag").click();
      await dialog(p).waitFor();
    },
    target: (p) => dialog(p).getByRole("button", { name: "Create tag" }),
    region: (p) => [dialog(p)],
  },
  {
    guide: G.tags, slug: "see-who-has-a-tag", url: "/admin/tags",
    target: (p) => p.getByRole("link", { name: "7 people with Volunteer" }),
    region: (p) => [p.getByRole("textbox", { name: "Rename Volunteer" }), p.getByRole("link", { name: "7 people with Volunteer" }), p.getByRole("textbox", { name: "Rename Board" })],
    pad: 24,
  },

  // ---- Join page (the community photo is demo only: cropped out) ----
  {
    guide: G.join, slug: "overview", url: "/admin/join-page",
    region: (p) => [p.getByRole("heading", { level: 1 }), p.getByRole("textbox", { name: "Subheading" })],
    pad: 24,
  },
  {
    guide: G.join, slug: "change-the-heading-or-benefits", url: "/admin/join-page",
    act: async (p) => { await p.getByRole("textbox", { name: "Description of benefit 4" }).scrollIntoViewIfNeeded(); },
    target: (p) => btn(p, "Add benefit"),
    region: (p) => [p.getByRole("heading", { name: "Membership benefits" }), p.getByRole("textbox", { name: "Description of benefit 4" })],
    pad: 24,
  },
  {
    guide: G.join, slug: "change-membership-options-and-prices", url: "/admin/join-page",
    act: async (p) => { await btn(p, "Remove tier 3").scrollIntoViewIfNeeded(); },
    target: (p) => btn(p, "Add tier"),
    region: (p) => [p.getByRole("heading", { name: "Tiers" }), btn(p, "Remove tier 3")],
    pad: 24,
  },

  // ---- Payments (gifted memberships, earned by tier, tier and paid-by filters are demo only) ----
  {
    guide: G.payments, slug: "overview", url: "/admin/payments",
    act: (p) => hideCards(p, ["Gifted memberships", "Earned by tier", "Raised by signup link"]),
    region: () => ["viewport"],
  },
  {
    guide: G.payments, slug: "see-how-much-sdc-raised", url: "/admin/payments",
    act: async (p) => {
      await hideCards(p, ["Gifted memberships"]);
      await p.getByRole("button", { name: /^Period:/ }).click();
      await popper(p).waitFor();
    },
    target: (p) => p.getByRole("button", { name: /^Period:/ }),
    region: (p) => [p.getByRole("heading", { name: "Payments", level: 1 }), popper(p)],
  },
  {
    guide: G.payments, slug: "find-a-payment", url: "/admin/payments?tab=transactions",
    act: async (p) => {
      await hide(btn(p, "Tier"));
      await hide(btn(p, "Paid by"));
    },
    target: (p) => p.getByRole("tab", { name: "Transactions" }),
    region: () => ["viewport"],
  },
  {
    guide: G.payments, slug: "link-a-payment-to-a-person", url: "/admin/payments?tab=transactions",
    act: async (p) => {
      await p.locator("tbody tr").filter({ hasText: "Not linked" }).first().click();
      await dialog(p).waitFor();
    },
    target: (p) => dialog(p).getByRole("button", { name: "Match payment" }),
    region: (p) => [dialog(p)],
  },

  // ---- Community survey ----
  { guide: G.survey, slug: "overview", url: "/admin/community-survey", region: () => ["viewport"] },
  {
    guide: G.survey, slug: "see-what-people-said", url: "/admin/community-survey?tab=responses",
    act: async (p) => {
      await p.locator("tbody tr").first().click();
      await p.waitForTimeout(500);
    },
    region: () => ["viewport"],
  },
  {
    guide: G.survey, slug: "change-the-questions", url: "/admin/community-survey",
    act: async (p) => {
      await btn(p, "Edit questions").click();
      const first = p.getByRole("textbox", { name: "Question" }).first();
      await first.click();
      await first.press("End");
      await first.type(" ");
      await p.getByRole("button", { name: /^Publish version/ }).waitFor();
    },
    target: (p) => p.getByRole("button", { name: /^Publish version/ }),
    region: () => ["viewport"],
  },

  // ---- Signup links ----
  { guide: G.links, slug: "overview", url: "/admin/signup-links", region: () => ["viewport"] },
  {
    guide: G.links, slug: "make-a-link-for-an-event", url: "/admin/signup-links",
    act: async (p) => {
      await btn(p, "Create link").click();
      await dialog(p).waitFor();
    },
    target: (p) => dialog(p).getByRole("textbox", { name: "Event name" }),
    region: (p) => [dialog(p)],
  },
  {
    guide: G.links, slug: "share-a-link-or-its-qr-code", url: "/admin/signup-links",
    act: async (p) => {
      await p.getByRole("cell", { name: "Fall community fair" }).click();
      await dialog(p).getByRole("button", { name: "Copy link" }).waitFor();
    },
    target: (p) => dialog(p).getByRole("button", { name: "Copy link" }),
    region: (p) => [dialog(p)],
  },

  // ---- Admins ----
  { guide: G.admins, slug: "overview", url: "/admin/admins", region: () => ["viewport"] },
  {
    guide: G.admins, slug: "invite-a-new-admin", url: "/admin/admins",
    act: async (p) => {
      await btn(p, "Invite admin").click();
      await dialog(p).waitFor();
    },
    target: (p) => dialog(p).getByRole("button", { name: "Send invite" }),
    region: (p) => [dialog(p)],
  },

  // ---- Settings (Tier changed, reply-to and support are demo only: cropped out) ----
  { guide: G.settings, slug: "overview", url: "/admin/settings", region: () => ["viewport"] },
  {
    guide: G.settings, slug: "choose-your-email-alerts", url: "/admin/settings",
    target: (p) => p.getByRole("combobox", { name: /waiting for review/ }),
    region: (p) => [p.getByRole("heading", { name: "Outbox alerts" }), p.getByRole("combobox", { name: /couldn't send/ })],
    pad: 24,
  },
  {
    guide: G.settings, slug: "change-the-email-footer", url: "/admin/settings",
    act: async (p) => { await p.getByRole("textbox", { name: "Email footer" }).scrollIntoViewIfNeeded(); },
    target: (p) => p.getByRole("button", { name: /^Refer link/ }),
    region: (p) => [btn(p, "Bold"), p.getByRole("textbox", { name: "Email footer" })],
    pad: 24,
  },

  // ---- What members see (real public routes; the refer and survey pages need a database, so no shots) ----
  {
    guide: G.member, slug: "joining-sdc", url: "/join",
    target: (p) => p.getByRole("button", { name: "Become a member" }).first(),
    region: (p) => [p.getByText("Membership benefits"), p.getByRole("button", { name: "Become a member" }).first()],
    pad: 48,
  },
  {
    guide: G.member, slug: "unsubscribing-from-emails", url: "/unsubscribe/11111111-1111-4111-8111-111111111111",
    target: (p) => p.getByRole("button", { name: "Unsubscribe", exact: true }),
    region: () => ["viewport"],
  },
  {
    guide: G.member, slug: "cancelling-a-membership", url: "/cancel/11111111-1111-4111-8111-111111111111",
    target: (p) => p.getByRole("button", { name: "Continue", exact: true }),
    region: () => ["viewport"],
  },
  {
    guide: G.member, slug: "cancelling-a-membership-confirm", url: "/cancel/11111111-1111-4111-8111-111111111111",
    act: async (p) => {
      await p.getByRole("button", { name: "Continue", exact: true }).click();
      await p.getByRole("button", { name: "Confirm cancellation" }).waitFor();
    },
    target: (p) => p.getByRole("button", { name: "Confirm cancellation" }),
    region: () => ["viewport"],
  },
  // These need the real backend and a test member's links, passed in so no link is ever saved in this file:
  // DOCS_MEMBER_TOKEN (people.unsubscribe_token), DOCS_SURVEY_TOKEN (survey_invites.token), DOCS_SUBSCRIPTION_ID.
  // Without them the shots are skipped. "unsubscribed" really unsubscribes that test member: resubscribe them after.
  ...(process.env.DOCS_MEMBER_TOKEN && process.env.DOCS_SURVEY_TOKEN && process.env.DOCS_SUBSCRIPTION_ID
    ? ([
        {
          guide: G.member, slug: "joining-sdc-thank-you", url: `/join/thank-you?subscription_id=${process.env.DOCS_SUBSCRIPTION_ID}`,
          region: () => ["viewport"],
        },
        {
          guide: G.member, slug: "inviting-a-friend", url: `/refer/${process.env.DOCS_MEMBER_TOKEN}`,
          region: () => ["viewport"],
        },
        {
          guide: G.member, slug: "answering-the-community-survey", url: `/survey/${process.env.DOCS_SURVEY_TOKEN}`,
          region: () => ["viewport"],
        },
        {
          guide: G.member, slug: "unsubscribing-from-emails-done", url: `/unsubscribe/${process.env.DOCS_MEMBER_TOKEN}`,
          act: async (p) => {
            await p.getByRole("button", { name: "Unsubscribe", exact: true }).click();
            await p.getByRole("button", { name: /resubscribe/i }).waitFor();
          },
          target: (p) => p.getByRole("button", { name: /resubscribe/i }),
          region: () => ["viewport"],
        },
      ] satisfies Shot[])
    : []),
];

// ---------- capture ----------

async function serverUp() {
  try {
    // Generous timeout: the first request to a cold dev server compiles the route.
    const res = await fetch(`${BASE}/login`, { signal: AbortSignal.timeout(120_000) });
    return res.status < 500;
  } catch {
    return false;
  }
}

async function ensureServer(): Promise<ChildProcess | null> {
  if (await serverUp()) return null;
  const log = path.join(tmpdir(), "sdc-docs-dev.log");
  console.log(`Starting pnpm dev (log: ${log})…`);
  const { openSync } = await import("node:fs");
  const fd = openSync(log, "a");
  const child = spawn("pnpm", ["dev", "-p", "3000"], { cwd: ROOT, detached: true, stdio: ["ignore", fd, fd] });
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    if (await serverUp()) return child;
  }
  throw new Error("The dev server didn't start within 3 minutes.");
}

type Box = { x: number; y: number; width: number; height: number };

async function regionBox(p: Page, regions: Region[], pad: number): Promise<Box | null> {
  if (regions.includes("page") || regions.includes("viewport")) return null;
  const boxes: Box[] = [];
  for (const r of regions as Locator[]) {
    const b = await r.first().boundingBox();
    if (b) boxes.push(b);
  }
  if (!boxes.length) throw new Error("Nothing to crop to: no region is visible.");
  const x0 = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
  const y0 = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
  const x1 = Math.min(VIEWPORT.width, Math.max(...boxes.map((b) => b.x + b.width)) + pad);
  const y1 = Math.min(VIEWPORT.height, Math.max(...boxes.map((b) => b.y + b.height)) + pad);
  return { x: Math.round(x0), y: Math.round(y0), width: Math.round(x1 - x0), height: Math.round(y1 - y0) };
}

type Sharp = (input: Buffer) => {
  png: (o: object) => { toBuffer: () => Promise<Buffer> };
  resize: (o: object) => { png: (o: object) => { toBuffer: () => Promise<Buffer> } };
};

function loadSharp(): Sharp | null {
  try {
    const req = createRequire(createRequire(import.meta.url).resolve("next/package.json"));
    return req("sharp") as Sharp;
  } catch {
    console.warn("sharp not found; saving uncompressed PNGs.");
    return null;
  }
}

async function compress(sharp: Sharp | null, png: Buffer, cssWidth: number): Promise<Buffer> {
  if (!sharp) return png;
  let best = png;
  for (const colors of [256, 128, 64]) {
    best = await sharp(png).png({ palette: true, colors, quality: 90, effort: 10, compressionLevel: 9 }).toBuffer();
    if (best.length <= MAX_BYTES) return best;
  }
  // Still too big (very busy crops): drop to 1.5x.
  return sharp(png).resize({ width: Math.round(cssWidth * 1.5) }).png({ palette: true, colors: 128, effort: 10, compressionLevel: 9 }).toBuffer();
}

async function shoot(browser: Browser, shot: Shot, sharp: Sharp | null) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, reducedMotion: "reduce" });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
  const p = await context.newPage();
  try {
    await p.goto(BASE + shot.url, { waitUntil: "networkidle", timeout: 180_000 });
    await p.addStyleTag({ content: HIGHLIGHT_CSS });
    await p.evaluate(() => document.fonts.ready);
    if (shot.act) await shot.act(p);
    // Panels that stream in email previews may never go fully idle; don't fail the shot over it.
    await p.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
    await p.evaluate(() => document.fonts.ready);
    const target = shot.target?.(p).first();
    if (target) {
      await target.waitFor({ state: "visible", timeout: 10_000 });
      await target.evaluate((el, inset) => el.setAttribute("data-docs-highlight", inset ? "inset" : ""), !!shot.inset);
    }
    // Drop focus rings and text selection left by autofocus or typing; the highlight marks the control.
    await p.evaluate(() => {
      if (!document.activeElement?.hasAttribute("data-docs-highlight")) (document.activeElement as HTMLElement | null)?.blur();
      window.getSelection()?.removeAllRanges();
    });
    if (!shot.keepPointer) await p.mouse.move(0, 0);
    await p.waitForTimeout(250);
    const regions = shot.region ? shot.region(p) : target ? [target] : ["viewport" as const];
    const clip = await regionBox(p, regions, shot.pad ?? 16);
    const png = await p.screenshot(clip ? { clip } : {});
    const out = path.join(OUT, shot.guide, `${shot.slug}.png`);
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, await compress(sharp, png, clip?.width ?? VIEWPORT.width));
    console.log(`✓ ${shot.guide}/${shot.slug}.png  ${Math.round(statSync(out).size / 1024)} KB`);
    return true;
  } catch (error) {
    console.error(`✗ ${shot.guide}/${shot.slug}: ${(error as Error).message.split("\n")[0]}`);
    return false;
  } finally {
    await context.close();
  }
}

async function main() {
  const only = process.argv.slice(2);
  const shots = only.length ? SHOTS.filter((s) => only.some((o) => s.guide === o || `${s.guide}/${s.slug}` === o)) : SHOTS;
  const server = await ensureServer();
  const { chromium } = await import("@playwright/test");
  // A sandbox may ship a newer Chromium than the pinned Playwright expects (PLAYWRIGHT_CHROMIUM_PATH overrides).
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  const sharp = loadSharp();
  let failed = 0;
  try {
    for (const shot of shots) if (!(await shoot(browser, shot, sharp))) failed++;
  } finally {
    await browser.close();
    if (server?.pid) {
      try {
        process.kill(-server.pid);
      } catch {
        // Already gone.
      }
    }
  }
  console.log(`${shots.length - failed}/${shots.length} screenshots saved to ${path.relative(ROOT, OUT)}/`);
  if (failed) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
