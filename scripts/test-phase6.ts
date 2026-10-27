import mongoose from "mongoose";
import { connectToDatabase } from "../lib/db/mongodb";
import { createSessionToken } from "../lib/auth/session";
import { Item } from "../models/Item";
import { Claim } from "../models/Claim";
import { Notification } from "../models/Notification";
import { User } from "../models/User";

const BASE_URL = "http://localhost:3000";

async function runPhase6Tests() {
  console.log("=================================================================");
  console.log("   Foundit Phase 6: Admin Workflows & Authorization Enforcement   ");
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

  // Non-destructively initialize & resolve actual database personas via API
  async function loginAs(email: string) {
    const res = await fetch(`${BASE_URL}/api/auth/demo-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      throw new Error(`Failed to initialize/login as ${email}: status ${res.status}`);
    }
    const data = await res.json();
    return data.user;
  }

  const student1 = await loginAs("sidharth.k@college.ac.in");
  const student2 = await loginAs("neha.p@college.ac.in");
  const student3 = await loginAs("arun.m@college.ac.in");
  const admin = await loginAs("admin@college.ac.in");

  const student1Id = student1.id;
  const student2Id = student2.id;
  const student3Id = student3.id;
  const adminId = admin.id;

  const tokenStudent1 = await createSessionToken({
    userId: student1Id,
    role: "student",
    email: student1.email,
  });

  const tokenStudent2 = await createSessionToken({
    userId: student2Id,
    role: "student",
    email: student2.email,
  });

  const tokenAdmin = await createSessionToken({
    userId: adminId,
    role: "admin",
    email: admin.email,
  });

  // Isolated tracking for non-destructive test cleanup
  const cleanupItemIds: mongoose.Types.ObjectId[] = [];
  const cleanupClaimIds: mongoose.Types.ObjectId[] = [];
  const cleanupNotificationIds: mongoose.Types.ObjectId[] = [];

  try {
    // -------------------------------------------------------------
    // Test Group 1: Server-Side Authorization Enforcement (401 & 403)
    // -------------------------------------------------------------
    console.log("--- 1. Testing Server-Side Admin Authorization Guards ---");
    const testDummyId = new mongoose.Types.ObjectId().toString();

    // 1a. Unauthenticated Requests (401 Unauthorized)
    const unauthStats = await fetch(`${BASE_URL}/api/admin/stats`);
    assert(unauthStats.status === 401, "GET /api/admin/stats without session returns 401");

    const unauthClaims = await fetch(`${BASE_URL}/api/admin/claims`);
    assert(unauthClaims.status === 401, "GET /api/admin/claims without session returns 401");

    const unauthClaimDetail = await fetch(`${BASE_URL}/api/admin/claims/${testDummyId}`);
    assert(unauthClaimDetail.status === 401, "GET /api/admin/claims/:id without session returns 401");

    const unauthDecision = await fetch(`${BASE_URL}/api/admin/claims/${testDummyId}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "approve" }),
    });
    assert(unauthDecision.status === 401, "POST /api/admin/claims/:id/decision without session returns 401");

    const unauthItems = await fetch(`${BASE_URL}/api/admin/items`);
    assert(unauthItems.status === 401, "GET /api/admin/items without session returns 401");

    // 1b. Student Role Requests (403 Forbidden - Role Enforcement)
    const studentStats = await fetch(`${BASE_URL}/api/admin/stats`, {
      headers: { Cookie: `foundit_session=${tokenStudent1}` },
    });
    assert(studentStats.status === 403, "Student accessing /api/admin/stats returns 403 Forbidden");

    const studentClaims = await fetch(`${BASE_URL}/api/admin/claims`, {
      headers: { Cookie: `foundit_session=${tokenStudent1}` },
    });
    assert(studentClaims.status === 403, "Student accessing /api/admin/claims returns 403 Forbidden");

    const studentClaimDetail = await fetch(`${BASE_URL}/api/admin/claims/${testDummyId}`, {
      headers: { Cookie: `foundit_session=${tokenStudent1}` },
    });
    assert(studentClaimDetail.status === 403, "Student accessing /api/admin/claims/:id returns 403 Forbidden");

    const studentDecision = await fetch(`${BASE_URL}/api/admin/claims/${testDummyId}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenStudent1}`,
      },
      body: JSON.stringify({ action: "approve" }),
    });
    assert(studentDecision.status === 403, "Student attempting claim decision returns 403 Forbidden");

    const studentItems = await fetch(`${BASE_URL}/api/admin/items`, {
      headers: { Cookie: `foundit_session=${tokenStudent1}` },
    });
    assert(studentItems.status === 403, "Student accessing /api/admin/items returns 403 Forbidden");

    // 1c. Admin Authorized Access (200 OK)
    const adminStats = await fetch(`${BASE_URL}/api/admin/stats`, {
      headers: { Cookie: `foundit_session=${tokenAdmin}` },
    });
    assert(adminStats.status === 200, "Admin accessing /api/admin/stats returns 200 OK");
    const statsData = await adminStats.json();
    assert(typeof statsData.stats.pendingClaims === "number", "Stats contains pendingClaims counter");

    // -------------------------------------------------------------
    // Test Group 2: Admin Detail Inspection & Verification Privacy
    // -------------------------------------------------------------
    console.log("\n--- 2. Testing Admin Inspection & Secret Verification Isolation ---");
    // Create isolated test item with secret verification answer
    const testSecretAnswer = "Unique S/N 4928-ALPHA with scratch on left bezel";
    const testItem1 = await Item.create({
      type: "found",
      name: "Phase 6 Test Smartwatch",
      category: "electronics",
      description: "Black smartwatch with rubber strap found near basketball court",
      location: "Sports Complex",
      itemDate: new Date(),
      reportedBy: new mongoose.Types.ObjectId(student1Id),
      status: "active",
      secretVerificationData: testSecretAnswer,
    });
    cleanupItemIds.push(testItem1._id);

    // Create single claim by Student 2
    const testClaim1 = await Claim.create({
      itemId: testItem1._id,
      claimantId: new mongoose.Types.ObjectId(student2Id),
      descriptionProof: "Garmin Venu 2 with scratch on the left bezel edge",
      lossDateLocation: "Lost on courts at 5pm",
      status: "pending",
    });
    cleanupClaimIds.push(testClaim1._id);

    // 2a. General Admin Claims list strictly OMITS secretVerificationData
    const adminClaimsListRes = await fetch(`${BASE_URL}/api/admin/claims`, {
      headers: { Cookie: `foundit_session=${tokenAdmin}` },
    });
    assert(adminClaimsListRes.status === 200, "GET /api/admin/claims returns 200 OK");
    const adminClaimsListData = await adminClaimsListRes.json();
    const foundInList = adminClaimsListData.claims.find((c: any) => c.id === testClaim1._id.toString());
    assert(foundInList !== undefined, "Test claim is present in admin claims queue");
    assert(!("secretVerificationData" in foundInList.item), "General admin claim listing strictly omits secretVerificationData");

    // 2b. Student item details endpoint strictly OMITS secretVerificationData
    const studentItemRes = await fetch(`${BASE_URL}/api/items/${testItem1._id}`, {
      headers: { Cookie: `foundit_session=${tokenStudent1}` },
    });
    const studentItemData = await studentItemRes.json();
    assert(!("secretVerificationData" in studentItemData.item), "Student item detail endpoint strictly omits secretVerificationData");

    // 2c. Dedicated Admin Claim Detail endpoint PROVIDES secretVerificationData for review
    const adminClaimDetailRes = await fetch(`${BASE_URL}/api/admin/claims/${testClaim1._id}`, {
      headers: { Cookie: `foundit_session=${tokenAdmin}` },
    });
    assert(adminClaimDetailRes.status === 200, "GET /api/admin/claims/:id returns 200 OK");
    const adminClaimDetailData = await adminClaimDetailRes.json();
    assert(
      adminClaimDetailData.item.secretVerificationData === testSecretAnswer,
      "Admin detail endpoint securely provides secretVerificationData for ownership evaluation"
    );
    assert(adminClaimDetailData.claimant.id === student2Id, "Claimant ID matches expected student");

    // -------------------------------------------------------------
    // Test Group 3: Atomic Claim Approval Transaction
    // -------------------------------------------------------------
    console.log("\n--- 3. Testing Atomic Claim Approval Transaction ---");
    const approveNotes = "Verified scratch position matches finder report. Verified student ID.";
    const approveRes = await fetch(`${BASE_URL}/api/admin/claims/${testClaim1._id}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({
        action: "approve",
        adminNotes: approveNotes,
      }),
    });
    assert(approveRes.status === 200, "POST decision approve returns 200 OK");
    const approveData = await approveRes.json();
    assert(approveData.status === "approved", "Response returns status 'approved'");
    assert(approveData.itemStatus === "resolved", "Response returns itemStatus 'resolved'");

    // Verify Database State directly
    const dbClaim1 = await Claim.findById(testClaim1._id);
    assert(dbClaim1?.status === "approved", "Database claim status transitioned to 'approved'");
    assert(dbClaim1?.reviewedBy?.toString() === adminId, "reviewedBy recorded with admin User ID (Audit Trail)");
    assert(dbClaim1?.reviewedAt !== null && dbClaim1?.reviewedAt !== undefined, "reviewedAt timestamp recorded (Audit Trail)");
    assert(dbClaim1?.adminNotes === approveNotes, "adminNotes recorded faithfully");

    const dbItem1 = await Item.findById(testItem1._id);
    assert(dbItem1?.status === "resolved", "Item status transitioned to 'resolved'");
    assert(
      dbItem1?.resolvedClaimId?.toString() === testClaim1._id.toString(),
      "Item resolvedClaimId set to approved claim ID"
    );

    // Verify Notification Creation inside the transaction
    const claimantNotifs = await Notification.find({ userId: student2Id, isRead: false }).sort({ createdAt: -1 });
    const approvalNotif = claimantNotifs.find((n) => n.title.includes("Approved"));
    assert(approvalNotif !== undefined, "Claimant received claim approval notification");
    if (approvalNotif) cleanupNotificationIds.push(approvalNotif._id);

    // Verify Reporter Notification
    const reporterNotifs = await Notification.find({ userId: student1Id, isRead: false }).sort({ createdAt: -1 });
    const reporterNotif = reporterNotifs.find((n) => n.title.includes("Resolved"));
    assert(reporterNotif !== undefined, "Item reporter received item resolved notification");
    if (reporterNotif) cleanupNotificationIds.push(reporterNotif._id);

    // -------------------------------------------------------------
    // Test Group 4: Competing Claims Handling & Auto-Rejection
    // -------------------------------------------------------------
    console.log("\n--- 4. Testing Competing Claims & Atomic Auto-Rejection ---");
    // Create an item with TWO competing claims
    const competingItem = await Item.create({
      type: "found",
      name: "Phase 6 Competing Test Laptop",
      category: "electronics",
      description: "Grey laptop found in Library study room 3",
      location: "Library",
      itemDate: new Date(),
      reportedBy: new mongoose.Types.ObjectId(student1Id),
      status: "active",
      secretVerificationData: "Dual sticker: React and TypeScript logos",
    });
    cleanupItemIds.push(competingItem._id);

    // Claim A: Student 2 (Neha)
    const claimA = await Claim.create({
      itemId: competingItem._id,
      claimantId: new mongoose.Types.ObjectId(student2Id),
      descriptionProof: "My laptop has React and TypeScript stickers on the back.",
      lossDateLocation: "Lost in study room 3 around 2pm",
      status: "pending",
    });
    cleanupClaimIds.push(claimA._id);

    // Claim B: Student 3 (Arun)
    const claimB = await Claim.create({
      itemId: competingItem._id,
      claimantId: new mongoose.Types.ObjectId(student3Id),
      descriptionProof: "Grey laptop with a plain silver cover.",
      lossDateLocation: "Lost in library yesterday",
      status: "pending",
    });
    cleanupClaimIds.push(claimB._id);

    // Admin checks Claim A detail: competingClaimsCount must be 1
    const checkCompetingRes = await fetch(`${BASE_URL}/api/admin/claims/${claimA._id}`, {
      headers: { Cookie: `foundit_session=${tokenAdmin}` },
    });
    const checkCompetingData = await checkCompetingRes.json();
    assert(checkCompetingData.competingClaimsCount === 1, "Admin detail endpoint detects exactly 1 competing pending claim");

    // Admin approves Claim A
    const approveClaimARes = await fetch(`${BASE_URL}/api/admin/claims/${claimA._id}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({
        action: "approve",
        adminNotes: "Stickers matched secret verification record precisely.",
      }),
    });
    assert(approveClaimARes.status === 200, "Approving Claim A returns 200 OK");
    const approveClaimAData = await approveClaimARes.json();
    assert(approveClaimAData.rejectedCompetingCount === 1, "Response indicates 1 competing claim was automatically rejected");

    // Verify DB state for Claim A and Claim B
    const dbClaimA = await Claim.findById(claimA._id);
    const dbClaimB = await Claim.findById(claimB._id);
    const dbCompetingItem = await Item.findById(competingItem._id);

    assert(dbClaimA?.status === "approved", "Claim A is 'approved'");
    assert(dbClaimB?.status === "rejected", "Claim B is automatically transitioned to 'rejected'");
    assert(
      Boolean(dbClaimB?.adminNotes?.includes("Another ownership claim")),
      "Claim B contains automated rejection justification in adminNotes"
    );
    assert(dbCompetingItem?.status === "resolved", "Item is transitioned to 'resolved'");

    // Verify notifications for both claimants
    const notifsStudent2 = await Notification.find({ userId: student2Id, isRead: false }).sort({ createdAt: -1 });
    const claimANotif = notifsStudent2.find((n) => n.message.includes("Phase 6 Competing Test Laptop") && n.title.includes("Approved"));
    assert(claimANotif !== undefined, "Claimant A received approval notification");
    if (claimANotif) cleanupNotificationIds.push(claimANotif._id);

    const notifsStudent3 = await Notification.find({ userId: student3Id, isRead: false }).sort({ createdAt: -1 });
    const claimBNotif = notifsStudent3.find((n) => n.message.includes("Phase 6 Competing Test Laptop") && n.title.includes("Closed"));
    assert(claimBNotif !== undefined, "Claimant B received competing claim auto-rejection notification");
    if (claimBNotif) cleanupNotificationIds.push(claimBNotif._id);

    // -------------------------------------------------------------
    // Test Group 5: Rejection Workflow & Invariant Status Separation
    // -------------------------------------------------------------
    console.log("\n--- 5. Testing Rejection Workflow & Invariant Status Separation ---");
    const rejectTestItem = await Item.create({
      type: "found",
      name: "Phase 6 Rejection Test Keys",
      category: "keys",
      description: "Set of brass keys with red car fob",
      location: "Parking Lot B",
      itemDate: new Date(),
      reportedBy: new mongoose.Types.ObjectId(student1Id),
      status: "active",
      secretVerificationData: "Toyota fob with cracked button",
    });
    cleanupItemIds.push(rejectTestItem._id);

    const rejectTestClaim = await Claim.create({
      itemId: rejectTestItem._id,
      claimantId: new mongoose.Types.ObjectId(student2Id),
      descriptionProof: "House keys on a blue strap",
      lossDateLocation: "Lost near cafeteria",
      status: "pending",
    });
    cleanupClaimIds.push(rejectTestClaim._id);

    const rejectRes = await fetch(`${BASE_URL}/api/admin/claims/${rejectTestClaim._id}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({
        action: "reject",
        adminNotes: "Description does not match car fob or key count found.",
      }),
    });
    assert(rejectRes.status === 200, "Reject decision returns 200 OK");
    const rejectData = await rejectRes.json();
    assert(rejectData.status === "rejected", "Returned claim status is 'rejected'");
    assert(rejectData.itemStatus === "active", "Returned itemStatus is 'active'");

    // Verify DB state
    const dbRejectClaim = await Claim.findById(rejectTestClaim._id);
    const dbRejectItem = await Item.findById(rejectTestItem._id);
    assert(dbRejectClaim?.status === "rejected", "Claim status is 'rejected'");
    assert(
      dbRejectItem?.status === "active",
      "Invariant Preserved: Item status remains 'active' after rejection (status separation verified)"
    );

    // Verify claimant received rejection notification
    const student2RejectNotifs = await Notification.find({ userId: student2Id, isRead: false }).sort({ createdAt: -1 });
    const rejectNotif = student2RejectNotifs.find((n) => n.title.includes("Not Approved") && n.message.includes("Keys"));
    assert(rejectNotif !== undefined, "Claimant received rejection notification with administrator feedback");
    if (rejectNotif) cleanupNotificationIds.push(rejectNotif._id);

    // -------------------------------------------------------------
    // Test Group 6: Concurrency & Status Validation (409 Conflict)
    // -------------------------------------------------------------
    console.log("\n--- 6. Testing Concurrency & State Transition Conflicts ---");
    // 6a. Attempt to re-approve an already approved claim
    const reApproveRes = await fetch(`${BASE_URL}/api/admin/claims/${testClaim1._id}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({ action: "approve" }),
    });
    assert(reApproveRes.status === 409, "Attempting to re-approve an already approved claim returns 409 Conflict");

    // 6b. Attempt to approve an already rejected claim
    const reRejectRes = await fetch(`${BASE_URL}/api/admin/claims/${rejectTestClaim._id}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({ action: "approve" }),
    });
    assert(reRejectRes.status === 409, "Attempting to approve an already rejected claim returns 409 Conflict");

    // 6c. Attempt to approve a claim on an already resolved item
    const resolvedItem = await Item.create({
      type: "found",
      name: "Already Resolved Umbrella",
      category: "other",
      description: "Black umbrella",
      location: "Library",
      itemDate: new Date(),
      reportedBy: new mongoose.Types.ObjectId(student1Id),
      status: "resolved",
    });
    cleanupItemIds.push(resolvedItem._id);

    const pendingClaimOnResolvedItem = await Claim.create({
      itemId: resolvedItem._id,
      claimantId: new mongoose.Types.ObjectId(student2Id),
      descriptionProof: "My black umbrella",
      status: "pending",
    });
    cleanupClaimIds.push(pendingClaimOnResolvedItem._id);

    const approveOnResolvedRes = await fetch(`${BASE_URL}/api/admin/claims/${pendingClaimOnResolvedItem._id}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({ action: "approve" }),
    });
    assert(
      approveOnResolvedRes.status === 409,
      "Attempting to approve claim on an already resolved item returns 409 Conflict"
    );

    // 6d. Concurrency Simulation: 2 simultaneous approval requests on competing claims
    console.log("Simulating concurrent approval race condition...");
    const raceItem = await Item.create({
      type: "found",
      name: "Race Condition Test Bag",
      category: "accessories",
      description: "Blue backpack",
      location: "Gym",
      itemDate: new Date(),
      reportedBy: new mongoose.Types.ObjectId(student1Id),
      status: "active",
    });
    cleanupItemIds.push(raceItem._id);

    const raceClaim1 = await Claim.create({
      itemId: raceItem._id,
      claimantId: new mongoose.Types.ObjectId(student2Id),
      descriptionProof: "My blue backpack with gym towel",
      status: "pending",
    });
    cleanupClaimIds.push(raceClaim1._id);

    const raceClaim2 = await Claim.create({
      itemId: raceItem._id,
      claimantId: new mongoose.Types.ObjectId(student3Id),
      descriptionProof: "Blue gym bag with water bottle inside",
      status: "pending",
    });
    cleanupClaimIds.push(raceClaim2._id);

    const [raceRes1, raceRes2] = await Promise.all([
      fetch(`${BASE_URL}/api/admin/claims/${raceClaim1._id}/decision`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `foundit_session=${tokenAdmin}`,
        },
        body: JSON.stringify({ action: "approve", adminNotes: "Concurrent Admin 1" }),
      }),
      fetch(`${BASE_URL}/api/admin/claims/${raceClaim2._id}/decision`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `foundit_session=${tokenAdmin}`,
        },
        body: JSON.stringify({ action: "approve", adminNotes: "Concurrent Admin 2" }),
      }),
    ]);

    const raceStatuses = [raceRes1.status, raceRes2.status];
    console.log("Concurrent approval responses:", raceStatuses);
    assert(raceStatuses.includes(200), "Exactly one concurrent approval succeeds with 200 OK");
    assert(raceStatuses.includes(409), "Competing concurrent approval safely rolls back with 409 Conflict");

    console.log(`\n=== All ${passed}/${total} Phase 6 Tests Passed Successfully! ===`);
  } finally {
    // -------------------------------------------------------------
    // Test Group 7: Safe Non-Destructive Cleanup
    // -------------------------------------------------------------
    console.log("\n--- Cleaning up isolated Phase 6 test records ---");
    if (cleanupClaimIds.length > 0) {
      await Claim.deleteMany({ _id: { $in: cleanupClaimIds } });
      console.log(`Cleaned up ${cleanupClaimIds.length} test claims.`);
    }
    if (cleanupItemIds.length > 0) {
      await Item.deleteMany({ _id: { $in: cleanupItemIds } });
      console.log(`Cleaned up ${cleanupItemIds.length} test items.`);
    }
    if (cleanupNotificationIds.length > 0) {
      await Notification.deleteMany({ _id: { $in: cleanupNotificationIds } });
      console.log(`Cleaned up ${cleanupNotificationIds.length} test notifications.`);
    }
    await mongoose.disconnect();
  }
}

runPhase6Tests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error("Test execution failed:", err);
    process.exit(1);
  });

