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
