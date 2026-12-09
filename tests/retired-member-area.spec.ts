import { expect, test } from "@playwright/test";

test("the old member pages are gone", async ({ request }) => {
  for (const path of ["/tiers", "/membership/thanks"]) {
    expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
  }
});

test("/login goes to the admin sign-in page", async ({ request }) => {
  const res = await request.get("/login", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers().location).toBe("/login/admin");
});

test("/ redirects to the admin portal or the join page, never to a sign-in page", async ({ request }) => {
  const res = await request.get("/", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(["/admin", "/join"]).toContain(res.headers().location);
});
