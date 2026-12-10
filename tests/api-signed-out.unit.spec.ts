import { expect, test } from "@playwright/test";
import { createRequire } from "node:module";
import { NextRequest } from "next/server";
import type { updateSession as UpdateSession } from "../src/lib/supabase/proxy";

const load = createRequire(__filename);
const KEYS = { NEXT_PUBLIC_SUPABASE_URL: "http://supabase.invalid", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-key" };
const saved = Object.keys(KEYS).map((k) => [k, process.env[k]] as const);
const modules = ["../src/lib/demoData", "../src/lib/supabase/proxy"].map((m) => load.resolve(m));
const forget = () => modules.forEach((m) => delete load.cache[m]);

let updateSession: typeof UpdateSession;
test.beforeAll(() => {
  Object.assign(process.env, KEYS);
  forget();
  ({ updateSession } = load("../src/lib/supabase/proxy") as { updateSession: typeof UpdateSession });
});
test.afterAll(() => {
  for (const [k, v] of saved) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  forget();
});

const run = (path: string, method = "GET") =>
  updateSession(new NextRequest(new URL(path, "http://localhost:3000"), { method }));

test("a signed-out request to a private API gets 401 JSON, not the sign-in page", async () => {
  for (const [path, method] of [
    ["/api/admin-search", "GET"],
    ["/api/automatic-emails/trash", "POST"],
    ["/api/outbox/commit", "POST"],
    ["/api/whatever", "GET"],
    ["/api", "GET"],
  ]) {
    const res = await run(path, method);
    expect(res.status, path).toBe(401);
    expect(res.headers.get("location"), path).toBeNull();
    expect(await res.json(), path).toEqual({ error: "Unauthorized" });
  }
});

test("public APIs pass straight through when signed out", async () => {
  for (const [path, method] of [
    ["/api/webhooks/paypal", "POST"],
    ["/api/automatic-emails/run", "GET"],
    ["/api/intake/page-visits", "POST"],
  ]) {
    const res = await run(path, method);
    expect(res.status, path).toBe(200);
    expect(res.headers.get("location"), path).toBeNull();
    expect(res.headers.get("x-middleware-next"), path).toBe("1");
  }
});

test("signed-out pages still go to sign-in", async () => {
  const res = await run("/admin/people");
  expect(res.status).toBe(307);
  expect(new URL(res.headers.get("location")!).pathname).toBe("/login/admin");
});

test("signed out, the front door still goes to sign-in", async () => {
  const res = await run("/");
  expect(res.status).toBe(307);
  expect(new URL(res.headers.get("location")!).pathname).toBe("/login/admin");
});

test("signed out, the retired member pages are not sent to sign-in", async () => {
  for (const path of ["/membership/thanks", "/tiers"]) {
    const res = await run(path);
    expect(res.status, path).toBe(200);
    expect(res.headers.get("location"), path).toBeNull();
  }
});
