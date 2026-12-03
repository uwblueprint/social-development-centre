import "./db/serverOnly";
import { expect, test } from "@playwright/test";
import { missingPayPalSettings, paypalApiBase, paypalEnvironment } from "@/features/payments/config";
import { isPayPalConfigured, verifyWebhook } from "@/features/payments/paypal";

/* Unit tests (no PayPal, no network): PayPal stays off unless all four settings are there. */

const NAMES = ["PAYPAL_ENV", "PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "PAYPAL_WEBHOOK_ID"] as const;
const saved = NAMES.map((name) => [name, process.env[name]] as const);
const set = (values: Partial<Record<(typeof NAMES)[number], string>>) => {
  for (const name of NAMES) delete process.env[name];
  Object.assign(process.env, values);
};
const ALL = { PAYPAL_ENV: "sandbox", PAYPAL_CLIENT_ID: "id", PAYPAL_CLIENT_SECRET: "secret", PAYPAL_WEBHOOK_ID: "hook" };

test.describe.configure({ mode: "serial" });
test.afterAll(() => {
  for (const [name, value] of saved) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

test("production today: sandbox with all four set is configured, on the sandbox API", () => {
  set(ALL);
  expect(paypalEnvironment()).toBe("sandbox");
  expect(paypalApiBase()).toBe("https://api-m.sandbox.paypal.com");
  expect(missingPayPalSettings()).toEqual([]);
  expect(isPayPalConfigured()).toBe(true);
});

test("live is live only when spelled exactly", () => {
  set({ ...ALL, PAYPAL_ENV: "live" });
  expect(paypalApiBase()).toBe("https://api-m.paypal.com");
  expect(isPayPalConfigured()).toBe(true);
  for (const value of ["LIVE", "live ", "production", ""]) {
    set({ ...ALL, PAYPAL_ENV: value });
    expect(paypalEnvironment(), value).toBeNull();
    expect(isPayPalConfigured(), value).toBe(false);
  }
});

test("sandbox still counts with other casing or spaces, as it did", () => {
  for (const value of ["Sandbox", " sandbox ", "SANDBOX"]) {
    set({ ...ALL, PAYPAL_ENV: value });
    expect(paypalEnvironment(), value).toBe("sandbox");
  }
});

test("no PAYPAL_ENV: off, and no PayPal address to call", () => {
  set({ ...ALL, PAYPAL_ENV: undefined });
  delete process.env.PAYPAL_ENV;
  expect(missingPayPalSettings()).toEqual(["PAYPAL_ENV"]);
  expect(isPayPalConfigured()).toBe(false);
  expect(() => paypalApiBase()).toThrow(/PAYPAL_ENV/);
});

test("no webhook id: off, and a webhook is never verified", async () => {
  set(ALL);
  delete process.env.PAYPAL_WEBHOOK_ID;
  expect(missingPayPalSettings()).toEqual(["PAYPAL_WEBHOOK_ID"]);
  expect(isPayPalConfigured()).toBe(false);
  await expect(verifyWebhook(new Headers(), {})).rejects.toThrow(/PAYPAL_WEBHOOK_ID/);
});

test("what's missing is named, never a value", () => {
  set({ PAYPAL_CLIENT_SECRET: "top-secret" });
  const logged: string[] = [];
  const error = console.error;
  console.error = (...args: unknown[]) => void logged.push(args.join(" "));
  try {
    expect(isPayPalConfigured()).toBe(false);
  } finally {
    console.error = error;
  }
  expect(missingPayPalSettings()).toEqual(["PAYPAL_ENV", "PAYPAL_CLIENT_ID", "PAYPAL_WEBHOOK_ID"]);
  expect(logged.join("\n")).toContain("PAYPAL_ENV, PAYPAL_CLIENT_ID, PAYPAL_WEBHOOK_ID");
  expect(logged.join("\n")).not.toContain("top-secret");
});
