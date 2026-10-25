import mongoose from "mongoose";
import { connectToDatabase } from "../lib/db/mongodb";
import { createSessionToken } from "../lib/auth/session";
import { Item } from "../models/Item";
import { Claim } from "../models/Claim";
import { Notification } from "../models/Notification";
import { User } from "../models/User";

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

async function runAuditTests() {
  console.log("=================================================================");
  console.log("   Foundit: Cross-Application Workflow, Permissions &           ");
  console.log("            Duplicate Action Regression Audit Suite             ");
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

  // Ensure demo student accounts have complete profiles and verified enrollment
  await User.updateOne(
    { email: "sidharth.k@college.ac.in" },
    { $set: { isProfileComplete: true, enrollmentStatus: "in_person_verified", studentId: "23CSE042", department: "B.Tech CSE", year: "2nd Year" } }
  );
  await User.updateOne(
    { email: "neha.p@college.ac.in" },
    { $set: { isProfileComplete: true, enrollmentStatus: "in_person_verified", studentId: "22ECE018", department: "B.Tech ECE", year: "3rd Year" } }
  );
  await User.updateOne(
    { email: "arun.m@college.ac.in" },
    { $set: { isProfileComplete: true, enrollmentStatus: "in_person_verified", studentId: "21ME035", department: "B.Tech ME", year: "4th Year" } }
  );

  // 1. Resolve demo users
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

  const finderUser = await loginAs("sidharth.k@college.ac.in"); // Student 1 (Finder)
  const claimantUser = await loginAs("neha.p@college.ac.in");    // Student 2 (Claimant)
  const competingUser = await loginAs("arun.m@college.ac.in");   // Student 3 (Competitor)
  const adminUser = await loginAs("admin@college.ac.in");       // Admin

  const tokenFinder = await createSessionToken({
    userId: finderUser.id,
    role: "student",
    email: finderUser.email,
  });

  const tokenClaimant = await createSessionToken({
    userId: claimantUser.id,
    role: "student",
    email: claimantUser.email,
  });

  const tokenCompetitor = await createSessionToken({
    userId: competingUser.id,
    role: "student",
    email: competingUser.email,
  });

  const tokenAdmin = await createSessionToken({
    userId: adminUser.id,
    role: "admin",
    email: adminUser.email,
  });

  const createdItemIds: string[] = [];

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Finder reports a found item
    // -------------------------------------------------------------------------
    console.log("\n--- Group 1: Item Creation and Reporting Duplicate Debounce ---");
    const testItemPayload = {
      name: "Blue Hydroflask 32oz Audit " + Date.now(),
      category: "water_bottles",
      description: "Found near Library 2nd floor silent study room with stickers",
      location: "Library 2nd Floor",
      itemDate: new Date().toISOString(),
      custodyLocation: "Campus Security Desk",
    };

    const reportRes1 = await fetch(`${BASE_URL}/api/reports/found`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenFinder}`,
      },
      body: JSON.stringify(testItemPayload),
    });

    if (reportRes1.status !== 201) {
      const errText = await reportRes1.text();
      console.error("DEBUG reportRes1 error:", reportRes1.status, errText);
    }
    assert(reportRes1.status === 201, "Finder successfully reports found item (201 Created)");
    const reportData1 = await reportRes1.json();
    const itemId = reportData1.item.id;
    createdItemIds.push(itemId);

    // -------------------------------------------------------------------------
    // TEST 2: Rapid duplicate report (double-click / network retry within 60s)
    // -------------------------------------------------------------------------
    const reportRes2 = await fetch(`${BASE_URL}/api/reports/found`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenFinder}`,
      },
      body: JSON.stringify(testItemPayload),
    });

    assert(reportRes2.status === 200, "Rapid identical report returns 200 OK without creating duplicate record");
    const reportData2 = await reportRes2.json();
    assert(reportData2.item.id === itemId, "Duplicate report response returns existing item ID");

    const duplicateCount = await Item.countDocuments({ name: testItemPayload.name });
    assert(duplicateCount === 1, "Database contains exactly 1 item record after duplicate submission attempt");

    // -------------------------------------------------------------------------
    // TEST 3: Admin cannot submit claims on catalog items (Conflict of Interest)
    // -------------------------------------------------------------------------
    console.log("\n--- Group 2: Role Authorization and Ineligible Claims ---");
    const adminClaimRes = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({
        itemId,
        descriptionProof: "I am an admin attempting to claim this student item for personal use",
      }),
    });
    assert(adminClaimRes.status === 403, "Admin attempt to claim catalog item is rejected with 403 Forbidden");

    // -------------------------------------------------------------------------
    // TEST 4: Finder cannot claim their own found report
    // -------------------------------------------------------------------------
    const finderClaimRes = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenFinder}`,
      },
      body: JSON.stringify({
        itemId,
        descriptionProof: "I found this item and I also want to claim it as mine",
      }),
    });
    assert(finderClaimRes.status === 400, "Finder cannot claim their own found item (400 Bad Request)");

    // -------------------------------------------------------------------------
    // TEST 5: Student 2 views item detail - no claim yet
    // -------------------------------------------------------------------------
    console.log("\n--- Group 3: Contextual Item Detail State & Claim Submission ---");
    const itemDetailRes1 = await fetch(`${BASE_URL}/api/items/${itemId}`, {
      headers: {
        Cookie: `foundit_session=${tokenClaimant}`,
      },
    });
    assert(itemDetailRes1.status === 200, "Claimant fetches item detail successfully");
    const itemDetailData1 = await itemDetailRes1.json();
    assert(itemDetailData1.claimState.userClaimStatus === null, "Claimant has no claim initially (userClaimStatus is null)");
    assert(itemDetailData1.claimState.hasApprovedClaim === false, "Item has no approved claim initially");
    assert(itemDetailData1.claimState.isReporter === false, "Claimant is not the reporter");

    // -------------------------------------------------------------------------
    // TEST 6: Student 2 submits an ownership claim
    // -------------------------------------------------------------------------
    const claimRes1 = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenClaimant}`,
      },
      body: JSON.stringify({
        itemId,
        descriptionProof: "It has a scratch on the bottom rim and a sticker from Yellowstone National Park",
        lossDateLocation: "Lost on Tuesday afternoon near Library 2nd floor",
      }),
    });
    assert(claimRes1.status === 201, "Claimant successfully submits ownership claim (201 Created)");
    const claimData1 = await claimRes1.json();
    const claimId1 = claimData1.claimId;
    assert(claimData1.status === "pending", "Claim status is initialized to 'pending'");

    // -------------------------------------------------------------------------
    // TEST 7: Page refresh / Re-fetching item detail returns 'pending' claim status
    // -------------------------------------------------------------------------
    const itemDetailRes2 = await fetch(`${BASE_URL}/api/items/${itemId}`, {
      headers: {
        Cookie: `foundit_session=${tokenClaimant}`,
      },
    });
    assert(itemDetailRes2.status === 200, "Claimant re-fetches item detail after submission");
    const itemDetailData2 = await itemDetailRes2.json();
    assert(itemDetailData2.claimState.userClaimStatus === "pending", "Claimant claim state is authoritative 'pending'");
    assert(itemDetailData2.claimState.userClaimId === claimId1, "Item detail returns active claimId");

    // -------------------------------------------------------------------------
    // TEST 8: Log out and log back in (new session) - claim remains and is recognized
    // -------------------------------------------------------------------------
    const tokenClaimantNewSession = await createSessionToken({
      userId: claimantUser.id,
      role: "student",
      email: claimantUser.email,
    });

    const itemDetailRes3 = await fetch(`${BASE_URL}/api/items/${itemId}`, {
      headers: {
        Cookie: `foundit_session=${tokenClaimantNewSession}`,
      },
    });
    const itemDetailData3 = await itemDetailRes3.json();
    assert(itemDetailData3.claimState.userClaimStatus === "pending", "After fresh login, userClaimStatus remains 'pending'");

    // -------------------------------------------------------------------------
    // TEST 9: Duplicate claim submission attempt by same student returns 409
    // -------------------------------------------------------------------------
    console.log("\n--- Group 4: Server & Database Duplicate Claim Prevention ---");
    const duplicateClaimRes = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenClaimant}`,
      },
      body: JSON.stringify({
        itemId,
        descriptionProof: "Submitting a second duplicate claim for the same hydroflask",
      }),
    });
    assert(duplicateClaimRes.status === 409, "Duplicate claim submission returns 409 Conflict");
    const duplicateClaimData = await duplicateClaimRes.json();
    assert(duplicateClaimData.status === "pending", "Duplicate response identifies existing claim status");

    // -------------------------------------------------------------------------
    // TEST 10: Concurrent claim submissions (race condition test)
    // -------------------------------------------------------------------------
    // Create another item for testing concurrent claims
    const concurrentItem = await Item.create({
      type: "found",
      name: "TI-84 Plus Calculator Audit " + Date.now(),
      category: "electronics",
      description: "Found in Room 104 with initials etched on back cover",
      location: "Room 104",
      itemDate: new Date(),
      reportedBy: finderUser.id,
      status: "active",
    });
    createdItemIds.push(concurrentItem._id.toString());

    const concurrentClaims = await Promise.all([
      fetch(`${BASE_URL}/api/claims`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `foundit_session=${tokenCompetitor}`,
        },
        body: JSON.stringify({
          itemId: concurrentItem._id.toString(),
          descriptionProof: "Race condition test claim #1 with battery cover missing",
        }),
      }),
      fetch(`${BASE_URL}/api/claims`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `foundit_session=${tokenCompetitor}`,
        },
        body: JSON.stringify({
          itemId: concurrentItem._id.toString(),
          descriptionProof: "Race condition test claim #2 with battery cover missing",
        }),
      }),
    ]);

    const statuses = concurrentClaims.map((r) => r.status);
    const successCount = statuses.filter((s) => s === 201).length;
    const conflictCount = statuses.filter((s) => s === 409).length;

    assert(successCount === 1, "Exactly one concurrent claim request succeeded (201 Created)");
    assert(conflictCount === 1, "The competing concurrent claim was rejected with 409 Conflict");

    const competitorClaimCount = await Claim.countDocuments({
      itemId: concurrentItem._id,
      claimantId: competingUser.id,
    });
    assert(competitorClaimCount === 1, "Database contains exactly 1 claim record for competitor after race");

    // -------------------------------------------------------------------------
    // TEST 11: Claim rejection allows retry with new evidence
    // -------------------------------------------------------------------------
    console.log("\n--- Group 5: Claim Rejection & Retry Lifecycle ---");
    // Admin rejects Claimant's first claim
    const rejectRes = await fetch(`${BASE_URL}/api/admin/claims/${claimId1}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({
        action: "reject",
        adminNotes: "Description did not match the stickers on the actual bottle. Please provide more details.",
      }),
    });
    assert(rejectRes.status === 200, "Admin rejects claim successfully (200 OK)");

    // Verify item remains active after claim rejection
    const itemAfterReject = await Item.findById(itemId);
    assert(itemAfterReject?.status === "active", "Item remains active after claim rejection");

    // Claimant views item detail -> status is 'rejected'
    const itemDetailRes4 = await fetch(`${BASE_URL}/api/items/${itemId}`, {
      headers: {
        Cookie: `foundit_session=${tokenClaimant}`,
      },
    });
    const itemDetailData4 = await itemDetailRes4.json();
    assert(itemDetailData4.claimState.userClaimStatus === "rejected", "Claimant item detail displays userClaimStatus: 'rejected'");

    // Claimant submits a new retry claim with corrected proof
    const retryClaimRes = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenClaimant}`,
      },
      body: JSON.stringify({
        itemId,
        descriptionProof: "Updated: The stickers are a NASA meatball logo and a Yosemite Bear sticker.",
        lossDateLocation: "Lost on Tuesday afternoon outside Library Room 204",
      }),
    });
    assert(retryClaimRes.status === 201, "Claimant is permitted to submit a new claim after previous rejection (201 Created)");
    const retryClaimData = await retryClaimRes.json();
    const claimId2 = retryClaimData.claimId;

    // Verify total claims for this user on item is now 2 (1 rejected, 1 pending)
    const userClaimsTotal = await Claim.countDocuments({ itemId, claimantId: claimantUser.id });
    assert(userClaimsTotal === 2, "Database retains both rejected history and new pending claim");

    // -------------------------------------------------------------------------
    // TEST 12: Admin approval workflow & duplicate approved claim prevention
    // -------------------------------------------------------------------------
    console.log("\n--- Group 6: Admin Approval, Competing Claims & Item Resolution ---");
    // Competitor also submits a pending claim on the item
    const competitorClaimRes = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenCompetitor}`,
      },
      body: JSON.stringify({
        itemId,
        descriptionProof: "I also lost a blue hydroflask in the library",
      }),
    });
    assert(competitorClaimRes.status === 201, "Competitor submits claim before resolution");
    const competitorClaimData = await competitorClaimRes.json();
    const competitorClaimId = competitorClaimData.claimId;

    // Admin approves Claimant's retry claim (claimId2)
    const approveRes = await fetch(`${BASE_URL}/api/admin/claims/${claimId2}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({
        action: "approve",
        adminNotes: "Stickers verified against confidential original item photo.",
      }),
    });
    assert(approveRes.status === 200, "Admin approves claimant's claim (200 OK)");
    const approveData = await approveRes.json();
    assert(approveData.itemStatus === "resolved", "Item is transitioned to 'resolved' status upon approval");
    assert(approveData.rejectedCompetingCount >= 1, "Competing pending claims are automatically rejected");

    // Verify competitor's claim was automatically closed/rejected
    const competitorClaimRecord = await Claim.findById(competitorClaimId);
    assert(competitorClaimRecord?.status === "rejected", "Competing claim was automatically marked 'rejected'");

    // -------------------------------------------------------------------------
    // TEST 13: Attempt to claim an item with another claimant's approved claim / resolved
    // -------------------------------------------------------------------------
    const claimResolvedRes = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenCompetitor}`,
      },
      body: JSON.stringify({
        itemId,
        descriptionProof: "Attempting to claim an already resolved item",
      }),
    });
    assert(claimResolvedRes.status === 409, "Attempting to claim resolved item returns 409 Conflict");

    // -------------------------------------------------------------------------
    // TEST 14: Reopening resolved items via PATCH /api/items/[id] is blocked
    // -------------------------------------------------------------------------
    console.log("\n--- Group 7: Status Reopening Guard ---");
    const reopenRes = await fetch(`${BASE_URL}/api/items/${itemId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenFinder}`,
      },
      body: JSON.stringify({ status: "active" }),
    });
    assert(reopenRes.status === 409, "Student attempt to reopen resolved item returns 409 Conflict");

    // -------------------------------------------------------------------------
    // TEST 15: Approved claimant's item detail shows 'approved'
    // -------------------------------------------------------------------------
    const approvedDetailRes = await fetch(`${BASE_URL}/api/items/${itemId}`, {
      headers: {
        Cookie: `foundit_session=${tokenClaimant}`,
      },
    });
    const approvedDetailData = await approvedDetailRes.json();
    assert(approvedDetailData.claimState.userClaimStatus === "approved", "Approved claimant sees userClaimStatus: 'approved'");
    assert(approvedDetailData.claimState.hasApprovedClaim === true, "Item reports hasApprovedClaim: true");

    // -------------------------------------------------------------------------
    // TEST 16: Third party user detail shows hasApprovedClaimByOther: true
    // -------------------------------------------------------------------------
    const thirdPartyDetailRes = await fetch(`${BASE_URL}/api/items/${itemId}`, {
      headers: {
        Cookie: `foundit_session=${tokenCompetitor}`,
      },
    });
    const thirdPartyDetailData = await thirdPartyDetailRes.json();
    assert(thirdPartyDetailData.claimState.hasApprovedClaimByOther === true, "Competitor sees hasApprovedClaimByOther: true");

    console.log("\n=================================================================");
    console.log(`   ALL AUDIT TESTS PASSED: ${passed}/${total} assertions passed!`);
    console.log("=================================================================\n");
  } finally {
    // Non-destructive cleanup of test items, claims, and notifications
    console.log("Cleaning up test records...");
    for (const itemId of createdItemIds) {
      await Claim.deleteMany({ itemId });
      await Item.deleteOne({ _id: itemId });
    }
    await Notification.deleteMany({
      message: { $regex: /Audit/i },
    });
    console.log("Cleanup complete.");
    process.exit(0);
  }
}

runAuditTests().catch((err) => {
  console.error("Test suite encountered an unhandled error:", err);
  process.exit(1);
});
