import { expect, test } from "@playwright/test";
import { safeAdminPath } from "../src/features/auth/portals";

test("keeps a path inside the admin portal", () => {
  for (const path of ["/admin", "/admin/people", "/admin/people?person=1&tab=notes", "/admin/payments?tab=transactions#top"]) {
    expect(safeAdminPath(path), path).toBe(path);
  }
});

test("refuses anything that leaves the admin portal or the site", () => {
  for (const path of [
    null,
    undefined,
    "",
    "/",
    "/join",
    "/administrator",
    "//evil.example/admin",
    "/admin//evil.example",
    "/admin\\evil.example",
    "https://evil.example/admin",
    "/admin/../join",
    "/admin/..%09/..%09/join",
    "/admin/..\t/..\t/join",
    "/admin/%2e%2e/join",
    "/admin/people/../../join",
  ]) {
    expect(safeAdminPath(path), String(path)).toBeUndefined();
  }
});

test("a path that stays inside after resolving is returned resolved", () => {
  expect(safeAdminPath("/admin/people/../tags")).toBe("/admin/tags");
});
