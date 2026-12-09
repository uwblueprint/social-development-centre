import { expect, test } from "@playwright/test";
import { signInPathFor } from "../src/features/auth/portals";

test("the admin portal and admin APIs ask for sign-in", () => {
  for (const path of ["/admin", "/admin/people", "/admin/whatever", "/api/admin-search", "/api/outbox/commit", "/documentation-assets/a.png", "/design/membership", "/prototypes/x"]) {
    expect(signInPathFor(path), path).toBe("/login/admin");
  }
});

test("public pages and the endpoints that check themselves stay open", () => {
  for (const path of [
    "/",
    "/login",
    "/login/admin",
    "/auth/confirm",
    "/join",
    "/join/thank-you",
    "/intake-form/sdc-members",
    "/refer/abc",
    "/survey/abc",
    "/unsubscribe/abc",
    "/unsubscribe/abc/one-click",
    "/cancel/abc",
    "/update-payment/abc",
    "/goodbye",
    "/api/intake/page-visits",
    "/api/automatic-emails/run",
    "/api/webhooks/paypal",
    "/brand/logo.png",
  ]) {
    expect(signInPathFor(path), path).toBeNull();
  }
});

test("an address that doesn't exist shows page not found, not the staff sign-in", () => {
  for (const path of ["/joinn", "/xyz", "/membership/thanks", "/tiers", "/refer", "/survey", "/unsubscribe", "/administrator", "/apiary"]) {
    expect(signInPathFor(path), path).toBeNull();
  }
});
