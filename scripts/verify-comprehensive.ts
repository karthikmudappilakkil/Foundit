import mongoose from "mongoose";
import { connectToDatabase } from "../lib/db/mongodb";
import { createSessionToken } from "../lib/auth/session";
import { Item } from "../models/Item";
import { Claim } from "../models/Claim";
import { Notification } from "../models/Notification";
import { User } from "../models/User";

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

async function verifyAll() {
  console.log("=================================================================");
  console.log("   Foundit: Focused Verification Against Live Atlas & Real App   ");
  console.log("=================================================================\n");

  await connectToDatabase();
  const db = mongoose.connection.db!;

  // Baseline record counts
  const initialItemCount = await Item.countDocuments();
  const initialClaimCount = await Claim.countDocuments();
  const initialNotificationCount = await Notification.countDocuments();

  console.log("--- Baseline Database Counts ---");
  console.log(`Initial Items: ${initialItemCount}`);
  console.log(`Initial Claims: ${initialClaimCount}`);
  console.log(`Initial Notifications: ${initialNotificationCount}\n`);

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

  // Helper to login demo users
  async function loginAs(email: string) {
    const res = await fetch(`${BASE_URL}/api/auth/demo-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      throw new Error(`Failed to login as ${email}: status ${res.status}`);
    }
    const data = await res.json();
    return data.user;
  }

  // Ensure demo accounts are verified
  await User.updateOne(
    { email: "sidharth.k@college.ac.in" },
    { $set: { isProfileComplete: true, studentId: "23CSE042", department: "B.Tech CSE", year: "2nd Year" } }
  );
  await User.updateOne(
    { email: "neha.p@college.ac.in" },
    { $set: { isProfileComplete: true, studentId: "22ECE018", department: "B.Tech ECE", year: "3rd Year" } }
  );
  await User.updateOne(
    { email: "arun.m@college.ac.in" },
    { $set: { isProfileComplete: true, studentId: "21ME035", department: "B.Tech ME", year: "4th Year" } }
  );

  const studentFinder = await loginAs("sidharth.k@college.ac.in"); // Student 1
  const studentClaimant = await loginAs("neha.p@college.ac.in");   // Student 2
  const studentCompetitor = await loginAs("arun.m@college.ac.in"); // Student 3
  const adminUser = await loginAs("admin@college.ac.in");          // Admin

  const tokenFinder = await createSessionToken({
    userId: studentFinder.id,
    role: "student",
    email: studentFinder.email,
  });

  const tokenClaimant = await createSessionToken({
    userId: studentClaimant.id,
    role: "student",
    email: studentClaimant.email,
  });

  const tokenCompetitor = await createSessionToken({
    userId: studentCompetitor.id,
    role: "student",
    email: studentCompetitor.email,
  });

  const tokenAdmin = await createSessionToken({
    userId: adminUser.id,
    role: "admin",
    email: adminUser.email,
  });

  const createdItemIds: string[] = [];

  try {
    // =========================================================================
    // SECTION 1: Live MongoDB Claims Indexes Inspection
    // =========================================================================
    console.log("--- Section 1: Live Atlas Claims Indexes Verification ---");
    const indexes = await db.collection("claims").indexes();

    const legacyIndex = indexes.find(
      (idx) => idx.name === "itemId_1_claimantId_1" && !idx.partialFilterExpression
    );
    assert(!legacyIndex, "Old unconditional itemId_1_claimantId_1 unique index is strictly absent");

    const activePartialIndex = indexes.find(
      (idx) => idx.name === "unique_active_claim_per_claimant_item"
    );
    assert(!!activePartialIndex, "Partial unique index 'unique_active_claim_per_claimant_item' exists");
    assert(activePartialIndex?.unique === true, "Active claim index is unique: true");
    assert(
      JSON.stringify(activePartialIndex?.partialFilterExpression) ===
        JSON.stringify({ status: { $in: ["pending", "approved"] } }),
      "Active claim partialFilterExpression matches { status: { $in: ['pending', 'approved'] } }"
    );

    const approvedPartialIndex = indexes.find(
      (idx) => idx.name === "unique_approved_claim_per_item"
    );
    assert(!!approvedPartialIndex, "Partial unique index 'unique_approved_claim_per_item' exists");
    assert(approvedPartialIndex?.unique === true, "Approved claim index is unique: true");
    assert(
      JSON.stringify(approvedPartialIndex?.partialFilterExpression) ===
        JSON.stringify({ status: "approved" }),
      "Approved claim partialFilterExpression matches { status: 'approved' }"
    );

    // =========================================================================
    // SECTION 2: Duplicate Claim Bug Workflow Test (Item Detail + Sessions)
    // =========================================================================
    console.log("\n--- Section 2: Duplicate Claim Bug Verification Across Sessions ---");

    // Finder creates a found item
    const foundItemPayload = {
      name: "Sony WH-1000XM4 Headphones Live Audit " + Date.now(),
      category: "electronics",
      description: "Silver case found on cafeteria table near entrance",
      location: "Main Cafeteria",
      itemDate: new Date().toISOString(),
      custodyLocation: "Campus Security Desk",
    };

    const createFoundRes = await fetch(`${BASE_URL}/api/reports/found`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenFinder}`,
      },
      body: JSON.stringify(foundItemPayload),
    });
    assert(createFoundRes.status === 201, "Finder successfully reports found item (201 Created)");
    const foundItemData = await createFoundRes.json();
    const testItemId = foundItemData.item.id;
    createdItemIds.push(testItemId);

    // Claimant views item detail -> userClaimStatus is null
    const initialViewRes = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
      headers: { Cookie: `foundit_session=${tokenClaimant}` },
    });
    const initialViewData = await initialViewRes.json();
    assert(initialViewData.claimState.userClaimStatus === null, "Claimant has userClaimStatus: null initially");

    // Claimant submits claim
    const submitClaimRes = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenClaimant}`,
      },
      body: JSON.stringify({
        itemId: testItemId,
        descriptionProof: "Silver case with minor zipper fray and customized blue cable inside",
        lossDateLocation: "Lost during lunch on Wednesday in the cafeteria",
      }),
    });
    assert(submitClaimRes.status === 201, "Claimant submits claim successfully (201 Created)");
    const claimRecord = await submitClaimRes.json();
    const claimId = claimRecord.claimId;

    // Refresh item detail page (HTTP GET /api/items/[id])
    const refreshViewRes = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
      headers: { Cookie: `foundit_session=${tokenClaimant}` },
    });
    const refreshViewData = await refreshViewRes.json();
    assert(
      refreshViewData.claimState.userClaimStatus === "pending",
      "Page refresh: userClaimStatus remains authoritative 'pending'"
    );

    // Navigate away to activity, then return to item detail
    const activityRes = await fetch(`${BASE_URL}/api/claims`, {
      headers: { Cookie: `foundit_session=${tokenClaimant}` },
    });
    assert(activityRes.status === 200, "Navigate away to /api/claims succeeds");

    const returnViewRes = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
      headers: { Cookie: `foundit_session=${tokenClaimant}` },
    });
    const returnViewData = await returnViewRes.json();
    assert(
      returnViewData.claimState.userClaimStatus === "pending",
      "Navigate away and return: userClaimStatus remains 'pending'"
    );

    // Log out and log back in (new session token issued)
    const freshTokenClaimant = await createSessionToken({
      userId: studentClaimant.id,
      role: "student",
      email: studentClaimant.email,
    });
    const freshLoginViewRes = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
      headers: { Cookie: `foundit_session=${freshTokenClaimant}` },
    });
    const freshLoginData = await freshLoginViewRes.json();
    assert(
      freshLoginData.claimState.userClaimStatus === "pending",
      "Fresh login: userClaimStatus is strictly preserved from database as 'pending'"
    );

    // Submit claim API directly a second time from same user
    const directDuplicateRes = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenClaimant}`,
      },
      body: JSON.stringify({
        itemId: testItemId,
        descriptionProof: "Direct second attempt to submit another claim for the headphones",
      }),
    });
    assert(directDuplicateRes.status === 409, "Direct second claim API submission rejected with 409 Conflict");
    const directDuplicateData = await directDuplicateRes.json();
    assert(
      directDuplicateData.status === "pending",
      "Conflict response accurately identifies existing pending claim"
    );

    // Confirm database still contains exactly one active claim for this user/item
    const activeClaimCount = await Claim.countDocuments({
      itemId: testItemId,
      claimantId: studentClaimant.id,
      status: { $in: ["pending", "approved"] },
    });
    assert(activeClaimCount === 1, "Database contains strictly 1 active claim for claimant");

    // =========================================================================
    // SECTION 3: Concurrent Claims & Race Condition Testing
    // =========================================================================
    console.log("\n--- Section 3: Concurrent Claims Race Conditions ---");

    const raceItem = await Item.create({
      type: "found",
      name: "Apple Pencil Gen 2 Race Audit " + Date.now(),
      category: "accessories",
      description: "Found under desk in Lab 301",
      location: "Lab 301",
      itemDate: new Date(),
      reportedBy: studentFinder.id,
      status: "active",
    });
    createdItemIds.push(raceItem._id.toString());

    // Submit two simultaneous claim requests for the same user and item
    const concurrentResponses = await Promise.all([
      fetch(`${BASE_URL}/api/claims`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `foundit_session=${tokenCompetitor}`,
        },
        body: JSON.stringify({
          itemId: raceItem._id.toString(),
          descriptionProof: "Simultaneous request Alpha with small dent near tip",
        }),
      }),
      fetch(`${BASE_URL}/api/claims`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `foundit_session=${tokenCompetitor}`,
        },
        body: JSON.stringify({
          itemId: raceItem._id.toString(),
          descriptionProof: "Simultaneous request Beta with small dent near tip",
        }),
      }),
    ]);

    const cStatuses = concurrentResponses.map((r) => r.status);
    assert(
      cStatuses.includes(201) && cStatuses.includes(409),
      `Simultaneous requests handled cleanly: exactly one 201 and one 409 (got: [${cStatuses.join(", ")}])`
    );
    assert(!cStatuses.includes(500), "No 500 internal server errors on race condition");

    // Submit competing claim from Claimant (different user)
    const competingRes = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenClaimant}`,
      },
      body: JSON.stringify({
        itemId: raceItem._id.toString(),
        descriptionProof: "I am claimant Neha and this Apple Pencil is mine",
      }),
    });
    assert(competingRes.status === 201, "Competing claim from different student accepted while item active (201 Created)");

    // Verify exactly two pending claims in database for this item
    const pendingRaceClaims = await Claim.countDocuments({
      itemId: raceItem._id,
      status: "pending",
    });
    assert(pendingRaceClaims === 2, "Database contains exactly 2 pending claims from two separate students");

    // =========================================================================
    // SECTION 4: Rejected Claims Lifecycle & Retry Behavior
    // =========================================================================
    console.log("\n--- Section 4: Rejected Claims Lifecycle & Retry Verification ---");

    // Admin rejects first claim (claimId) on headphones
    const rejectRes = await fetch(`${BASE_URL}/api/admin/claims/${claimId}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({
        action: "reject",
        adminNotes: "Insufficient description of headphone serial engraving. Please provide more proof.",
      }),
    });
    assert(rejectRes.status === 200, "Admin rejects claim successfully (200 OK)");

    // Confirm item remains available (active)
    const itemAfterRejection = await Item.findById(testItemId);
    assert(itemAfterRejection?.status === "active", "Item remains 'active' after claim rejection");

    // Confirm claimant sees 'rejected' state on item detail
    const detailAfterRejectRes = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
      headers: { Cookie: `foundit_session=${tokenClaimant}` },
    });
    const detailAfterRejectData = await detailAfterRejectRes.json();
    assert(
      detailAfterRejectData.claimState.userClaimStatus === "rejected",
      "Claimant view reflects userClaimStatus: 'rejected'"
    );

    // Confirm claimant can submit a corrected claim
    const retryClaimRes = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenClaimant}`,
      },
      body: JSON.stringify({
        itemId: testItemId,
        descriptionProof: "Corrected: The serial number ending in 884 is laser-engraved under the left ear cushion.",
        lossDateLocation: "Lost on Wednesday 1:30pm in Cafeteria table 4",
      }),
    });
    assert(retryClaimRes.status === 201, "Claimant successfully submits corrected claim (201 Created)");
    const retryData = await retryClaimRes.json();
    const approvedClaimId = retryData.claimId;

    // Confirm rejected claim remains in history and total claims for user on item is 2
    const totalClaimsForUser = await Claim.find({
      itemId: testItemId,
      claimantId: studentClaimant.id,
    });
    assert(totalClaimsForUser.length === 2, "Rejected claim remains preserved in history alongside new claim");
    assert(
      totalClaimsForUser.filter((c) => c.status === "rejected").length === 1,
      "Exactly 1 rejected claim in history"
    );
    assert(
      totalClaimsForUser.filter((c) => c.status === "pending").length === 1,
      "Exactly 1 active pending claim in history"
    );

    // =========================================================================
    // SECTION 5: Approval, Physical Collection & State Immobility
    // =========================================================================
    console.log("\n--- Section 5: Approval, Collection & State Immobility ---");

    // Also add a competitor claim on headphones before approval
    const compClaimHeadphonesRes = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenCompetitor}`,
      },
      body: JSON.stringify({
        itemId: testItemId,
        descriptionProof: "Competitor claim on headphones",
      }),
    });
    assert(compClaimHeadphonesRes.status === 201, "Competitor submits competing claim before approval");
    const compHeadphoneData = await compClaimHeadphonesRes.json();
    const compClaimId = compHeadphoneData.claimId;

    // Admin approves corrected claim (approvedClaimId)
    const approveRes = await fetch(`${BASE_URL}/api/admin/claims/${approvedClaimId}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({
        action: "approve",
        adminNotes: "Serial number verified against confidential physical item record.",
      }),
    });
    assert(approveRes.status === 200, "Admin approves ownership claim (200 OK)");

    // Determine whether item is immediately resolved upon approval
    const itemAfterApprove = await Item.findById(testItemId);
    assert(itemAfterApprove?.status === "resolved", "Item status is transitioned to 'resolved' upon claim approval");
    assert(
      itemAfterApprove?.resolvedClaimId?.toString() === approvedClaimId,
      "Item.resolvedClaimId is locked to the approved claim ID"
    );

    // Confirm competing claims were automatically rejected
    const compClaimAfterApprove = await Claim.findById(compClaimId);
    assert(compClaimAfterApprove?.status === "rejected", "Competing claim was automatically marked 'rejected'");

    // Confirm approved claim count is exactly 1 for this item in database
    const approvedCount = await Claim.countDocuments({ itemId: testItemId, status: "approved" });
    assert(approvedCount === 1, "Database contains strictly 1 approved claim for this item");

    // Confirm item cannot be claimed by competing users while resolved / awaiting collection
    const competingAttemptAfterApprove = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenCompetitor}`,
      },
      body: JSON.stringify({
        itemId: testItemId,
        descriptionProof: "Late claim attempt on already approved/resolved item",
      }),
    });
    assert(
      competingAttemptAfterApprove.status === 409,
      "Competing claim on resolved/approved item rejected with 409 Conflict"
    );

    // Confirm repeated approval requests cannot corrupt state
    const repeatApproveRes = await fetch(`${BASE_URL}/api/admin/claims/${approvedClaimId}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({ action: "approve" }),
    });
    assert(repeatApproveRes.status === 409, "Repeated approval request rejected with 409 Conflict");

    // =========================================================================
    // SECTION 6: Duplicate Reports Verification
    // =========================================================================
    console.log("\n--- Section 6: Duplicate Reports Verification ---");

    const lostItemPayload = {
      name: "Casio Scientific Calculator FX-991EX " + Date.now(),
      category: "electronics",
      description: "Lost during morning Math lecture in Hall B",
      location: "Lecture Hall B",
      itemDate: new Date().toISOString(),
    };

    // First submission
    const lostReportRes1 = await fetch(`${BASE_URL}/api/reports/lost`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenClaimant}`,
      },
      body: JSON.stringify(lostItemPayload),
    });
    assert(lostReportRes1.status === 201, "First lost report submitted (201 Created)");
    const lostData1 = await lostReportRes1.json();
    const lostItemId1 = lostData1.item.id;
    createdItemIds.push(lostItemId1);

    // Immediate second submission with identical details (simulating double click)
    const lostReportRes2 = await fetch(`${BASE_URL}/api/reports/lost`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenClaimant}`,
      },
      body: JSON.stringify(lostItemPayload),
    });
    assert(lostReportRes2.status === 200, "Rapid identical duplicate report returns 200 OK without duplicate row");
    const lostData2 = await lostReportRes2.json();
    assert(lostData2.item.id === lostItemId1, "Duplicate report returns existing item ID");

    const totalLostMatching = await Item.countDocuments({ name: lostItemPayload.name });
    assert(totalLostMatching === 1, "Database contains exactly 1 item record after duplicate attempt");

    // Similar report from a DIFFERENT student account (must not be blocked)
    const differentStudentReportRes = await fetch(`${BASE_URL}/api/reports/lost`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenCompetitor}`,
      },
      body: JSON.stringify(lostItemPayload),
    });
    assert(
      differentStudentReportRes.status === 201,
      "Legitimate report from a different student is NOT blocked (201 Created)"
    );
    const diffStudentData = await differentStudentReportRes.json();
    createdItemIds.push(diffStudentData.item.id);

    // Legitimate report for a DIFFERENT physical item from the same user (must not be blocked)
    const differentItemPayload = {
      name: "Calculus Early Transcendentals Book " + Date.now(),
      category: "books",
      description: "Hardcover 8th edition with notes inside front cover",
      location: "Lecture Hall B",
      itemDate: new Date().toISOString(),
    };
    const diffItemReportRes = await fetch(`${BASE_URL}/api/reports/lost`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenClaimant}`,
      },
      body: JSON.stringify(differentItemPayload),
    });
    assert(
      diffItemReportRes.status === 201,
      "Legitimate report for different item by same user is NOT blocked (201 Created)"
    );
    const diffItemData = await diffItemReportRes.json();
    createdItemIds.push(diffItemData.item.id);

    // =========================================================================
    // SECTION 7: Student and Admin UI Permissions
    // =========================================================================
    console.log("\n--- Section 7: Student and Admin Permissions Verification ---");

    // Student cannot access admin stats
    const studentStatsRes = await fetch(`${BASE_URL}/api/admin/stats`, {
      headers: { Cookie: `foundit_session=${tokenClaimant}` },
    });
    assert(studentStatsRes.status === 403, "Student accessing /api/admin/stats returns 403 Forbidden");

    // Student cannot access admin claim reviews
    const studentReviewRes = await fetch(`${BASE_URL}/api/admin/claims`, {
      headers: { Cookie: `foundit_session=${tokenClaimant}` },
    });
    assert(studentReviewRes.status === 403, "Student accessing /api/admin/claims returns 403 Forbidden");

    // Admin can access admin stats and claims
    const adminStatsRes = await fetch(`${BASE_URL}/api/admin/stats`, {
      headers: { Cookie: `foundit_session=${tokenAdmin}` },
    });
    assert(adminStatsRes.status === 200, "Admin accessing /api/admin/stats returns 200 OK");

    const adminClaimsRes = await fetch(`${BASE_URL}/api/admin/claims`, {
      headers: { Cookie: `foundit_session=${tokenAdmin}` },
    });
    assert(adminClaimsRes.status === 200, "Admin accessing /api/admin/claims returns 200 OK");

    // Admin cannot claim catalog items
    const adminClaimAttempt = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({
        itemId: testItemId,
        descriptionProof: "Admin attempting to claim catalog item",
      }),
    });
    assert(adminClaimAttempt.status === 403, "Admin attempting to claim item returns 403 Forbidden");

    // Notifications correspond to actual database decisions
    const claimantNotifs = await Notification.find({
      userId: studentClaimant.id,
      title: { $regex: /Claim Approved/i },
    });
    assert(claimantNotifs.length >= 1, "Claimant received genuine 'Claim Approved' notification");

    const reporterNotifs = await Notification.find({
      userId: studentFinder.id,
      title: { $regex: /Found Item Resolved/i },
    });
    assert(reporterNotifs.length >= 1, "Reporter received genuine 'Found Item Resolved' notification");

    console.log("\n=================================================================");
    console.log(`   ALL VERIFICATIONS PASSED: ${passed}/${total} assertions passed!`);
    console.log("=================================================================\n");
  } finally {
    // Non-destructive cleanup of test records created during this run
    console.log("Cleaning up verified test records...");
    for (const itemId of createdItemIds) {
      await Claim.deleteMany({ itemId });
      await Item.deleteOne({ _id: itemId });
    }
    await Notification.deleteMany({
      message: { $regex: /Live Audit|Race Audit/i },
    });
    console.log("Cleanup complete.");

    const finalItemCount = await Item.countDocuments();
    const finalClaimCount = await Claim.countDocuments();
    console.log(`Final Items count: ${finalItemCount} (baseline: ${initialItemCount})`);
    console.log(`Final Claims count: ${finalClaimCount} (baseline: ${initialClaimCount})`);
    process.exit(0);
  }
}

verifyAll().catch((err) => {
  console.error("Verification suite failed:", err);
  process.exit(1);
});
