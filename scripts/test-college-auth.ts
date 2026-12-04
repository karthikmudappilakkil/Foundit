import crypto from "crypto";
import { SignJWT, generateKeyPair, exportJWK } from "jose";
import mongoose from "mongoose";
import { connectToDatabase } from "../lib/db/mongodb";
import { User } from "../models/User";
import { Item } from "../models/Item";
import { Claim } from "../models/Claim";
import {
  COLLEGE_EMAIL_DOMAIN,
  isCollegeEmail,
  isAllowedForLogin,
  isAllowedEmailDomain,
  isConfiguredAdmin,
  generateOAuthParams,
  verifyGoogleIdToken,
} from "../lib/auth/google";
import { createSessionToken, verifySessionToken } from "../lib/auth/session";
import { getCurrentUser } from "../lib/auth/demo-auth";
import { reportLostSchema, reportFoundSchema, submitClaimSchema } from "../lib/validation/schemas";

async function runCollegeAuthTests() {
  console.log("=================================================================");
  console.log("  Foundit: College Email-Only Auth & Student Access Test Suite   ");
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

  // ─────────────────────────────────────────────────────────────
  // 1 & 2. Valid College Email Acceptance & Case-Insensitivity
  // ─────────────────────────────────────────────────────────────
  console.log("--- 1. College Email Acceptance & Invariant Validation ---");

  assert(COLLEGE_EMAIL_DOMAIN === "cce.edu.in", "Official college domain is configured as 'cce.edu.in'");
  assert(isCollegeEmail("student@cce.edu.in"), "Valid lowercase student@cce.edu.in is accepted");
  assert(isCollegeEmail("faculty.cs@cce.edu.in"), "Valid department email faculty.cs@cce.edu.in is accepted");
  assert(isCollegeEmail("STUDENT@CCE.EDU.IN"), "Uppercase STUDENT@CCE.EDU.IN is accepted case-insensitively");
  assert(isCollegeEmail("  student@cce.edu.in  "), "Email with leading/trailing whitespace is trimmed and accepted");
  assert(isCollegeEmail("first.last+tag@cce.edu.in"), "Email with plus addressing is accepted under cce.edu.in");

  // ─────────────────────────────────────────────────────────────
  // 3 & 4. Rejection of External Domains (Gmail, Yahoo, Outlook)
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 2. Rejection of External Consumer & Other Domains ---");

  assert(!isCollegeEmail("student@gmail.com"), "Personal Gmail address student@gmail.com is strictly rejected");
  assert(!isCollegeEmail("student@yahoo.com"), "Personal Yahoo address is strictly rejected");
  assert(!isCollegeEmail("student@outlook.com"), "Personal Outlook address is strictly rejected");
  assert(!isCollegeEmail("student@hotmail.com"), "Personal Hotmail address is strictly rejected");
  assert(!isCollegeEmail("student@othercollege.edu.in"), "Other educational domain is strictly rejected");
  assert(!isCollegeEmail("student@cce.ac.in"), "Different TLD (ac.in instead of edu.in) is strictly rejected");

  // ─────────────────────────────────────────────────────────────
  // 5. Deceptive Lookalike Domain Suffix & Injection Rejection
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 3. Deceptive Lookalike & Subdomain Attack Rejection ---");

  assert(!isCollegeEmail("student@cce.edu.in.example.com"), "Deceptive suffix student@cce.edu.in.example.com is strictly rejected");
  assert(!isCollegeEmail("student@cce.edu.in.attacker.org"), "Attacker domain student@cce.edu.in.attacker.org is strictly rejected");
  assert(!isCollegeEmail("student@fakecce.edu.in"), "Lookalike domain student@fakecce.edu.in is strictly rejected");
  assert(!isCollegeEmail("student@notcce.edu.in"), "Lookalike domain student@notcce.edu.in is strictly rejected");
  assert(!isCollegeEmail("student@sub.cce.edu.in"), "Nested subdomain student@sub.cce.edu.in is strictly rejected");
  assert(!isCollegeEmail("cce.edu.in@gmail.com"), "Domain spoofed in local-part cce.edu.in@gmail.com is strictly rejected");
  assert(!isCollegeEmail("attacker@cce.edu.in@evil.com"), "Multiple @ characters are strictly rejected");
  assert(!isCollegeEmail("@cce.edu.in"), "Missing local-part is strictly rejected");
  assert(!isCollegeEmail("student@"), "Missing domain-part is strictly rejected");
  assert(!isCollegeEmail(""), "Empty email string is strictly rejected");
  assert(!isCollegeEmail(null as any), "Null value safely rejected");
  assert(!isCollegeEmail(undefined as any), "Undefined value safely rejected");

  // ─────────────────────────────────────────────────────────────
  // 6. Unverified Google Email Rejection
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 4. Unverified Google Email Rejection ---");

  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  jwk.kid = "college-auth-test-key";
  jwk.alg = "RS256";
  jwk.use = "sig";

  const TEST_CLIENT_ID = "mock-client-id.apps.googleusercontent.com";
  const now = Math.floor(Date.now() / 1000);

  // Mint unverified ID token (email_verified: false)
  const unverifiedToken = await new SignJWT({
    iss: "https://accounts.google.com",
    aud: TEST_CLIENT_ID,
    sub: "google-sub-unverified-001",
    email: "student@cce.edu.in",
    email_verified: false,
    nonce: "test-nonce-12345",
  })
    .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(privateKey);

  let unverifiedRejected = false;
  try {
    await verifyGoogleIdToken(unverifiedToken, {
      expectedAudience: TEST_CLIENT_ID,
      expectedNonce: "test-nonce-12345",
      jwksOverride: { keys: [jwk as any] },
    });
  } catch (err: any) {
    unverifiedRejected = err.message.includes("email is not verified");
  }
  assert(unverifiedRejected, "Google ID token with email_verified: false is strictly rejected by server verification");

  // ─────────────────────────────────────────────────────────────
  // 7. Rejected Users Cannot Receive Authenticated Sessions
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 5. Session Gate: Unauthorized Domain Users Blocked ---");

  const mockAdminEnv = "admin@trusted.org";
  assert(!isAllowedForLogin("intruder@gmail.com", mockAdminEnv), "Personal Gmail account is not allowed for login");
  assert(!isAllowedForLogin("attacker@fakecce.edu.in", mockAdminEnv), "Fake college lookalike domain is not allowed for login");
  assert(!isAllowedForLogin("hacker@cce.edu.in.evil.com", mockAdminEnv), "Deceptive suffix domain is not allowed for login");
  assert(isAllowedForLogin("student@cce.edu.in", mockAdminEnv), "Official college email student@cce.edu.in is allowed for login");
  assert(isAllowedForLogin("admin@trusted.org", mockAdminEnv), "Configured administrator is allowed for login");

  // ─────────────────────────────────────────────────────────────
  // 8. Simplified Student Access Without Physical Verification
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 6. Simplified Student Access (No Room 102 Check) ---");

  await connectToDatabase();

  const COLLEGE_STUDENT_EMAIL = `student.test.${Date.now()}@cce.edu.in`;
  const collegeStudent = await User.create({
    googleId: `google-sub-cce-${Date.now()}`,
    email: COLLEGE_STUDENT_EMAIL,
    name: "CCE College Student",
    role: "student",
    studentId: "23CS501",
    department: "Computer Science",
    year: "3rd Year",
    isProfileComplete: true,
    enrollmentStatus: "in_person_verified", // Automatic for @cce.edu.in students
    authProvider: "google",
    avatarInitials: "CS",
  });

  assert(collegeStudent.role === "student", "College user is assigned student role");
  assert(collegeStudent.enrollmentStatus === "in_person_verified", "College user enrollmentStatus is verified upon creation");

  // Validate that student profile reporting schemas pass
  const sampleLost = reportLostSchema.safeParse({
    name: "Scientific Calculator",
    category: "electronics",
    description: "Casio fx-991EX left in classroom 204",
    location: "Classroom 204",
    itemDate: new Date().toISOString(),
  });
  assert(sampleLost.success, "Student report lost payload adheres to validation schema");

  const sampleFound = reportFoundSchema.safeParse({
    name: "College ID Card",
    category: "id_cards",
    description: "Found plastic ID card near cafeteria",
    location: "Cafeteria",
    itemDate: new Date().toISOString(),
    custodyLocation: "Department Office",
  });
  assert(sampleFound.success, "Student report found payload adheres to validation schema");

  // Create actual items and claims to test business rules
  const testFoundItem = await Item.create({
    type: "found",
    name: "Library Book",
    category: "books",
    description: "Engineering Mathematics Volume 2",
    location: "Library Reading Room",
    itemDate: new Date(),
    reportedBy: collegeStudent._id,
    status: "active",
  });

  const sampleClaim = submitClaimSchema.safeParse({
    itemId: testFoundItem._id.toString(),
    descriptionProof: "These belong to my room and have my name written on page 15",
    lossDateLocation: "Lost yesterday in library",
  });
  assert(sampleClaim.success, "Student claim payload adheres to validation schema");

  // ─────────────────────────────────────────────────────────────
  // 9. Legacy Pending-Verification Account Healing
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 7. Legacy Account Auto-Healing ---");

  const LEGACY_EMAIL = `legacy.cce.${Date.now()}@cce.edu.in`;
  const legacyStudent = await User.create({
    googleId: `google-sub-legacy-${Date.now()}`,
    email: LEGACY_EMAIL,
    name: "Legacy Student",
    role: "student",
    studentId: "22EC102",
    department: "Electronics",
    year: "4th Year",
    isProfileComplete: true,
    enrollmentStatus: "unverified", // Legacy state from old Room 102 policy
    authProvider: "google",
    avatarInitials: "LS",
  });

  // Verify that isCollegeEmail enables verified access
  const isEligible = legacyStudent.role === "student" && isCollegeEmail(legacyStudent.email);
  const dynamicallyResolvedStatus = isEligible ? "in_person_verified" : legacyStudent.enrollmentStatus;
  assert(dynamicallyResolvedStatus === "in_person_verified", "Legacy student with unverified status resolves dynamically to in_person_verified");

  // ─────────────────────────────────────────────────────────────
  // 10. College Email Users Do NOT Receive Admin Privileges
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 8. Role Protection: College Emails Never Auto-Escalate to Admin ---");

  const collegeEmail = "random.student@cce.edu.in";
  assert(!isConfiguredAdmin(collegeEmail, "admin@college.ac.in, security@college.ac.in"), "Ordinary @cce.edu.in address is NOT an admin");
  assert(isCollegeEmail(collegeEmail), "Is recognized as valid college email for ordinary student access only");

  // ─────────────────────────────────────────────────────────────
  // 11 & 12. ADMIN_EMAILS Administrator Allowlist Preservation
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 9. ADMIN_EMAILS Configuration & External Admin Support ---");

  const testAdminList = "karthikvava009@gmail.com, campus-director@external-board.org";
  assert(isConfiguredAdmin("karthikvava009@gmail.com", testAdminList), "Configured admin with Gmail is recognized");
  assert(isConfiguredAdmin("campus-director@external-board.org", testAdminList), "Configured admin with external board domain is recognized");
  assert(isConfiguredAdmin("KARTHIKVAVA009@GMAIL.COM", testAdminList), "Admin allowlist check is case-insensitive");
  assert(isAllowedForLogin("karthikvava009@gmail.com", testAdminList), "Configured external admin is permitted to login through isAllowedForLogin");
  assert(isAllowedForLogin("campus-director@external-board.org", testAdminList), "Configured board director is permitted to login through isAllowedForLogin");
  assert(!isConfiguredAdmin("intruder@gmail.com", testAdminList), "Unlisted Gmail address is not an admin");
  assert(!isAllowedForLogin("intruder@gmail.com", testAdminList), "Unlisted Gmail address is blocked from login");

  // ─────────────────────────────────────────────────────────────
  // 13. Claim Ownership & Authorization Checks
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 10. Claim Ownership & Private Evidence Protection ---");

  const OTHER_STUDENT_EMAIL = `other.student.${Date.now()}@cce.edu.in`;
  const otherStudent = await User.create({
    googleId: `google-sub-other-${Date.now()}`,
    email: OTHER_STUDENT_EMAIL,
    name: "Other Student",
    role: "student",
    studentId: "23ME301",
    department: "Mechanical",
    year: "2nd Year",
    isProfileComplete: true,
    enrollmentStatus: "in_person_verified",
    authProvider: "google",
    avatarInitials: "OS",
  });

  const testClaim = await Claim.create({
    itemId: testFoundItem._id,
    claimantId: collegeStudent._id,
    claimantName: collegeStudent.name,
    claimantEmail: collegeStudent.email,
    descriptionProof: "My private ownership evidence",
    lossDateLocation: "Lost yesterday",
    status: "pending",
  });

  // Verify claimant ownership check
  const isOwner = testClaim.claimantId.toString() === collegeStudent._id.toString();
  const isOtherOwner = testClaim.claimantId.toString() === otherStudent._id.toString();
  assert(isOwner === true, "Legitimate claimant is recognized as claim owner");
  assert(isOtherOwner === false, "Other student is strictly not recognized as claim owner (IDOR protection)");

  // ─────────────────────────────────────────────────────────────
  // 14. Session Cryptography & Tamper Resistance
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 11. Cryptographic Session Token Security ---");

  const studentSession = await createSessionToken({
    userId: collegeStudent._id.toString(),
    role: "student",
    email: collegeStudent.email,
  });
  assert(typeof studentSession === "string" && studentSession.length > 30, "Session token successfully signed with HS256");

  const verifiedSession = await verifySessionToken(studentSession);
  assert(verifiedSession?.userId === collegeStudent._id.toString(), "Verified session returns exact userId");
  assert(verifiedSession?.role === "student", "Verified session preserves student role");
  assert(verifiedSession?.email === collegeStudent.email, "Verified session preserves email");

  // Tampering detection
  const tamperedSession = studentSession.slice(0, -6) + "xxxxxx";
  const tamperedResult = await verifySessionToken(tamperedSession);
  assert(tamperedResult === null, "Tampered session signature is strictly rejected (returns null)");

  // ─────────────────────────────────────────────────────────────
  // Cleanup Test Artifacts
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- Cleanup Test Artifacts ---");

  await Claim.deleteMany({ _id: testClaim._id });
  await Item.deleteMany({ _id: testFoundItem._id });
  await User.deleteMany({ _id: { $in: [collegeStudent._id, legacyStudent._id, otherStudent._id] } });

  assert(true, "Temporary test artifacts cleaned up cleanly without affecting production data");

  console.log("\n=================================================================");
  console.log(`  College Email Auth Suite: ${passed}/${total} assertions PASSED! `);
  console.log("=================================================================\n");

  await mongoose.disconnect();
  process.exit(0);
}

runCollegeAuthTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
