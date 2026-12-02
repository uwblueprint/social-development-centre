import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { portals, safeAdminPath, signInPathFor } from "@/features/auth/portals";
import { NO_BACKEND } from "@/lib/demoData";

export async function updateSession(request: NextRequest) {
  // Lets people work on UI locally without Supabase credentials; production always enforces auth.
  if (NO_BACKEND) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Signed-out visitors go to their portal's sign-in page. Pages still check roles themselves.
  const { data } = await supabase.auth.getClaims();
  const signInPath = signInPathFor(request.nextUrl.pathname);
  // A server action posted after the session ran out is left to answer for itself (each one checks the
  // session and sends the admin to sign in): redirecting the POST here reaches the page as a failed save.
  const { pathname } = request.nextUrl;
  const serverAction =
    request.method === "POST" &&
    request.headers.has("next-action") &&
    !pathname.startsWith("/api/") &&
    !pathname.startsWith("/documentation-assets");
  if (!data?.claims && signInPath && !serverAction) {
    // A fetch would follow a redirect to the sign-in page and read its 200 as success.
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = new URL(signInPath, request.url);
    // Admins come back to the page they asked for after signing in.
    const next = request.nextUrl.pathname + request.nextUrl.search;
    if (signInPath === portals.admin.signInPath && safeAdminPath(next) && next !== portals.admin.homePath) {
      url.searchParams.set("next", next);
    }
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

