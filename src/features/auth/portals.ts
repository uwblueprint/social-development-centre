export type Portal = "member" | "admin";

export const portals = {
  // Members don't sign in. Anything still sent to the member sign-in lands on the admin one.
  member: { signInPath: "/login/admin", homePath: "/" },
  // Admins is the admin home until the admin portal lands.
  admin: { signInPath: "/login/admin", homePath: "/admin/people" },
} satisfies Record<Portal, { signInPath: string; homePath: string }>;

export function isPortal(value: unknown): value is Portal {
  return value === "member" || value === "admin";
}

/**
 * `path` if it's an admin page to return to after signing in, else undefined. Only same-site /admin
 * paths, so a crafted link can't send someone to another site.
 */
export function safeAdminPath(path: string | null | undefined): string | undefined {
  if (!path || !path.startsWith("/admin") || path.includes("\\")) return undefined;
  // Checked as the browser will read it: ".." segments resolved, and the tabs and newlines a URL drops removed.
  let url: URL;
  try {
    url = new URL(path, "http://site.invalid");
  } catch {
    return undefined;
  }
  const { pathname } = url;
  if (url.origin !== "http://site.invalid" || !(pathname === "/admin" || pathname.startsWith("/admin/")) || pathname.includes("//") || pathname.includes("..")) {
    return undefined;
  }
  return pathname + url.search + url.hash;
}

/**
 * Static files under `public/` that pages load. They are not secrets, and gating them breaks pages:
 * `next/image` fetches the file back through the proxy, gets the sign-in redirect instead of a PNG and
 * renders nothing, so the intake letter loses its logos and the 404 its illustration.
 */
/** Where signed-out visitors are sent to sign in: the admin portal, the old member pages, and everything served to admins. */
const PRIVATE = ["/admin", "/membership", "/api", "/documentation-assets", "/design", "/prototypes"];

const PUBLIC_ASSETS = ["/brand/", "/illustrations/"];

/**
 * The admin portal, the old member pages and the admin APIs need an admin session. Open to anyone: the sign-in pages, /auth, /goodbye, /refer, /survey, /unsubscribe, /cancel, /update-payment, public assets, the intake form and the join steps,
 * which are deliberately open to anyone with the link (docs/decisions/intake-form.md), and addresses that don't exist.
 */
export function signInPathFor(pathname: string): string | null {
  if (pathname.startsWith("/login") || pathname.startsWith("/auth/") || pathname.startsWith("/intake-form")) return null;
  if (pathname === "/api/intake/page-visits") return null;
  // Vercel cron, which has no session; the route checks CRON_SECRET itself.
  if (pathname === "/api/automatic-emails/run") return null;
  // PayPal's webhooks, which have no session; the route asks PayPal to verify each one itself.
  if (pathname === "/api/webhooks/paypal") return null;
  // The goodbye screen is shown to someone who has just left and is signed out.
  if (pathname === "/goodbye") return null;
  // A member's referral link from an email: the token in the URL is the proof (docs/backend/referrals.md).
  if (pathname.startsWith("/refer/")) return null;
  // A Community survey link from an email: the invite token is the proof (docs/backend/community-survey.md).
  if (pathname.startsWith("/survey/")) return null;
  // Every email's Unsubscribe link: the person token is the proof, and CASL needs it to work without
  // signing in (docs/backend/unsubscribe.md).
  if (pathname.startsWith("/unsubscribe/")) return null;
  // The Cancel membership link, on the same person token.
  if (pathname.startsWith("/cancel/")) return null;
  // The payment update link an admin sends after a failed payment: the subscription's update_token is the proof.
  if (pathname.startsWith("/update-payment/")) return null;
  if (pathname === "/join" || pathname.startsWith("/join/")) return null;
  if (PUBLIC_ASSETS.some((prefix) => pathname.startsWith(prefix))) return null;
  // Anything else that isn't ours to protect is left to show the "page not found" screen: a stranger who
  // mistypes a public address shouldn't land on the staff sign-in page.
  return PRIVATE.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)) || pathname === "/" ? portals.admin.signInPath : null;
}
