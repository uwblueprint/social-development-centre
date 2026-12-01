import { defineConfig, devices } from "@playwright/test";

// PW_PORT lets tests target an already-running dev server on another port.
const port = process.env.PW_PORT ?? "3000";
const origin = `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests",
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
