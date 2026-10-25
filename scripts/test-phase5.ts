import mongoose from "mongoose";
import { connectToDatabase } from "../lib/db/mongodb";
import { createSessionToken } from "../lib/auth/session";
import { Notification } from "../models/Notification";
import { getSafeRedirectUrl } from "../lib/utils/redirect";

const BASE_URL = "http://localhost:3000";

async function runPhase5Tests() {
  console.log("=================================================================");
  console.log("         Foundit Phase 5: Activity, Profile & Auth Tests         ");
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

  await connectToDatabase();

  const student1Id = "6ad6ea9378669db458aaee11"; // Sidharth K
  const student2Id = "6ad6ea9378669db458aaee15"; // Neha P
  const adminId = "6ad6ea9378669db458aaee13";    // Campus Security Admin

  const tokenStudent1 = await createSessionToken({
    userId: student1Id,
    role: "student",
    email: "sidharth.k@college.ac.in",
  });

  const tokenStudent2 = await createSessionToken({
    userId: student2Id,
    role: "student",
    email: "neha.p@college.ac.in",
  });

  const tokenAdmin = await createSessionToken({
    userId: adminId,
    role: "admin",
    email: "admin@college.ac.in",
  });

  // Track created test records for non-destructive cleanup
  const cleanupNotificationIds: mongoose.Types.ObjectId[] = [];

  try {
    // -------------------------------------------------------------
    // Test Group 1: Unauthenticated Endpoint Guards
    // -------------------------------------------------------------
    console.log("--- 1. Testing Unauthenticated Guards ---");
    const unauthNotifsRes = await fetch(`${BASE_URL}/api/notifications`);
    assert(unauthNotifsRes.status === 401, "GET /api/notifications without session returns 401 Unauthorized");

    const unauthMarkAllRes = await fetch(`${BASE_URL}/api/notifications`, { method: "POST" });
    assert(unauthMarkAllRes.status === 401, "POST /api/notifications without session returns 401 Unauthorized");

    const dummyId = new mongoose.Types.ObjectId().toString();
    const unauthPatchRes = await fetch(`${BASE_URL}/api/notifications/${dummyId}/read`, { method: "PATCH" });
    assert(unauthPatchRes.status === 401, "PATCH /api/notifications/:id/read without session returns 401 Unauthorized");

    // -------------------------------------------------------------
    // Test Group 2: Demo Account Allowlist & Role Escalation Protection
    // -------------------------------------------------------------
    console.log("\n--- 2. Testing Demo Account Allowlist & Role Security ---");
    // 2a: Valid student login
    const validStudentRes = await fetch(`${BASE_URL}/api/auth/demo-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "sidharth.k@college.ac.in" }),
    });
    assert(validStudentRes.status === 200, "Approved student email logs in successfully (200 OK)");
    const studentData = await validStudentRes.json();
    assert(studentData.user.role === "student", "Role is strictly derived from MongoDB record (student)");

    // 2b: Valid admin login
    const validAdminRes = await fetch(`${BASE_URL}/api/auth/demo-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@college.ac.in" }),
    });
    assert(validAdminRes.status === 200, "Approved admin email logs in successfully (200 OK)");
    const adminData = await validAdminRes.json();
    assert(adminData.user.role === "admin", "Admin role strictly determined by MongoDB record");

    // 2c: Unapproved email rejection (Arbitrary identity / Escalation prevention)
    const unapprovedRes = await fetch(`${BASE_URL}/api/auth/demo-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "attacker@external.edu" }),
    });
    assert(unapprovedRes.status === 401, "Unapproved email rejected by allowlist (401 Unauthorized)");

    // 2d: Client attempting to inject a role is completely ignored
    const forgedRoleRes = await fetch(`${BASE_URL}/api/auth/demo-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "sidharth.k@college.ac.in",
        role: "admin", // Malicious attempt to escalate student to admin
      }),
    });
    const forgedData = await forgedRoleRes.json();
    assert(forgedData.user.role === "student", "Client-supplied role ignored; remains verified student");

    // -------------------------------------------------------------
    // Test Group 3: Isolated Notification Lifecycle & IDOR Protection
    // -------------------------------------------------------------
    console.log("\n--- 3. Testing Notification Lifecycle & Atomic IDOR Scoping ---");
    // Create isolated test notifications for Student 1 and Student 2
    const testNotif1 = await Notification.create({
      userId: new mongoose.Types.ObjectId(student1Id),
      title: "Test Alert Student 1",
      message: "Isolated notification for Sidharth K",
      link: "/activity",
      isRead: false,
    });
    cleanupNotificationIds.push(testNotif1._id);

    const testNotif2 = await Notification.create({
      userId: new mongoose.Types.ObjectId(student2Id),
      title: "Test Alert Student 2",
      message: "Confidential notification for Neha P",
      link: "/activity",
      isRead: false,
    });
    cleanupNotificationIds.push(testNotif2._id);

    // 3a: Student 1 queries notifications: must see testNotif1 but NOT testNotif2
    const student1NotifsRes = await fetch(`${BASE_URL}/api/notifications`, {
      headers: { Cookie: `foundit_session=${tokenStudent1}` },
    });
    assert(student1NotifsRes.status === 200, "GET /api/notifications returns 200 OK for Student 1");
    const student1NotifsData = await student1NotifsRes.json();
    const student1HasOwn = student1NotifsData.notifications.some((n: any) => n.id === testNotif1._id.toString());
    const student1HasOther = student1NotifsData.notifications.some((n: any) => n.id === testNotif2._id.toString());
    assert(student1HasOwn, "Student 1 receives their own notification");
    assert(!student1HasOther, "Student 1 CANNOT see Student 2's notification (IDOR isolation verified)");

    // 3b: Student 1 marks their own notification as read
    const markOwnRes = await fetch(`${BASE_URL}/api/notifications/${testNotif1._id}/read`, {
      method: "PATCH",
      headers: { Cookie: `foundit_session=${tokenStudent1}` },
    });
    assert(markOwnRes.status === 200, "Student 1 marks own notification as read (200 OK)");
    const markOwnData = await markOwnRes.json();
    assert(markOwnData.notification.isRead === true, "Notification isRead updated to true");

    // 3c: Repeated request on already read notification succeeds idempotently
    const repeatMarkRes = await fetch(`${BASE_URL}/api/notifications/${testNotif1._id}/read`, {
      method: "PATCH",
      headers: { Cookie: `foundit_session=${tokenStudent1}` },
    });
    assert(repeatMarkRes.status === 200, "Repeated mark-as-read succeeds idempotently (200 OK)");

    // 3d: Cross-user IDOR update: Student 1 attempts to mark Student 2's notification
    const crossUserPatchRes = await fetch(`${BASE_URL}/api/notifications/${testNotif2._id}/read`, {
      method: "PATCH",
      headers: { Cookie: `foundit_session=${tokenStudent1}` },
    });
    assert(
      crossUserPatchRes.status === 404,
      "Cross-user notification update rejected with 404 Not Found (atomic user scoping verified)"
    );

    // Verify Student 2's notification remains unread in database
    const dbNotif2 = await Notification.findById(testNotif2._id);
    assert(dbNotif2?.isRead === false, "Student 2's notification remains unread (tampering prevented)");

    // -------------------------------------------------------------
    // Test Group 4: Session Invalidation & Logout
    // -------------------------------------------------------------
    console.log("\n--- 4. Testing Sign Out & Cookie Invalidation ---");
    const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: `foundit_session=${tokenStudent1}` },
    });
    assert(logoutRes.status === 200, "POST /api/auth/logout returns 200 OK");
    const setCookieHeader = (logoutRes.headers.get("set-cookie") || "").toLowerCase();
    assert(
      setCookieHeader.includes("foundit_session=") &&
      (setCookieHeader.includes("max-age=0") || setCookieHeader.includes("expires=")),
      "Logout header clears foundit_session cookie with immediate expiration"
    );

    // -------------------------------------------------------------
    // Test Group 5: Open Redirect Protection
    // -------------------------------------------------------------
    console.log("\n--- 5. Testing Open Redirect Safeguards ---");
    assert(getSafeRedirectUrl("/activity") === "/activity", "Valid internal relative path allowed");
    assert(getSafeRedirectUrl("/items/123?tab=claim") === "/items/123?tab=claim", "Internal path with query allowed");
    assert(getSafeRedirectUrl("https://evil.com/phish") === "/", "Absolute external URL blocked and falls back to '/'");
    assert(getSafeRedirectUrl("//evil.com") === "/", "Protocol-relative URL blocked and falls back to '/'");
    assert(getSafeRedirectUrl("javascript:alert(1)") === "/", "JavaScript scheme blocked and falls back to '/'");
    assert(getSafeRedirectUrl("/\\evil.com") === "/", "Backslash bypass attempt blocked and falls back to '/'");
    assert(getSafeRedirectUrl(null) === "/", "Null target safely falls back to '/'");

    console.log(`\n=================================================================`);
    console.log(`✓ All ${passed}/${total} Phase 5 Tests Passed Successfully!`);
    console.log(`=================================================================\n`);
  } finally {
    // Non-destructive cleanup: delete ONLY the isolated test notifications created by this test
    if (cleanupNotificationIds.length > 0) {
      await Notification.deleteMany({ _id: { $in: cleanupNotificationIds } });
      console.log(`Cleaned up ${cleanupNotificationIds.length} isolated test notification records.`);
    }
  }
}

runPhase5Tests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Phase 5 test execution failed:", err);
    process.exit(1);
  });
