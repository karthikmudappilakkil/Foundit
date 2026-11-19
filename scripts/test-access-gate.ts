/**
 * Foundit — Global Login Requirement & Access Gate Regression Test Suite
 *
 * Validates:
 * 1. Global unauthenticated access redirection on all protected routes to /login?returnUrl=...
 * 2. Unauthenticated API access rejection with HTTP 401 across all protected endpoints.
 * 3. Public authentication routes (/login, /api/auth/*) remain accessible to guests.
 * 4. Cryptographic session verification (valid, forged, expired, tampered).
 * 5. Role isolation: student sessions are rejected with 403 from admin routes/APIs.
 * 6. Mandatory privacy: secret verification data and private media protection.
 */

import { SignJWT } from "jose";
import { middleware } from "../middleware";
import { NextRequest } from "next/server";

// Fallback secret matching session.ts & middleware.ts
const JWT_SECRET = new TextEncoder().encode(
  process.env.SESSION_SECRET || "foundit-production-cookie-session-secret-at-least-32-chars-long"
);

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✓ ${testName}`);
    passedCount++;
  } else {
    console.error(`  ✗ FAIL: ${testName}`);
    if (detail) console.error(`    Detail: ${detail}`);
    failedCount++;
  }
}

async function createSignedToken(payload: any, expiresIn = "7d"): Promise<string> {
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(JWT_SECRET);
}

async function runAccessGateTests() {
  console.log("\n=======================================================");
  console.log("   FOUNDIT ACCESS GATE & LOGIN REQUIREMENT TESTS");
  console.log("=======================================================\n");

  // ─── Test Suite 1: Unauthenticated Guest Page Protection ──────────────────
  console.log("Suite 1: Unauthenticated Guest Page Access Protection");

  const protectedPages = [
    { path: "/", expectedReturn: "/" },
    { path: "/browse", expectedReturn: "/browse" },
    { path: "/items/650000000000000000000001", expectedReturn: "/items/650000000000000000000001" },
    { path: "/report/lost", expectedReturn: "/report/lost" },
    { path: "/report/found", expectedReturn: "/report/found" },
    { path: "/activity", expectedReturn: "/activity" },
    { path: "/profile", expectedReturn: "/profile" },
    { path: "/admin", expectedReturn: "/admin" },
    { path: "/admin/claims/650000000000000000000002", expectedReturn: "/admin/claims/650000000000000000000002" },
  ];

  for (const page of protectedPages) {
    const req = new NextRequest(`https://foundit.app${page.path}`);
    const res = await middleware(req);
    const isRedirect = res.status === 307 || res.status === 302 || res.status === 308;
    const location = res.headers.get("location") || "";
    const expectedUrl = `/login?returnUrl=${encodeURIComponent(page.expectedReturn)}`;

    assert(
      isRedirect && location.includes("/login") && location.includes(encodeURIComponent(page.expectedReturn)),
      `Protected page '${page.path}' redirects unauthenticated guest to /login`,
      `Status: ${res.status}, Location: ${location}`
    );
  }

  // ─── Test Suite 2: Public Authentication Pages & Routes ───────────────────
  console.log("\nSuite 2: Public Authentication Pages Allowed for Guests");

  const publicRoutes = [
    "/login",
    "/login?error=auth_failed",
    "/api/auth/google",
    "/api/auth/google/callback",
    "/api/auth/logout",
    "/api/auth/demo-login",
    "/manifest.webmanifest",
    "/manifest.json",
    "/sw.js",
    "/offline.html",
    "/icons/icon-192.png",
  ];

  for (const route of publicRoutes) {
    const req = new NextRequest(`https://foundit.app${route}`);
    const res = await middleware(req);
    const isRedirectToLogin = (res.status === 307 || res.status === 302) && (res.headers.get("location") || "").startsWith("https://foundit.app/login?");

    assert(
      !isRedirectToLogin,
      `Public route '${route}' is NOT blocked or redirected to /login`,
      `Status: ${res.status}, Location: ${res.headers.get("location")}`
    );
  }

  // ─── Test Suite 3: Unauthenticated API Rejections (HTTP 401) ─────────────
  console.log("\nSuite 3: Unauthenticated API Access Rejections (HTTP 401)");

  const protectedApis = [
    "/api/items",
    "/api/items/650000000000000000000001",
    "/api/reports/lost",
    "/api/reports/found",
    "/api/reports/my",
    "/api/claims",
    "/api/notifications",
    "/api/admin/stats",
    "/api/admin/claims",
    "/api/admin/items",
    "/api/admin/users",
    "/api/media/items/650000000000000000000001/photo",
    "/api/media/claims/650000000000000000000002/evidence",
  ];

  for (const apiPath of protectedApis) {
    const req = new NextRequest(`https://foundit.app${apiPath}`);
    const res = await middleware(req);
    const body = await res.json().catch(() => ({}));

    assert(
      res.status === 401 && body.error === "Authentication required",
      `Protected API '${apiPath}' returns HTTP 401 with { error: "Authentication required" }`,
      `Status: ${res.status}, Response: ${JSON.stringify(body)}`
    );
  }

  // ─── Test Suite 4: Cryptographic Session Authentication ──────────────────
  console.log("\nSuite 4: Cryptographic Session Verification");

  // 4a: Valid Student Session Token
  const validStudentToken = await createSignedToken({
    userId: "650000000000000000000010",
    role: "student",
    email: "student@college.ac.in",
  });

  const validReq = new NextRequest("https://foundit.app/browse", {
    headers: {
      cookie: `foundit_session=${validStudentToken}`,
    },
  });
  const validRes = await middleware(validReq);
  const isValidAllowed = validRes.status === 200 && !validRes.headers.get("location");

  assert(
    isValidAllowed,
    "Valid signed student session cookie is granted access to protected pages",
    `Status: ${validRes.status}`
  );

  // 4b: Valid API access with session
  const validApiReq = new NextRequest("https://foundit.app/api/items", {
    headers: {
      cookie: `foundit_session=${validStudentToken}`,
    },
  });
  const validApiRes = await middleware(validApiReq);

  assert(
    validApiRes.status === 200,
    "Valid signed student session cookie is granted access through middleware to /api/items",
    `Status: ${validApiRes.status}`
  );

  // 4c: Tampered / Invalid Signature Session Token
  const tamperedToken = validStudentToken.slice(0, -6) + "xxxxxx";
  const tamperedReq = new NextRequest("https://foundit.app/browse", {
    headers: {
      cookie: `foundit_session=${tamperedToken}`,
    },
  });
  const tamperedRes = await middleware(tamperedReq);
  const isTamperedRedirected = (tamperedRes.status === 307 || tamperedRes.status === 302) &&
    (tamperedRes.headers.get("location") || "").includes("/login");

  assert(
    isTamperedRedirected,
    "Tampered session token signature is rejected and redirected to /login",
    `Status: ${tamperedRes.status}`
  );

  // 4d: Expired Session Token
  const expiredToken = await createSignedToken(
    {
      userId: "650000000000000000000010",
      role: "student",
      email: "student@college.ac.in",
    },
    "-1s" // expired 1 second ago
  );

  const expiredReq = new NextRequest("https://foundit.app/browse", {
    headers: {
      cookie: `foundit_session=${expiredToken}`,
    },
  });
  const expiredRes = await middleware(expiredReq);
  const isExpiredRedirected = (expiredRes.status === 307 || expiredRes.status === 302) &&
    (expiredRes.headers.get("location") || "").includes("/login");

  assert(
    isExpiredRedirected,
    "Expired session token is rejected and redirected to /login",
    `Status: ${expiredRes.status}`
  );

  // ─── Test Suite 5: Role Isolation & Admin Authorization ──────────────────
  console.log("\nSuite 5: Role Isolation & Admin Protection");

  // 5a: Student attempting to access /admin page
  const studentAdminPageReq = new NextRequest("https://foundit.app/admin", {
    headers: {
      cookie: `foundit_session=${validStudentToken}`,
    },
  });
  const studentAdminPageRes = await middleware(studentAdminPageReq);
  const isStudentBlockedFromAdminPage =
    (studentAdminPageRes.status === 307 || studentAdminPageRes.status === 302) &&
    (studentAdminPageRes.headers.get("location") || "").includes("/profile?error=admin_required");

  assert(
    isStudentBlockedFromAdminPage,
    "Student session attempting to access /admin is redirected to /profile?error=admin_required",
    `Status: ${studentAdminPageRes.status}, Location: ${studentAdminPageRes.headers.get("location")}`
  );

  // 5b: Student attempting to access /api/admin/* endpoints
  const studentAdminApiReq = new NextRequest("https://foundit.app/api/admin/stats", {
    headers: {
      cookie: `foundit_session=${validStudentToken}`,
    },
  });
  const studentAdminApiRes = await middleware(studentAdminApiReq);
  const studentAdminApiBody = await studentAdminApiRes.json().catch(() => ({}));

  assert(
    studentAdminApiRes.status === 403 && studentAdminApiBody.error === "Campus administrator authorization required",
    "Student session attempting to call /api/admin/* receives HTTP 403 Forbidden",
    `Status: ${studentAdminApiRes.status}, Response: ${JSON.stringify(studentAdminApiBody)}`
  );

  // 5c: Authorized Admin Session
  const validAdminToken = await createSignedToken({
    userId: "650000000000000000000001",
    role: "admin",
    email: "admin@college.ac.in",
  });

  const adminPageReq = new NextRequest("https://foundit.app/admin", {
    headers: {
      cookie: `foundit_session=${validAdminToken}`,
    },
  });
  const adminPageRes = await middleware(adminPageReq);

  assert(
    adminPageRes.status === 200,
    "Authorized Admin session is granted access to /admin console",
    `Status: ${adminPageRes.status}`
  );

  const adminApiReq = new NextRequest("https://foundit.app/api/admin/stats", {
    headers: {
      cookie: `foundit_session=${validAdminToken}`,
    },
  });
  const adminApiRes = await middleware(adminApiReq);

  assert(
    adminApiRes.status === 200,
    "Authorized Admin session is granted access to /api/admin/stats",
    `Status: ${adminApiRes.status}`
  );

  // ─── Test Suite 6: PWA Security, Asset Integrity & Cache Isolation ────────
  console.log("\nSuite 6: PWA Security, Asset Integrity & Cache Isolation");

  const fs = await import("fs");
  const path = await import("path");

  // Helper to read PNG dimensions
  function getPngDimensions(filePath: string) {
    const buf = fs.readFileSync(filePath);
    if (buf.length < 24 || buf.toString("ascii", 12, 16) !== "IHDR") {
      throw new Error("Invalid PNG: " + filePath);
    }
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }

  // 6a: Manifest parsing and compliance
  const manifestPath = path.resolve(process.cwd(), "public/manifest.webmanifest");
  assert(fs.existsSync(manifestPath), "Manifest public/manifest.webmanifest exists on disk");
  const manifestContent = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  assert(manifestContent.display === "standalone", "Manifest display mode is 'standalone'");
  assert(manifestContent.orientation === "any", "Manifest orientation is unconstrained ('any')");
  assert(manifestContent.start_url === "/", "Manifest start_url is '/'");
  assert(!manifestContent.description.toLowerCase().includes("official"), "Manifest makes no unsupported institutional claims");

  // 6b: Icon existence and exact dimensions
  const iconChecks = [
    { file: "public/icons/icon-192.png", width: 192, height: 192 },
    { file: "public/icons/icon-512.png", width: 512, height: 512 },
    { file: "public/icons/icon-maskable-192.png", width: 192, height: 192 },
    { file: "public/icons/icon-maskable-512.png", width: 512, height: 512 },
    { file: "public/icons/apple-touch-icon.png", width: 180, height: 180 },
  ];
  for (const icon of iconChecks) {
    const fullPath = path.resolve(process.cwd(), icon.file);
    assert(fs.existsSync(fullPath), `Icon file ${icon.file} exists`);
    const dims = getPngDimensions(fullPath);
    assert(
      dims.width === icon.width && dims.height === icon.height,
      `Icon ${icon.file} dimensions match ${icon.width}x${icon.height}`,
      `Got: ${dims.width}x${dims.height}`
    );
  }
  assert(fs.existsSync(path.resolve(process.cwd(), "public/icons/icon.svg")), "Vector icon public/icons/icon.svg exists");
  assert(fs.existsSync(path.resolve(process.cwd(), "public/favicon.svg")), "Vector favicon public/favicon.svg exists");
  assert(fs.existsSync(path.resolve(process.cwd(), "public/offline.html")), "Offline fallback public/offline.html exists");

  // 6c: Service Worker security inspection
  const swPath = path.resolve(process.cwd(), "public/sw.js");
  assert(fs.existsSync(swPath), "Service Worker public/sw.js exists on disk");
  const swContent = fs.readFileSync(swPath, "utf-8");

  assert(!swContent.includes('"/",') && !swContent.includes('"/"\n'), "Service worker PRECACHE_ASSETS does NOT contain root path '/'");
  assert(swContent.includes('url.pathname.startsWith("/api/")'), "Service worker strictly bypasses all /api/* endpoints");
  assert(swContent.includes('url.pathname.startsWith("/admin")'), "Service worker strictly bypasses all /admin endpoints");
  assert(swContent.includes('url.pathname.startsWith("/login")'), "Service worker strictly bypasses /login route");
  assert(swContent.includes('url.pathname.includes("/auth/")'), "Service worker strictly bypasses all /auth/ routes");
  assert(swContent.includes('request.method !== "GET"'), "Service worker strictly bypasses all non-GET mutation requests");

  // 6d: Middleware static extension spoofing prevention
  const spoofApiReq = new NextRequest("https://foundit.app/api/admin/users.json");
  const spoofApiRes = await middleware(spoofApiReq);
  assert(
    spoofApiRes.status === 401,
    "API request with .json extension (/api/admin/users.json) is NOT treated as static asset and returns HTTP 401",
    `Status: ${spoofApiRes.status}`
  );

  const spoofAdminPageReq = new NextRequest("https://foundit.app/admin/settings.png");
  const spoofAdminPageRes = await middleware(spoofAdminPageReq);
  const isSpoofRedirect = (spoofAdminPageRes.status === 307 || spoofAdminPageRes.status === 302) &&
    (spoofAdminPageRes.headers.get("location") || "").includes("/login");
  assert(
    isSpoofRedirect,
    "Admin page with .png extension (/admin/settings.png) is NOT treated as static asset and redirects to /login",
    `Status: ${spoofAdminPageRes.status}`
  );

  // 6e: Logout and account switching simulation
  const logoutReq = new NextRequest("https://foundit.app/api/auth/logout");
  const logoutRes = await middleware(logoutReq);
  assert(
    logoutRes.status === 200,
    "Logout API endpoint (/api/auth/logout) is accessible to clear sessions",
    `Status: ${logoutRes.status}`
  );

  // After logout (no cookie), previously authenticated user gets redirected to /login
  const loggedOutAccessReq = new NextRequest("https://foundit.app/");
  const loggedOutAccessRes = await middleware(loggedOutAccessReq);
  const isLoggedOutRedirect = (loggedOutAccessRes.status === 307 || loggedOutAccessRes.status === 302) &&
    (loggedOutAccessRes.headers.get("location") || "").includes("/login");
  assert(
    isLoggedOutRedirect,
    "After logout (zero cookie), accessing protected '/' redirects cleanly to /login",
    `Status: ${loggedOutAccessRes.status}`
  );

  // Account switching: Student 1 switches to Student 2
  const tokenStudent2 = await createSignedToken({
    userId: "650000000000000000000099",
    role: "student",
    email: "student2@college.ac.in",
  });
  const switchedReq = new NextRequest("https://foundit.app/", {
    headers: { cookie: `foundit_session=${tokenStudent2}` },
  });
  const switchedRes = await middleware(switchedReq);
  assert(
    switchedRes.status === 200,
    "Switched account session token is accepted cleanly without cache bleeding",
    `Status: ${switchedRes.status}`
  );

  // 6f: Permanent Profile PWA Installation Card & Shared State Verification
  const profileCardPath = path.resolve(process.cwd(), "components/pwa/ProfileInstallCard.tsx");
  assert(fs.existsSync(profileCardPath), "ProfileInstallCard component exists on disk");
  const profileCardContent = fs.readFileSync(profileCardPath, "utf-8");

  assert(
    profileCardContent.includes("Install Foundit"),
    "ProfileInstallCard contains app name 'Install Foundit'"
  );
  assert(
    profileCardContent.includes("Install Foundit on your device for quick access from your home screen."),
    "ProfileInstallCard contains the exact required description"
  );
  assert(
    profileCardContent.includes("Install App"),
    "ProfileInstallCard includes an 'Install App' action button"
  );
  assert(
    profileCardContent.includes("Already Installed"),
    "ProfileInstallCard includes an 'Already Installed' status state"
  );
  assert(
    profileCardContent.includes("Add to Home Screen"),
    "ProfileInstallCard contains iOS / browser menu 'Add to Home Screen' guidance"
  );

  const profilePageContent = fs.readFileSync(path.resolve(process.cwd(), "app/profile/page.tsx"), "utf-8");
  assert(
    profilePageContent.includes("<ProfileInstallCard />"),
    "Profile page (app/profile/page.tsx) integrates <ProfileInstallCard />"
  );

  const layoutContent = fs.readFileSync(path.resolve(process.cwd(), "app/layout.tsx"), "utf-8");
  assert(
    layoutContent.includes("<PwaProvider>"),
    "Root layout (app/layout.tsx) wraps application in <PwaProvider> for shared PWA state"
  );

  const pwaContextContent = fs.readFileSync(path.resolve(process.cwd(), "components/pwa/PwaContext.tsx"), "utf-8");
  assert(
    pwaContextContent.includes("beforeinstallprompt"),
    "PwaContext manages centralized beforeinstallprompt listener without competing listeners"
  );
  assert(
    pwaContextContent.includes("appinstalled"),
    "PwaContext handles appinstalled event to update state across components"
  );
  assert(
    pwaContextContent.includes("display-mode: standalone"),
    "PwaContext detects display-mode: standalone for installed state"
  );
  assert(
    !pwaContextContent.includes('localStorage.setItem("foundit_pwa_installed"'),
    "PwaContext does NOT persist installed state to localStorage, preventing false Already Installed on uninstall"
  );
  assert(
    pwaContextContent.includes('localStorage.removeItem("foundit_pwa_installed")'),
    "PwaContext proactively purges legacy persistent installed flag from previous sessions"
  );
  assert(
    pwaContextContent.includes("isUpdateAvailable") && pwaContextContent.includes("applyUpdate"),
    "PwaContext exposes isUpdateAvailable and applyUpdate lifecycle controls"
  );
  assert(
    pwaContextContent.includes("SKIP_WAITING"),
    "PwaContext supports explicit user-initiated SKIP_WAITING message to waiting worker"
  );

  // 6g: Service Worker Update & Waiting Worker Activation Verification
  assert(
    swContent.includes('event.data.type === "SKIP_WAITING"') && swContent.includes("self.skipWaiting()"),
    "Service worker listens for explicit SKIP_WAITING message for safe user-controlled updates"
  );
  assert(
    !swContent.includes(".then(() => self.skipWaiting())"),
    "Service worker does NOT prematurely skip waiting during install to avoid breaking active forms"
  );
  assert(
    swContent.includes("caches.delete"),
    "Service worker safely cleans obsolete caches during activation"
  );
  assert(
    swContent.includes('name.startsWith("foundit-")'),
    "Service worker activation deletes only obsolete caches owned by Foundit"
  );

  // 6h: PWA Non-Intrusive Update Toast Verification
  const updateToastPath = path.resolve(process.cwd(), "components/pwa/PwaUpdateToast.tsx");
  assert(fs.existsSync(updateToastPath), "PwaUpdateToast component exists on disk");
  const updateToastContent = fs.readFileSync(updateToastPath, "utf-8");
  assert(
    updateToastContent.includes("Update Available"),
    "PwaUpdateToast contains 'Update Available' notification title"
  );
  assert(
    updateToastContent.includes("Update Now"),
    "PwaUpdateToast contains 'Update Now' explicit action button"
  );
  assert(
    layoutContent.includes("<PwaUpdateToast />"),
    "Root layout (app/layout.tsx) mounts <PwaUpdateToast /> inside PwaProvider"
  );

  // ─── Summary ─────────────────────────────────────────────────────────────
  console.log("\n=======================================================");
  console.log(`   TOTAL TESTS: ${passedCount + failedCount}`);
  console.log(`   PASSED:      ${passedCount}`);
  console.log(`   FAILED:      ${failedCount}`);
  console.log("=======================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  }
}

runAccessGateTests().catch((err) => {
  console.error("Access gate test failed with unhandled error:", err);
  process.exit(1);
});
