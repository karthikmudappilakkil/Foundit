import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const COOKIE_NAME = "foundit_session";

// Public path prefixes that do not require authentication
const PUBLIC_PAGE_PATHS = ["/login"];
const PUBLIC_API_PATHS = [
  "/api/auth/google",
  "/api/auth/google/callback",
  "/api/auth/me",
  "/api/auth/logout",
  "/api/auth/demo-login",
];

function isStaticAsset(pathname: string): boolean {
  // STRICT SECURITY GUARD: Never treat API endpoints or admin routes as static assets
  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/login")
  ) {
    return false;
  }

  return (
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/static/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/favicon.ico" ||
    pathname === "/favicon.svg" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/manifest.json" ||
    pathname === "/sw.js" ||
    pathname === "/offline.html" ||
    pathname === "/BUILD_ID" ||
    pathname.endsWith(".webmanifest") ||
    pathname.endsWith(".png") ||
    pathname.endsWith(".jpg") ||
    pathname.endsWith(".jpeg") ||
    pathname.endsWith(".svg") ||
    pathname.endsWith(".webp") ||
    pathname.endsWith(".css") ||
    pathname.endsWith(".js")
  );
}

interface SessionPayload {
  userId?: string;
  role?: string;
  email?: string;
}

async function verifyToken(token: string): Promise<{ valid: boolean; payload?: SessionPayload }> {
  try {
    const secretStr = process.env.SESSION_SECRET;
    if (!secretStr) return { valid: false };
    const secret = new TextEncoder().encode(secretStr);
    const { payload } = await jwtVerify(token, secret);
    if (!payload?.userId) return { valid: false };
    return {
      valid: true,
      payload: {
        userId: payload.userId as string,
        role: payload.role as string,
        email: payload.email as string,
      },
    };
  } catch {
    return { valid: false };
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 1. Allow internal assets and static files
  if (isStaticAsset(pathname)) {
    return NextResponse.next();
  }

  // 2. Allow public authentication API endpoints
  if (PUBLIC_API_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return NextResponse.next();
  }

  // 3. Inspect session cookie
  const token = req.cookies.get(COOKIE_NAME)?.value;
  const { valid: isAuthenticated, payload: sessionUser } = token
    ? await verifyToken(token)
    : { valid: false };

  // 4. Handle unauthenticated visitors
  if (!isAuthenticated) {
    // If requesting a protected API endpoint, return clean HTTP 401
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    // If already on the public login page, allow access
    if (PUBLIC_PAGE_PATHS.includes(pathname)) {
      return NextResponse.next();
    }

    // Otherwise, redirect protected page access to /login with returnUrl
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("returnUrl", pathname + req.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  // 5. Handle authenticated users visiting /login
  if (PUBLIC_PAGE_PATHS.includes(pathname)) {
    const returnUrl = req.nextUrl.searchParams.get("returnUrl");
    const safeReturn = returnUrl && returnUrl.startsWith("/") && !returnUrl.startsWith("//") ? returnUrl : "/";
    const destUrl = req.nextUrl.clone();
    destUrl.pathname = safeReturn;
    destUrl.search = "";
    return NextResponse.redirect(destUrl);
  }

  // 6. Enforce role isolation for administrator routes & APIs
  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
  const isAdminApiPath = pathname.startsWith("/api/admin/");

  if (isAdminPath || isAdminApiPath) {
    if (sessionUser?.role !== "admin") {
      if (isAdminApiPath) {
        return NextResponse.json(
          { error: "Campus administrator authorization required" },
          { status: 403 }
        );
      }
      const profileUrl = req.nextUrl.clone();
      profileUrl.pathname = "/profile";
      profileUrl.searchParams.set("error", "admin_required");
      return NextResponse.redirect(profileUrl);
    }
  }

  // 7. Authenticated user accessing permitted resource: proceed
  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
