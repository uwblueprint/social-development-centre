import { defineConfig, devices } from "@playwright/test";

// PW_PORT lets tests target an already-running dev server on another port.
const port = process.env.PW_PORT ?? "3000";
const origin = `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests",
  // CI tests against `pnpm dev`, which builds each page on its first visit; on GitHub's runners that can take
  // longer than the default 5s, so whichever test opens a cold page times out at random. Local runs are unchanged.
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  // One retry on CI for a one-off slow load. A test that passes on the retry is reported as "flaky", not hidden.
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: origin,
    // Developer mode (Settings) gates the State lab (?lab=) and the notifications lab; tests rely on them. It also
    // shows the comment tool, which starts collapsed here so its bar stays out of the way of clicks.
    storageState: {
      cookies: [],
      origins: [
        {
          origin,
          localStorage: [
            { name: "potluck-developer-mode", value: "1" },
            { name: "sdc-bug-bash-collapsed", value: "1" },
          ],
        },
      ],
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm dev",
    url: `${origin}/components`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
