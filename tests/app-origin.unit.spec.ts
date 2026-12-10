import "./db/serverOnly";
import { expect, test } from "@playwright/test";
import { appOrigin } from "@/lib/appOrigin";

/* Unit tests (no browser, no network): APP_ORIGIN replaces the request's address only when it's a usable one. */

const saved = process.env.APP_ORIGIN;
const REQUEST = "https://preview.example.test";
const withEnv = (value: string | undefined) => {
  if (value === undefined) delete process.env.APP_ORIGIN;
  else process.env.APP_ORIGIN = value;
  return appOrigin(REQUEST);
};

test.describe.configure({ mode: "serial" });
test.afterAll(() => {
  if (saved === undefined) delete process.env.APP_ORIGIN;
  else process.env.APP_ORIGIN = saved;
});

test("unset or blank: the request's address, untouched", () => {
  expect(withEnv(undefined)).toBe(REQUEST);
  expect(withEnv("")).toBe(REQUEST);
  expect(withEnv("   ")).toBe(REQUEST);
  delete process.env.APP_ORIGIN;
  expect(appOrigin(null)).toBeNull();
});

test("set: APP_ORIGIN wins, even with no request address", () => {
  expect(withEnv("https://potluck.example.org")).toBe("https://potluck.example.org");
  expect(withEnv("http://localhost:3000")).toBe("http://localhost:3000");
  expect(appOrigin(null)).toBe("http://localhost:3000");
});

test("trimmed to the origin: spaces, a trailing slash and a path are dropped", () => {
  expect(withEnv("  https://potluck.example.org/  ")).toBe("https://potluck.example.org");
  expect(withEnv("https://potluck.example.org/join?x=1#top")).toBe("https://potluck.example.org");
});

test("malformed or not http(s): falls back instead of throwing", () => {
  for (const value of ["potluck.example.org", "not a url", "https://", "ftp://potluck.example.org", "mailto:a@example.org", "javascript:alert(1)"]) {
    expect(withEnv(value), value).toBe(REQUEST);
  }
});
