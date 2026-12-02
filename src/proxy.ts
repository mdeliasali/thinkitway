import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

/**
 * Next.js 16 calls middleware "proxy". This is the optimistic auth gate:
 * it keeps unauthenticated browsers out of the dashboard and returns 401 for
 * unauthenticated API calls. Route handlers still re-check with
 * `requireAdmin()` — the proxy is a convenience, not the only line of defence.
 */

/** Paths reachable without a session cookie. Everything else needs one. */
const PUBLIC_PATHS = new Set([
  "/login",
  "/api", // service description
  "/api/health", // uptime probe, no product data
  "/api/auth/login",
  "/api/auth/logout",
  "/api/webhook", // Meta calls this; it verifies its own signature
  "/opengraph-image", // public page preview image
]);

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname.replace(/\/$/, "") || "/");
}

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const authenticated = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  // /login is the only public page: bounce signed-in users back to the app.
  if (pathname === "/login") {
    return authenticated
      ? NextResponse.redirect(new URL("/", request.url))
      : NextResponse.next();
  }

  if (isPublic(pathname)) return NextResponse.next();

  if (!authenticated) {
    if (pathname.startsWith("/api")) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|txt|xml|webmanifest)$).*)",
  ],
};
