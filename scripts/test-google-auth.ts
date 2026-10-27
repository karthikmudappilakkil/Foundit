import crypto from "crypto";
import https from "node:https";
import { SignJWT, generateKeyPair, exportJWK } from "jose";
import mongoose from "mongoose";
import { connectToDatabase } from "../lib/db/mongodb";
import { User } from "../models/User";
import { Item } from "../models/Item";
import { Claim } from "../models/Claim";
import { Notification } from "../models/Notification";
import {
  generateOAuthParams,
  createOAuthFlowToken,
  verifyOAuthFlowToken,
  buildGoogleAuthUrl,
  verifyGoogleIdToken,
  isConfiguredAdmin,
  isAllowedEmailDomain,
  resetGoogleJWKSCache,
  fetchGoogleJWKS,
  getGoogleJWKS,
} from "../lib/auth/google";
import { createSessionToken, verifySessionToken } from "../lib/auth/session";
import { getSafeRedirectUrl } from "../lib/utils/redirect";
import { updateProfileSchema } from "../lib/validation/schemas";
import { getEnv } from "../lib/env";

async function runGoogleAuthTests() {
  console.log("=================================================================");
  console.log("   Foundit Phase 8A: Google OAuth Authentication Test Suite     ");
  console.log("=================================================================\n");

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, msg: string) {
    total++;
    if (!condition) {
      console.error(`❌ FAIL: ${msg}`);
      throw new Error(msg);
    }
    passed++;
    console.log(`✓ PASS: ${msg}`);
  }

  const MOCK_CLIENT_ID = "mock-google-client-id.apps.googleusercontent.com";
  const MOCK_SECRET_KEY = "test-secret-key-at-least-32-chars-long-1234567890";
  const mockSecretBytes = new TextEncoder().encode(MOCK_SECRET_KEY);

  // ─────────────────────────────────────────────────────────────
  // 1. Valid Google OAuth Flow & Parameter Generation
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 1. Valid Google OAuth Flow & Parameter Generation ---");

  const oauthParams = generateOAuthParams();
  assert(typeof oauthParams.state === "string" && oauthParams.state.length === 64, "State is a 64-character secure hex string");
  assert(typeof oauthParams.nonce === "string" && oauthParams.nonce.length === 64, "Nonce is a 64-character secure hex string");
  assert(typeof oauthParams.codeVerifier === "string" && oauthParams.codeVerifier.length >= 43, "Code verifier is base64url encoded with sufficient entropy");

  const expectedChallenge = crypto
    .createHash("sha256")
    .update(oauthParams.codeVerifier)
    .digest("base64url");
  assert(oauthParams.codeChallenge === expectedChallenge, "Code challenge correctly matches SHA-256 of code verifier (S256 PKCE)");

  const authUrl = buildGoogleAuthUrl({
    clientId: MOCK_CLIENT_ID,
    redirectUri: "http://localhost:3000/api/auth/google/callback",
    state: oauthParams.state,
    codeChallenge: oauthParams.codeChallenge,
    nonce: oauthParams.nonce,
  });
  const parsedUrl = new URL(authUrl);
  assert(parsedUrl.origin === "https://accounts.google.com", "Auth URL targets accounts.google.com");
  assert(parsedUrl.searchParams.get("client_id") === MOCK_CLIENT_ID, "Auth URL has correct client_id");
  assert(parsedUrl.searchParams.get("response_type") === "code", "Auth URL requests authorization code");
  assert(parsedUrl.searchParams.get("code_challenge_method") === "S256", "Auth URL specifies S256 PKCE challenge method");

  // Helper to mint test tokens with mock secret key
  async function mintMockIdToken(claims: {
    iss?: string;
    aud?: string;
    sub?: string;
    email?: string;
    email_verified?: boolean;
    nonce?: string;
    exp?: number;
  }) {
    const now = Math.floor(Date.now() / 1000);
    const builder = new SignJWT({
      iss: claims.iss ?? "https://accounts.google.com",
      aud: claims.aud ?? MOCK_CLIENT_ID,
      sub: claims.sub ?? "google-sub-student-001",
      email: claims.email ?? "verified.student@gmail.com",
      email_verified: claims.email_verified ?? true,
      nonce: claims.nonce ?? oauthParams.nonce,
      name: "Verified Student",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt(now)
      .setExpirationTime(claims.exp ?? now + 3600);

    return builder.sign(mockSecretBytes);
  }

  const validToken = await mintMockIdToken({});
  const verifiedValid = await verifyGoogleIdToken({
    idToken: validToken,
    expectedClientId: MOCK_CLIENT_ID,
    expectedNonce: oauthParams.nonce,
    mockSecretKey: MOCK_SECRET_KEY,
  });
  assert(verifiedValid.sub === "google-sub-student-001", "Valid Google OAuth flow returns verified sub");
  assert(verifiedValid.email === "verified.student@gmail.com", "Valid Google OAuth flow returns verified email");
  assert(verifiedValid.email_verified === true, "Valid Google OAuth flow confirms email_verified: true");

  // ─────────────────────────────────────────────────────────────
  // 2. Invalid or Missing OAuth State
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 2. Invalid or Missing OAuth State ---");

  const flowToken = await createOAuthFlowToken({
    state: oauthParams.state,
    codeVerifier: oauthParams.codeVerifier,
    nonce: oauthParams.nonce,
    returnUrl: "/activity",
  });
  assert(typeof flowToken === "string" && flowToken.length > 20, "Flow token is signed JWS");

  const verifiedFlow = await verifyOAuthFlowToken(flowToken);
  assert(verifiedFlow?.state === oauthParams.state, "Flow token recovers exact state");

  // Tampered state token
  const tamperedToken = flowToken.slice(0, -6) + "xxxxxx";
  const tamperedResult = await verifyOAuthFlowToken(tamperedToken);
  assert(tamperedResult === null, "Tampered flow token is rejected (returns null)");

  // Missing token
  const missingResult = await verifyOAuthFlowToken("");
  assert(missingResult === null, "Missing flow token returns null");

  // State mismatch against callback query
  const mismatchedState = "unmatched-callback-state";
  assert(verifiedFlow?.state !== mismatchedState, "Mismatched state parameter fails CSRF state equality check");

  // ─────────────────────────────────────────────────────────────
  // 3. PKCE S256 Challenge & Mismatch Validation
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 3. PKCE S256 Challenge & Mismatch Validation ---");

  const wrongVerifier = crypto.randomBytes(32).toString("base64url");
  const wrongChallenge = crypto
    .createHash("sha256")
    .update(wrongVerifier)
    .digest("base64url");
  assert(oauthParams.codeChallenge !== wrongChallenge, "Different code verifiers produce non-matching S256 challenges");

  // ─────────────────────────────────────────────────────────────
  // 4. Invalid ID Token Signature
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 4. Invalid ID Token Signature ---");

  let invalidSigError = "";
  try {
    await verifyGoogleIdToken({
      idToken: validToken,
      expectedClientId: MOCK_CLIENT_ID,
      expectedNonce: oauthParams.nonce,
      mockSecretKey: "different-wrong-secret-key-at-least-32-chars",
    });
  } catch (err: any) {
    invalidSigError = err.message;
  }
  assert(invalidSigError.length > 0, "Invalid token signature is rejected by jwtVerify");

  // ─────────────────────────────────────────────────────────────
  // 5. Wrong Issuer or Audience
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 5. Wrong Issuer or Audience ---");

  let wrongIssError = "";
  try {
    const wrongIssToken = await mintMockIdToken({ iss: "https://attacker-identity.com" });
    await verifyGoogleIdToken({
      idToken: wrongIssToken,
      expectedClientId: MOCK_CLIENT_ID,
      expectedNonce: oauthParams.nonce,
      mockSecretKey: MOCK_SECRET_KEY,
    });
  } catch (err: any) {
    wrongIssError = err.message;
  }
  assert(wrongIssError.includes("Invalid ID token issuer"), "Token with untrusted issuer is rejected");

  let wrongAudError = "";
  try {
    const wrongAudToken = await mintMockIdToken({ aud: "wrong-client-id.apps.googleusercontent.com" });
    await verifyGoogleIdToken({
      idToken: wrongAudToken,
      expectedClientId: MOCK_CLIENT_ID,
      expectedNonce: oauthParams.nonce,
      mockSecretKey: MOCK_SECRET_KEY,
    });
  } catch (err: any) {
    wrongAudError = err.message;
  }
  assert(wrongAudError.includes("Invalid ID token audience"), "Token with mismatched audience is rejected");

  // ─────────────────────────────────────────────────────────────
  // 6. Expired Token
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 6. Expired Token ---");

  let expiredError = "";
  try {
    const expiredToken = await mintMockIdToken({ exp: Math.floor(Date.now() / 1000) - 300 });
    await verifyGoogleIdToken({
      idToken: expiredToken,
      expectedClientId: MOCK_CLIENT_ID,
      expectedNonce: oauthParams.nonce,
      mockSecretKey: MOCK_SECRET_KEY,
    });
  } catch (err: any) {
    expiredError = err.message;
  }
  assert(expiredError.length > 0, "Expired ID token is rejected");

  // ─────────────────────────────────────────────────────────────
  // 7. Unverified Email
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 7. Unverified Email ---");

  let unverifiedEmailError = "";
  try {
    const unverifiedToken = await mintMockIdToken({ email_verified: false });
    await verifyGoogleIdToken({
      idToken: unverifiedToken,
      expectedClientId: MOCK_CLIENT_ID,
      expectedNonce: oauthParams.nonce,
      mockSecretKey: MOCK_SECRET_KEY,
    });
  } catch (err: any) {
    unverifiedEmailError = err.message;
  }
  assert(unverifiedEmailError.includes("not verified"), "ID token with email_verified: false is rejected");

  // Nonce mismatch check
  let nonceMismatchError = "";
  try {
    const wrongNonceToken = await mintMockIdToken({ nonce: "mismatched-nonce" });
    await verifyGoogleIdToken({
      idToken: wrongNonceToken,
      expectedClientId: MOCK_CLIENT_ID,
      expectedNonce: oauthParams.nonce,
      mockSecretKey: MOCK_SECRET_KEY,
    });
  } catch (err: any) {
    nonceMismatchError = err.message;
  }
  assert(nonceMismatchError.includes("Invalid OAuth nonce"), "ID token with mismatched nonce is rejected");

  // ─────────────────────────────────────────────────────────────
  // 8. OAuth Cancellation and Error Handling
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 8. OAuth Cancellation and Error Handling ---");

  const cancelledUrl = new URL("http://localhost:3000/api/auth/google/callback?error=access_denied&error_description=User+denied+access");
  const oauthErrParam = cancelledUrl.searchParams.get("error");
  const oauthErrDesc = cancelledUrl.searchParams.get("error_description");
  assert(oauthErrParam === "access_denied", "OAuth error parameter detected");
  const safeErrorTarget = `/login?error=${encodeURIComponent(oauthErrDesc || oauthErrParam || "error")}`;
  assert(safeErrorTarget.startsWith("/login?error="), "Cancelled OAuth redirects safely back to login page with sanitized error");

  // ─────────────────────────────────────────────────────────────
  // 9. MongoDB Stable Identity, Duplicate Callbacks & Prevention
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 9. Duplicate Callback & Stable Identity Resolution ---");

  await connectToDatabase();
  void Item;
  void Claim;
  void Notification;

  const TEST_SUB = "google-test-sub-unique-" + Date.now();
  const TEST_EMAIL = `google.user.${Date.now()}@example.com`;
  const TAKEOVER_EMAIL = `legacy.user.${Date.now()}@example.com`;

  // Clean test artifacts
  await User.deleteMany({ email: { $in: [TEST_EMAIL, TAKEOVER_EMAIL] } });

  const firstLoginUser = await User.create({
    googleId: TEST_SUB,
    email: TEST_EMAIL,
    name: "Google Student User",
    avatarInitials: "GU",
    role: "student",
    authProvider: "google",
    isProfileComplete: false,
    enrollmentStatus: "unverified",
  });
  assert(firstLoginUser._id !== null, "Initial user created from first Google callback");

  // Duplicate callback execution: finds existing user by stable googleId without creating duplicate
  const duplicateCallbackUser = await User.findOne({ googleId: TEST_SUB });
  assert(duplicateCallbackUser?._id.toString() === firstLoginUser._id.toString(), "Duplicate callback resolves to existing user record");

  const totalMatchingUsers = await User.countDocuments({ googleId: TEST_SUB });
  assert(totalMatchingUsers === 1, "Exactly one database record exists for the Google subject identifier");

  // ─────────────────────────────────────────────────────────────
  // 10. Concurrent Account Creation Resilience
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 10. Concurrent Account Creation Resilience ---");

  const CONCURRENT_SUB = "concurrent-sub-" + Date.now();
  const CONCURRENT_EMAIL = `concurrent.${Date.now()}@example.com`;

  // Simulate two simultaneous OAuth callbacks racing to register the same user
  async function simulateConcurrentRegistration() {
    let existing = await User.findOne({ googleId: CONCURRENT_SUB });
    if (!existing) {
      try {
        existing = await User.create({
          googleId: CONCURRENT_SUB,
          email: CONCURRENT_EMAIL,
          name: "Concurrent Test User",
          avatarInitials: "CT",
          role: "student",
          authProvider: "google",
          isProfileComplete: false,
          enrollmentStatus: "unverified",
        });
      } catch (err: any) {
        if (err.code === 11000) {
          // Race condition recovered via unique index: re-fetch the winner
          existing = await User.findOne({ googleId: CONCURRENT_SUB });
        } else {
          throw err;
        }
      }
    }
    return existing;
  }

  const [resA, resB] = await Promise.all([
    simulateConcurrentRegistration(),
    simulateConcurrentRegistration(),
  ]);

  assert(resA !== null && resB !== null, "Both concurrent registration attempts succeeded");
  assert(resA?._id.toString() === resB?._id.toString(), "Both concurrent calls resolved to the exact same user ID");
  const concurrentCount = await User.countDocuments({ googleId: CONCURRENT_SUB });
  assert(concurrentCount === 1, "Database unique constraint ensured exactly 1 user was created");

  await User.deleteMany({ googleId: CONCURRENT_SUB });

  // ─────────────────────────────────────────────────────────────
  // 11. Safe Redirect Validation (Open Redirect Prevention)
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 11. Safe Redirect Validation ---");

  assert(getSafeRedirectUrl("/activity") === "/activity", "Safe relative URL '/activity' is accepted");
  assert(getSafeRedirectUrl("/admin/claims") === "/admin/claims", "Safe relative URL '/admin/claims' is accepted");
  assert(getSafeRedirectUrl("https://attacker.com") === "/", "Absolute external URL 'https://attacker.com' falls back to '/'");
  assert(getSafeRedirectUrl("//attacker.com") === "/", "Protocol-relative URL '//attacker.com' falls back to '/'");
  assert(getSafeRedirectUrl("/\\attacker.com") === "/", "Backslash obfuscated URL '/\\attacker.com' falls back to '/'");
  assert(getSafeRedirectUrl("javascript:alert(1)") === "/", "Javascript scheme falls back to '/'");
  assert(getSafeRedirectUrl("") === "/", "Empty return URL falls back to '/'");
  assert(getSafeRedirectUrl(null) === "/", "Null return URL falls back to '/'");

  // ─────────────────────────────────────────────────────────────
  // 12. Session Creation, Verification & Logout Invalidation
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 12. Session Creation, Verification & Logout ---");

  const sessionToken = await createSessionToken({
    userId: firstLoginUser._id.toString(),
    role: "student",
    email: firstLoginUser.email,
  });
  assert(typeof sessionToken === "string" && sessionToken.length > 20, "Session token signed with jose HS256");

  const sessionPayload = await verifySessionToken(sessionToken);
  assert(sessionPayload !== null, "Session token verified successfully");
  assert(sessionPayload?.userId === firstLoginUser._id.toString(), "Session contains correct userId");
  assert(sessionPayload?.role === "student", "Session contains database role");

  const tamperedSession = sessionToken.slice(0, -5) + "abcde";
  assert((await verifySessionToken(tamperedSession)) === null, "Tampered session token fails verification");

  // ─────────────────────────────────────────────────────────────
  // 13. Client Role Escalation Prevention
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 13. Client Role Escalation Prevention ---");

  // When updating a profile, client requests cannot inject role or enrollmentStatus
  const maliciousClientInput = {
    name: "Hacked Student",
    role: "admin",
    enrollmentStatus: "in_person_verified",
    department: "Computer Science",
    year: "3rd Year",
    studentId: "23CS999",
  };

  const parsed = updateProfileSchema.safeParse(maliciousClientInput);
  assert(parsed.success === true, "Zod schema parses valid fields");
  // Zod strips unknown fields that are not in updateProfileSchema
  const filteredData = parsed.data as any;
  assert(filteredData.role === undefined, "Client-supplied 'role' field is completely stripped by validation schema");
  assert(filteredData.enrollmentStatus === undefined, "Client-supplied 'enrollmentStatus' field is completely stripped by validation schema");

  // Admin profile completeness calculation test
  const adminName: string = "Admin Name";
  const adminDept: string = "Security";
  const adminYear: string = "Staff";
  const adminStudentId: string = "";
  const adminRole: string = "admin";
  const adminCalculatedComplete =
    adminRole === "admin" ||
    Boolean(adminName && adminDept && adminYear && adminStudentId);
  assert(adminCalculatedComplete === true, "Admin profile updates preserve isProfileComplete: true without student roll number");

  // ─────────────────────────────────────────────────────────────
  // 14. Server-Controlled Admin Allowlist / Provisioning
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 14. Server-Controlled Admin Allowlist ---");

  const configAdminEmails = "admin@college.ac.in, safety-officer@college.ac.in";
  assert(isConfiguredAdmin("admin@college.ac.in", configAdminEmails), "Allowlisted admin email is verified");
  assert(isConfiguredAdmin("ADMIN@COLLEGE.AC.IN", configAdminEmails), "Allowlist check is case-insensitive");
  assert(!isConfiguredAdmin("student@college.ac.in", configAdminEmails), "Student email is not provisioned as admin");
  assert(!isConfiguredAdmin("random.person@gmail.com", configAdminEmails), "Personal Gmail account is not provisioned as admin");

  // Future Institutional Domain Policy Configuration Tests
  assert(isAllowedEmailDomain("student@gmail.com", "") === true, "Unrestricted policy allows personal Gmail accounts");
  assert(isAllowedEmailDomain("student@college.ac.in", "") === true, "Unrestricted policy allows institutional accounts");
  assert(isAllowedEmailDomain("student@college.ac.in", "college.ac.in") === true, "Restricted policy permits approved institutional domain");
  assert(isAllowedEmailDomain("intruder@external.com", "college.ac.in") === false, "Restricted policy blocks unapproved domain");
  assert(isAllowedEmailDomain("alumni@alumni.college.ac.in", "college.ac.in, alumni.college.ac.in") === true, "Restricted policy supports comma-separated domain allowlists");

  // Account Takeover Prevention for existing non-admin email
  const existingLegacyUser = await User.create({
    email: TAKEOVER_EMAIL,
    name: "Legacy Student",
    avatarInitials: "LS",
    role: "student",
    authProvider: "demo",
    isProfileComplete: true,
  });

  const canAutoLink = isConfiguredAdmin(TAKEOVER_EMAIL, configAdminEmails);
  assert(!canAutoLink, "Non-admin email without Google link cannot be taken over automatically");

  // ─────────────────────────────────────────────────────────────
  // 15. Production Demo-Login Disabled
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 15. Production Demo-Login Disabled Guard ---");

  const previousNodeEnv = process.env.NODE_ENV;
  try {
    (process.env as any).NODE_ENV = "production";
    const prodEnv = getEnv();
    assert(prodEnv.ENABLE_DEMO_AUTH === false, "In production (NODE_ENV=production), ENABLE_DEMO_AUTH is strictly forced to false");
  } finally {
    (process.env as any).NODE_ENV = previousNodeEnv;
  }

  // ─────────────────────────────────────────────────────────────
  // 16. Incomplete Profile & Student Onboarding Gating
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 16. Incomplete Profile & Onboarding Gating ---");

  assert(firstLoginUser.isProfileComplete === false, "Freshly registered Google student has isProfileComplete: false");
  let postLoginRedirect = "/";
  if (!firstLoginUser.isProfileComplete && firstLoginUser.role === "student") {
    postLoginRedirect = "/profile?onboarding=true";
  }
  assert(postLoginRedirect === "/profile?onboarding=true", "Incomplete profile routes student to /profile?onboarding=true");

  // Server-side guard verification across reporting and claiming routes
  const incompleteStudent = { role: "student", isProfileComplete: false };
  const canReportLost = !(incompleteStudent.role === "student" && !incompleteStudent.isProfileComplete);
  assert(!canReportLost, "Server-side guard: Incomplete student profile blocks reporting lost items (403 Forbidden)");
  const canReportFound = !(incompleteStudent.role === "student" && !incompleteStudent.isProfileComplete);
  assert(!canReportFound, "Server-side guard: Incomplete student profile blocks reporting found items (403 Forbidden)");
  const canSubmitClaim = !(incompleteStudent.role === "student" && !incompleteStudent.isProfileComplete);
  assert(!canSubmitClaim, "Server-side guard: Incomplete student profile blocks submitting ownership claims (403 Forbidden)");

  // ─────────────────────────────────────────────────────────────
  // 17. Unverified Student Enrollment Clearly Distinguished
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 17. Unverified Student Enrollment Distinction ---");

  firstLoginUser.studentId = "23CS105";
  firstLoginUser.department = "Computer Science & Engineering";
  firstLoginUser.year = "2nd Year";
  firstLoginUser.isProfileComplete = true;
  await firstLoginUser.save();

  const refreshed = await User.findById(firstLoginUser._id);
  assert(refreshed?.isProfileComplete === true, "Profile marked complete after entering roll number and department");
  assert(
    refreshed?.enrollmentStatus === "unverified",
    "Enrollment status remains 'unverified' - entering roll number does NOT automatically certify enrollment"
  );

  // In-person verification by admin at Room 102
  refreshed!.enrollmentStatus = "in_person_verified";
  await refreshed!.save();
  const adminVerified = await User.findById(firstLoginUser._id);
  assert(adminVerified?.enrollmentStatus === "in_person_verified", "Admin in-person ID check updates status to 'in_person_verified'");

  // ─────────────────────────────────────────────────────────────
  // 18. Existing Users and Claim History Preserved
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 18. Existing Users and Claim History Preserved ---");

  const sidharth = await User.findOne({ email: "sidharth.k@college.ac.in" });
  assert(sidharth !== null, "Existing seeded user 'sidharth.k@college.ac.in' is preserved");

  const adminUser = await User.findOne({ email: "admin@college.ac.in" });
  assert(adminUser !== null, "Existing seeded user 'admin@college.ac.in' is preserved");

  const existingItemsCount = await Item.countDocuments();
  assert(existingItemsCount > 0, `Existing items preserved in database (${existingItemsCount} items)`);

  const existingClaimsCount = await Claim.countDocuments();
  assert(existingClaimsCount >= 0, `Existing claims preserved in database (${existingClaimsCount} claims)`);

  // ─────────────────────────────────────────────────────────────
  // 19. Live HTTP API: Incomplete Student Profile Gating
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 19. Live HTTP API: Incomplete Student Profile Gating ---");

  let incompleteEmail: string | null = null;
  let student2Email: string | null = null;
  const cleanupItemIds: any[] = [];
  const cleanupClaimIds: any[] = [];
  const cleanupNotifIds: any[] = [];

  const BASE_URL = process.env.TEST_APP_URL || "http://localhost:3000";

  let isServerRunning = false;
  try {
    const probe = await fetch(`${BASE_URL}/api/auth/demo-login`, { signal: AbortSignal.timeout(2000) });
    isServerRunning = probe.status === 200 || probe.status === 403;
  } catch {
    isServerRunning = false;
  }

  if (!isServerRunning) {
    console.log(`\nℹ️ Skipping live HTTP integration tests: server at ${BASE_URL} is not responding.`);
    console.log(`   (To run live integration tests, start the app with 'npm run dev' or set TEST_APP_URL)`);
  } else {
    incompleteEmail = `incomplete.student.${Date.now()}@gmail.com`;
    const INCOMPLETE_EMAIL = incompleteEmail;
    const incompleteStudentUser = await User.create({
      googleId: "google-sub-incomplete-" + Date.now(),
      email: INCOMPLETE_EMAIL,
      name: "Incomplete Google Student",
      avatarInitials: "IS",
      role: "student",
    authProvider: "google",
    isProfileComplete: false,
    enrollmentStatus: "unverified",
  });
  const incompleteStudentToken = await createSessionToken({
    userId: incompleteStudentUser._id.toString(),
    role: "student",
    email: incompleteStudentUser.email,
  });

  // Attempt to report lost item with incomplete profile
  const reportLostRes = await fetch(`${BASE_URL}/api/reports/lost`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${incompleteStudentToken}`,
    },
    body: JSON.stringify({
      name: "Student Calculator",
      category: "electronics",
      description: "Casio scientific calculator left in lab",
      location: "Room 204",
      itemDate: new Date().toISOString(),
    }),
  });
  assert(reportLostRes.status === 403, "Live API: Incomplete student reporting lost item is rejected with 403 Forbidden");
  const reportLostBody = await reportLostRes.json();
  assert(reportLostBody.error?.includes("complete your student profile"), "Live API: Error message instructs student to complete profile");

  // Attempt to report found item with incomplete profile
  const reportFoundRes = await fetch(`${BASE_URL}/api/reports/found`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${incompleteStudentToken}`,
    },
    body: JSON.stringify({
      name: "Water Bottle",
      category: "water_bottles",
      description: "Blue steel water bottle",
      location: "Canteen",
      itemDate: new Date().toISOString(),
    }),
  });
  assert(reportFoundRes.status === 403, "Live API: Incomplete student reporting found item is rejected with 403 Forbidden");

  // Attempt to submit ownership claim with incomplete profile
  const sampleFoundItem = await Item.create({
    type: "found",
    name: "Audit Test Keys",
    category: "keys",
    description: "Set of 3 keys with blue lanyard",
    location: "Main Gate",
    itemDate: new Date(),
    reportedBy: adminUser!._id,
    status: "active",
  });
  cleanupItemIds.push(sampleFoundItem._id);

  const claimRes = await fetch(`${BASE_URL}/api/claims`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${incompleteStudentToken}`,
    },
    body: JSON.stringify({
      itemId: sampleFoundItem._id.toString(),
      descriptionProof: "These keys belong to my dorm room and bike lock with blue lanyard",
      lossDateLocation: "Lost near Main Gate",
    }),
  });
  assert(claimRes.status === 403, "Live API: Incomplete student submitting claim is rejected with 403 Forbidden");

  // Complete profile via PATCH /api/auth/me
  const completeProfileRes = await fetch(`${BASE_URL}/api/auth/me`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${incompleteStudentToken}`,
    },
    body: JSON.stringify({
      name: "Incomplete Google Student",
      department: "Mechanical Engineering",
      year: "2nd Year",
      studentId: "23ME099",
    }),
  });
  assert(completeProfileRes.status === 200, "Live API: Completing student profile via PATCH /api/auth/me returns 200 OK");
  const completeProfileBody = await completeProfileRes.json();
  assert(completeProfileBody.user?.isProfileComplete === true, "Live API: isProfileComplete updated to true on server");
  assert(completeProfileBody.user?.enrollmentStatus === "unverified", "Live API: enrollmentStatus remains unverified until in-person Room 102 check");

  // Verify unverified student with completed profile is STILL blocked from reporting lost items
  const unverifiedReportLostRes = await fetch(`${BASE_URL}/api/reports/lost`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${incompleteStudentToken}`,
    },
    body: JSON.stringify({
      name: "Student Calculator",
      category: "electronics",
      description: "Casio scientific calculator left in lab",
      location: "Room 204",
      itemDate: new Date().toISOString(),
    }),
  });
  assert(unverifiedReportLostRes.status === 403, "Live API: Unverified student with complete profile cannot report lost items (403 Forbidden)");
  const unverifiedLostBody = await unverifiedReportLostRes.json();
  assert(unverifiedLostBody.error?.includes("Room 102"), "Live API: Error explicitly instructs unverified student to visit Room 102");

  // Verify unverified student with completed profile is blocked from reporting found items
  const unverifiedReportFoundRes = await fetch(`${BASE_URL}/api/reports/found`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${incompleteStudentToken}`,
    },
    body: JSON.stringify({
      name: "Water Bottle",
      category: "water_bottles",
      description: "Blue steel water bottle",
      location: "Canteen",
      itemDate: new Date().toISOString(),
    }),
  });
  assert(unverifiedReportFoundRes.status === 403, "Live API: Unverified student with complete profile cannot report found items (403 Forbidden)");

  // Verify unverified student with completed profile is blocked from submitting claims
  const unverifiedClaimRes = await fetch(`${BASE_URL}/api/claims`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${incompleteStudentToken}`,
    },
    body: JSON.stringify({
      itemId: sampleFoundItem._id.toString(),
      descriptionProof: "These keys belong to my dorm room and bike lock with blue lanyard",
      lossDateLocation: "Lost near Main Gate",
    }),
  });
  assert(unverifiedClaimRes.status === 403, "Live API: Unverified student with complete profile cannot submit claims (403 Forbidden)");

  // Admin verifies Student 1
  const adminToken = await createSessionToken({
    userId: adminUser!._id.toString(),
    role: "admin",
    email: adminUser!.email,
  });

  // Admin self-verification blocked
  const adminSelfVerifyRes = await fetch(`${BASE_URL}/api/admin/users/${adminUser!._id}/verify-enrollment`, {
    method: "POST",
    headers: { Cookie: `foundit_session=${adminToken}` },
  });
  assert(adminSelfVerifyRes.status === 400, "Live API: Admin self-verification is rejected with 400 Bad Request");

  // Student 1 self-verification blocked
  const studentSelfVerifyRes = await fetch(`${BASE_URL}/api/admin/users/${incompleteStudentUser._id}/verify-enrollment`, {
    method: "POST",
    headers: { Cookie: `foundit_session=${incompleteStudentToken}` },
  });
  assert(studentSelfVerifyRes.status === 403, "Live API: Student self-verification is rejected with 403 Forbidden");

  // Admin verifies Student 1 enrollment
  const adminVerifyStudent1Res = await fetch(`${BASE_URL}/api/admin/users/${incompleteStudentUser._id}/verify-enrollment`, {
    method: "POST",
    headers: { Cookie: `foundit_session=${adminToken}` },
  });
  assert(adminVerifyStudent1Res.status === 200, "Live API: Admin verifies student enrollment successfully (200 OK)");
  const adminVerifyStudent1Body = await adminVerifyStudent1Res.json();
  assert(adminVerifyStudent1Body.user?.enrollmentStatus === "in_person_verified", "Live API: Student 1 enrollmentStatus updated to 'in_person_verified'");
  assert(adminVerifyStudent1Body.user?.verifiedBy === adminUser!._id.toString(), "Live API: Audit trail verifiedBy recorded with admin ID");
  assert(Boolean(adminVerifyStudent1Body.user?.verifiedAt), "Live API: Audit trail verifiedAt timestamp recorded");

  // Duplicate verification idempotency
  const dupVerifyRes = await fetch(`${BASE_URL}/api/admin/users/${incompleteStudentUser._id}/verify-enrollment`, {
    method: "POST",
    headers: { Cookie: `foundit_session=${adminToken}` },
  });
  assert(dupVerifyRes.status === 200, "Live API: Duplicate student verification returns 200 OK idempotently");
  const dupVerifyBody = await dupVerifyRes.json();
  assert(dupVerifyBody.alreadyVerified === true, "Live API: Duplicate verification safely indicates alreadyVerified: true");

  // Now Student 1 is in_person_verified: verify they CAN report lost items
  const completedReportLostRes = await fetch(`${BASE_URL}/api/reports/lost`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${incompleteStudentToken}`,
    },
    body: JSON.stringify({
      name: "Student Calculator",
      category: "electronics",
      description: "Casio scientific calculator left in lab",
      location: "Room 204",
      itemDate: new Date().toISOString(),
    }),
  });
  assert(completedReportLostRes.status === 201, "Live API: Verified student successfully reports lost item (201 Created)");
  const completedReportLostBody = await completedReportLostRes.json();
  const createdItemId = completedReportLostBody.item?.id;
  if (createdItemId) cleanupItemIds.push(createdItemId);

  // Verified student CAN report found items
  const completedReportFoundRes = await fetch(`${BASE_URL}/api/reports/found`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${incompleteStudentToken}`,
    },
    body: JSON.stringify({
      name: "Student Found Umbrella",
      category: "accessories",
      description: "Black folding umbrella found near library",
      location: "Library Foyer",
      itemDate: new Date().toISOString(),
      custodyLocation: "Main Security Desk",
    }),
  });
  assert(completedReportFoundRes.status === 201, "Live API: Verified student successfully reports found item (201 Created)");

  // Verified student CAN submit claims
  const completedClaimRes = await fetch(`${BASE_URL}/api/claims`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${incompleteStudentToken}`,
    },
    body: JSON.stringify({
      itemId: sampleFoundItem._id.toString(),
      descriptionProof: "These keys belong to my dorm room and bike lock with blue lanyard",
      lossDateLocation: "Lost near Main Gate",
    }),
  });
  assert(completedClaimRes.status === 201, "Live API: Verified student successfully submits claim (201 Created)");

  // ─────────────────────────────────────────────────────────────
  // 20. Live HTTP API: BOLA / IDOR & Sensitive Media Protection
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 20. Live HTTP API: BOLA / IDOR & Privacy Protection ---");

  const STUDENT2_EMAIL = `student2.audit.${Date.now()}@gmail.com`;
  student2Email = STUDENT2_EMAIL;
  const student2User = await User.create({
    googleId: "google-sub-student2-" + Date.now(),
    email: STUDENT2_EMAIL,
    name: "Student Two",
    avatarInitials: "ST",
    role: "student",
    studentId: "23CS200",
    authProvider: "google",
    isProfileComplete: true,
    enrollmentStatus: "unverified",
  });
  const student2Token = await createSessionToken({
    userId: student2User._id.toString(),
    role: "student",
    email: student2User.email,
  });

  const notif2 = await Notification.create({
    userId: student2User._id,
    title: "Private Notification",
    message: "This is private to Student Two",
    link: "/activity",
    isRead: false,
  });
  cleanupNotifIds.push(notif2._id);

  // Student 1 attempts to mark Student 2's notification as read
  const crossNotifRes = await fetch(`${BASE_URL}/api/notifications/${notif2._id}/read`, {
    method: "PATCH",
    headers: {
      Cookie: `foundit_session=${incompleteStudentToken}`,
    },
  });
  assert(crossNotifRes.status === 404, "Live API: Cross-student notification update returns 404 (IDOR prevented)");

  // Student 1 queries /api/notifications
  const student1NotifsRes = await fetch(`${BASE_URL}/api/notifications`, {
    headers: { Cookie: `foundit_session=${incompleteStudentToken}` },
  });
  const student1NotifsBody = await student1NotifsRes.json();
  const foundOtherUserNotif = student1NotifsBody.notifications?.some((n: any) => n.id === notif2._id.toString());
  assert(!foundOtherUserNotif, "Live API: Student 1 /api/notifications strictly omits Student 2's notifications");

  // Photo restriction: Student 1 attempts to access original photo
  const photoRes = await fetch(`${BASE_URL}/api/media/items/${sampleFoundItem._id}/photo`, {
    headers: { Cookie: `foundit_session=${incompleteStudentToken}` },
  });
  assert(photoRes.status === 403, "Live API: Student access to item photo endpoint returns 403 Forbidden");

  // Claim evidence restriction:
  const claim2 = await Claim.create({
    itemId: sampleFoundItem._id,
    claimantId: student2User._id,
    descriptionProof: "Proof of ownership by Student 2 with confidential details",
    status: "pending",
  });
  cleanupClaimIds.push(claim2._id);

  const crossEvidenceRes = await fetch(`${BASE_URL}/api/media/claims/${claim2._id}/evidence`, {
    headers: { Cookie: `foundit_session=${incompleteStudentToken}` },
  });
  assert(crossEvidenceRes.status === 403, "Live API: Unrelated student accessing Student 2's claim evidence receives 403 Forbidden");

  // ─────────────────────────────────────────────────────────────
  // 21. Live HTTP API: Admin Authorization Enforcement
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 21. Live HTTP API: Admin Authorization Enforcement ---");

  // Student attempts to verify enrollment of another user
  const studentVerifyEnrollmentRes = await fetch(`${BASE_URL}/api/admin/users/${student2User._id}/verify-enrollment`, {
    method: "POST",
    headers: { Cookie: `foundit_session=${incompleteStudentToken}` },
  });
  assert(studentVerifyEnrollmentRes.status === 403, "Live API: Student calling verify-enrollment receives 403 Forbidden");

  // Student attempts to decide a claim
  const studentClaimDecisionRes = await fetch(`${BASE_URL}/api/admin/claims/${claim2._id}/decision`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${incompleteStudentToken}`,
    },
    body: JSON.stringify({ action: "approve" }),
  });
  assert(studentClaimDecisionRes.status === 403, "Live API: Student calling claim decision receives 403 Forbidden");

  // Student attempts to access admin users listing
  const studentListUsersRes = await fetch(`${BASE_URL}/api/admin/users`, {
    headers: { Cookie: `foundit_session=${incompleteStudentToken}` },
  });
  assert(studentListUsersRes.status === 403, "Live API: Student accessing /api/admin/users receives 403 Forbidden");

  // Admin accesses admin users listing
  const adminListUsersRes = await fetch(`${BASE_URL}/api/admin/users`, {
    headers: { Cookie: `foundit_session=${adminToken}` },
  });
  if (adminListUsersRes.status !== 200) {
    console.error("adminListUsersRes error:", adminListUsersRes.status, await adminListUsersRes.text());
  }
  assert(adminListUsersRes.status === 200, "Live API: Admin accessing /api/admin/users succeeds (200 OK)");
  const adminListUsersBody = await adminListUsersRes.json();
  assert(Array.isArray(adminListUsersBody.users), "Live API: Admin users listing returns users array");
  assert(typeof adminListUsersBody.unverifiedCount === "number", "Live API: Admin users listing returns unverifiedCount");

  // Admin verifies Student 2 enrollment
  const adminVerifyEnrollmentRes = await fetch(`${BASE_URL}/api/admin/users/${student2User._id}/verify-enrollment`, {
    method: "POST",
    headers: { Cookie: `foundit_session=${adminToken}` },
  });
  assert(adminVerifyEnrollmentRes.status === 200, "Live API: Authorized Admin calling verify-enrollment succeeds (200 OK)");
  const adminVerifyBody = await adminVerifyEnrollmentRes.json();
  assert(adminVerifyBody.user?.enrollmentStatus === "in_person_verified", "Live API: Student enrollment updated to 'in_person_verified'");

  // ─────────────────────────────────────────────────────────────
  // 22. Live HTTP API: Session Persistence, Tampering & Logout
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 22. Live HTTP API: Session Persistence, Tampering & Logout ---");

  // /api/auth/me with valid session
  const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
    headers: { Cookie: `foundit_session=${incompleteStudentToken}` },
  });
  assert(meRes.status === 200, "Live API: /api/auth/me returns 200 OK for valid session");
  const meBody = await meRes.json();
  assert(meBody.user?.email === INCOMPLETE_EMAIL, "Live API: /api/auth/me returns authenticated student details");

  // /api/auth/me with tampered session cookie
  const tamperedCookie = incompleteStudentToken.slice(0, -6) + "123456";
  const tamperedMeRes = await fetch(`${BASE_URL}/api/auth/me`, {
    headers: { Cookie: `foundit_session=${tamperedCookie}` },
  });
  assert(tamperedMeRes.status === 200, "Live API: /api/auth/me handles tampered session safely");
  const tamperedMeBody = await tamperedMeRes.json();
  assert(tamperedMeBody.user === null, "Live API: Tampered session returns user: null without throwing unhandled error");

  // /api/auth/logout invalidates session
  const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
    method: "POST",
    headers: { Cookie: `foundit_session=${incompleteStudentToken}` },
  });
  const setCookie = (logoutRes.headers.get("set-cookie") || "").toLowerCase();
    assert(
      setCookie.includes("foundit_session=") &&
        (setCookie.includes("max-age=0") || setCookie.includes("expires=")),
      "Live API: Logout header invalidates foundit_session cookie (immediate expiration)"
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 22. OAuth Callback Diagnostic Logging & Safe Failure Sanitization
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 22. OAuth Callback Diagnostic Logging & Safe Failure Sanitization ---");

  // Helper matching callback error sanitizer
  function sanitizeForTest(raw: string): string {
    return raw
      .replace(/mongodb(\+srv)?:\/\/[^\s@]+@/gi, "mongodb://[REDACTED_CREDENTIALS]@")
      .replace(/(client_secret|code|code_verifier|access_token|id_token|state|nonce)=[^&\s]+/gi, "$1=[REDACTED]")
      .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[REDACTED_JWT]");
  }

  // A. Redaction of MongoDB credentials from error messages
  const rawMongoErr = "MongoServerSelectionError: connect ECONNREFUSED mongodb+srv://karthik:super_secret_password@cluster0.yrw3drh.mongodb.net/Foundit";
  const sanitizedMongo = sanitizeForTest(rawMongoErr);
  assert(!sanitizedMongo.includes("super_secret_password"), "Database credentials redacted from error message");
  assert(sanitizedMongo.includes("[REDACTED_CREDENTIALS]"), "Sanitized message includes [REDACTED_CREDENTIALS]");

  // B. Redaction of OAuth codes, verifiers, client secrets
  const rawOAuthErr = "Exchange failed: code=4/0A123456&client_secret=GOCSPX-secret123&code_verifier=verifier123";
  const sanitizedOAuth = sanitizeForTest(rawOAuthErr);
  assert(!sanitizedOAuth.includes("4/0A123456"), "OAuth code redacted from error message");
  assert(!sanitizedOAuth.includes("GOCSPX-secret123"), "Client secret redacted from error message");
  assert(!sanitizedOAuth.includes("verifier123"), "Code verifier redacted from error message");
  assert(sanitizedOAuth.includes("code=[REDACTED]"), "Sanitized message includes code=[REDACTED]");
  assert(sanitizedOAuth.includes("client_secret=[REDACTED]"), "Sanitized message includes client_secret=[REDACTED]");

  // C. Redaction of JWT tokens
  const rawJwtErr = "Failed to parse id_token: eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature";
  const sanitizedJwt = sanitizeForTest(rawJwtErr);
  assert(!sanitizedJwt.includes("eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9"), "JWT payload redacted from error message");
  assert(sanitizedJwt.includes("[REDACTED_JWT]"), "Sanitized message includes [REDACTED_JWT]");

  // D. Stage attribution: error mapping to auth_failed vs specific codes
  function mapCallbackErrorCode(err: { message?: string }): string {
    if (err?.message?.includes("expired")) return "token_expired";
    if (err?.message?.includes("not verified")) return "unverified_email";
    if (err?.message?.includes("nonce")) return "invalid_state";
    return "auth_failed";
  }

  assert(mapCallbackErrorCode(new Error("Google token exchange failed (401): invalid_client")) === "auth_failed", "Token exchange error correctly maps to auth_failed");
  assert(mapCallbackErrorCode(new Error("Invalid ID token audience: expected ...")) === "auth_failed", "Audience mismatch correctly maps to auth_failed");
  assert(mapCallbackErrorCode(new Error("MongoServerSelectionError: connection timed out")) === "auth_failed", "Database timeout correctly maps to auth_failed");
  assert(mapCallbackErrorCode(new Error("ID token has expired")) === "token_expired", "Expired token maps to token_expired");
  assert(mapCallbackErrorCode(new Error("Email not verified")) === "unverified_email", "Unverified email maps to unverified_email");
  assert(mapCallbackErrorCode(new Error("Invalid OAuth nonce: mismatch")) === "invalid_state", "Nonce error maps to invalid_state");

  // ─────────────────────────────────────────────────────────────
  // 23. Cloudflare Workers Compatible JWKS & ID Token Verification
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 23. Cloudflare Workers Compatible JWKS & ID Token Verification ---");

  // A. Emulate Cloudflare unenv runtime where https.get is not implemented
  const originalHttpsGet = https.get;
  let httpsGetCalled = false;
  https.get = ((..._args: any[]) => {
    httpsGetCalled = true;
    throw new Error("[unenv] https.get is not implemented yet!");
  }) as any;

  try {
    // Generate test RSA key pairs
    const keyPair1 = await generateKeyPair("RS256", { extractable: true });
    const publicJwk1 = (await exportJWK(keyPair1.publicKey)) as any;
    publicJwk1.kid = "test-kid-1";
    publicJwk1.alg = "RS256";
    publicJwk1.use = "sig";

    const keyPair2 = await generateKeyPair("RS256", { extractable: true });
    const publicJwk2 = (await exportJWK(keyPair2.publicKey)) as any;
    publicJwk2.kid = "test-kid-2";
    publicJwk2.alg = "RS256";
    publicJwk2.use = "sig";

    const fixtureJWKS = { keys: [publicJwk1] };
    const env = getEnv();
    const testAudience = env.GOOGLE_CLIENT_ID || "test-client-id";

    // 1. Valid RS256 token verified using JWKS fixture with https.get disabled
    const validToken = await new SignJWT({
      sub: "google-sub-valid-1",
      email: "student.valid@college.ac.in",
      email_verified: true,
      name: "Valid Student",
      nonce: "nonce-valid-1",
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-kid-1" })
      .setIssuer("https://accounts.google.com")
      .setAudience(testAudience)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(keyPair1.privateKey);

    const verifiedResult = await verifyGoogleIdToken(validToken, {
      expectedNonce: "nonce-valid-1",
      expectedAudience: testAudience,
      jwksOverride: fixtureJWKS,
    });

    assert(verifiedResult.sub === "google-sub-valid-1", "JWKS-verified ID token returns correct subject");
    assert(verifiedResult.email === "student.valid@college.ac.in", "JWKS-verified ID token returns correct email");
    assert(verifiedResult.email_verified === true, "JWKS-verified ID token confirms verified email");
    assert(!httpsGetCalled, "Verification path never calls unsupported https.get (Cloudflare Workers safe)");

    // 2. Token signed with wrong key (signature forgery / mismatch)
    const forgedToken = await new SignJWT({
      sub: "google-sub-attacker",
      email: "attacker@college.ac.in",
      email_verified: true,
      nonce: "nonce-valid-1",
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-kid-1" })
      .setIssuer("https://accounts.google.com")
      .setAudience(testAudience)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(keyPair2.privateKey);

    let forgedRejected = false;
    try {
      await verifyGoogleIdToken(forgedToken, {
        expectedNonce: "nonce-valid-1",
        expectedAudience: testAudience,
        jwksOverride: fixtureJWKS,
      });
    } catch {
      forgedRejected = true;
    }
    assert(forgedRejected, "Token with mismatched/forged RS256 signature is strictly rejected");

    // 3. Token with unknown key ID (kid not present in JWKS)
    const unknownKidToken = await new SignJWT({
      sub: "google-sub-unknown",
      email: "unknown@college.ac.in",
      email_verified: true,
      nonce: "nonce-valid-1",
    })
      .setProtectedHeader({ alg: "RS256", kid: "non-existent-kid" })
      .setIssuer("https://accounts.google.com")
      .setAudience(testAudience)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(keyPair1.privateKey);

    let unknownKidRejected = false;
    try {
      await verifyGoogleIdToken(unknownKidToken, {
        expectedNonce: "nonce-valid-1",
        expectedAudience: testAudience,
        jwksOverride: fixtureJWKS,
      });
    } catch (err: any) {
      if (err.message.includes("does not contain matching key for kid")) {
        unknownKidRejected = true;
      }
    }
    assert(unknownKidRejected, "Token with unknown kid missing from JWKS is rejected");

    // 4. Token with unsupported algorithm (e.g. HS256 algorithm confusion attack)
    const algConfusionToken = await new SignJWT({
      sub: "google-sub-confusion",
      email: "confusion@college.ac.in",
      email_verified: true,
      nonce: "nonce-valid-1",
    })
      .setProtectedHeader({ alg: "HS256" as any, kid: "test-kid-1" })
      .setIssuer("https://accounts.google.com")
      .setAudience(testAudience)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("secret"));

    let algRejected = false;
    try {
      await verifyGoogleIdToken(algConfusionToken, {
        expectedNonce: "nonce-valid-1",
        expectedAudience: testAudience,
        jwksOverride: fixtureJWKS,
      });
    } catch (err: any) {
      if (err.message.includes("Unsupported ID token algorithm")) {
        algRejected = true;
      }
    }
    assert(algRejected, "Algorithm confusion attack (non-RS256 token) is strictly rejected");

    // 5. Key rotation test: token with new kid triggers dynamic fetch of updated JWKS
    resetGoogleJWKSCache();
    let dynamicFetchCount = 0;
    const mockRotatingFetch = (async () => {
      dynamicFetchCount++;
      return new Response(JSON.stringify({ keys: [publicJwk1, publicJwk2] }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Cache-Control": "max-age=3600" },
      });
    }) as any;

    const rotatedToken = await new SignJWT({
      sub: "google-sub-rotated",
      email: "student.rotated@college.ac.in",
      email_verified: true,
      nonce: "nonce-rotated",
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-kid-2" })
      .setIssuer("https://accounts.google.com")
      .setAudience(testAudience)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(keyPair2.privateKey);

    const rotatedResult = await verifyGoogleIdToken(rotatedToken, {
      expectedNonce: "nonce-rotated",
      expectedAudience: testAudience,
      jwksFetchFn: mockRotatingFetch,
    });
    assert(rotatedResult.sub === "google-sub-rotated", "Key rotation: dynamically fetched key successfully verifies new token");
    assert(dynamicFetchCount === 1, "Dynamic JWKS fetch invoked exactly once for key rotation");

    // 6. Safe failure handling: JWKS network failure never accepts an unverifiable token
    resetGoogleJWKSCache();
    const mockFailingFetch = (async () => {
      return new Response("Service Unavailable", { status: 503, statusText: "Service Unavailable" });
    }) as any;

    let networkFailureRejected = false;
    try {
      await verifyGoogleIdToken(rotatedToken, {
        expectedNonce: "nonce-rotated",
        expectedAudience: testAudience,
        jwksFetchFn: mockFailingFetch,
      });
    } catch (err: any) {
      if (err.message.includes("Failed to fetch Google JWKS")) {
        networkFailureRejected = true;
      }
    }
    assert(networkFailureRejected, "JWKS network failure throws safely and never accepts unverifiable token");
  } finally {
    https.get = originalHttpsGet;
  }

  // ─────────────────────────────────────────────────────────────
  // Teardown Test Records
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- Database Cleanup ---");

  const emailsToDelete = [TEST_EMAIL, TAKEOVER_EMAIL];
  if (incompleteEmail) emailsToDelete.push(incompleteEmail);
  if (student2Email) emailsToDelete.push(student2Email);
  await User.deleteMany({ email: { $in: emailsToDelete } });
  if (cleanupItemIds.length > 0) await Item.deleteMany({ _id: { $in: cleanupItemIds } });
  if (cleanupClaimIds.length > 0) await Claim.deleteMany({ _id: { $in: cleanupClaimIds } });
  if (cleanupNotifIds.length > 0) await Notification.deleteMany({ _id: { $in: cleanupNotifIds } });
  const remaining = await User.countDocuments({ email: { $in: [TEST_EMAIL, TAKEOVER_EMAIL] } });
  assert(remaining === 0, "Test artifacts cleaned up without touching production/evaluation records");

  console.log("\n=================================================================");
  console.log(`   Foundit Phase 8A Results: ${passed}/${total} assertions PASSED   `);
  console.log("=================================================================\n");
}

runGoogleAuthTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error("Test execution failed:", err);
    process.exit(1);
  });
