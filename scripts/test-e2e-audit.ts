import fs from "fs/promises";
import path from "path";
import mongoose from "mongoose";
import { connectToDatabase } from "../lib/db/mongodb";
import { createSessionToken } from "../lib/auth/session";
import { Item } from "../models/Item";
import { Claim } from "../models/Claim";
import { Notification } from "../models/Notification";
import { getEnv } from "../lib/env";

const BASE_URL = "http://localhost:3000";

function createMockJpegBuffer(): Buffer {
  const header = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  const body = Buffer.alloc(120, 0xdd);
  return Buffer.concat([header, body]);
}

async function runE2EAudit() {
  console.log("=================================================================");
  console.log("     Foundit Final Acceptance: Full E2E Lifecycle Audit Suite     ");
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

  // Non-destructively resolve user personas
  async function loginAs(email: string) {
    const res = await fetch(`${BASE_URL}/api/auth/demo-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) throw new Error(`Login failed for ${email}`);
    const data = await res.json();
    return data.user;
  }

  const studentFinder = await loginAs("sidharth.k@college.ac.in");  // Student B (Finder)
  const studentClaimant = await loginAs("neha.p@college.ac.in");    // Student A (Claimant)
  const studentCompetitor = await loginAs("arun.m@college.ac.in");  // Student C (Competitor)
  const admin = await loginAs("admin@college.ac.in");               // Admin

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
    userId: admin.id,
    role: "admin",
    email: admin.email,
  });

  const cleanupItemIds: mongoose.Types.ObjectId[] = [];
  const cleanupClaimIds: mongoose.Types.ObjectId[] = [];
  const cleanupNotificationIds: mongoose.Types.ObjectId[] = [];
  const cleanupFiles: { path: string }[] = [];

  try {
    // -------------------------------------------------------------
    // Step 1: Student B Reports Found Item with Photo
    // -------------------------------------------------------------
    console.log("--- Step 1: Student B Reports Found Item with Secure Photo ---");
    const foundPhotoJpeg = createMockJpegBuffer();
    const formDataFound = new FormData();
    formDataFound.append("name", "E2E Audit Leather Messenger Bag");
    formDataFound.append("category", "accessories");
    formDataFound.append("description", "Dark brown leather shoulder bag found on seminar chair");
    formDataFound.append("location", "Management Auditorium Row D");
    formDataFound.append("itemDate", new Date().toISOString());
    formDataFound.append("custodyLocation", "Security Office Main Gate");
    formDataFound.append("secretVerificationData", "Brass buckle initials 'N.P.' engraved inside pocket");
    formDataFound.append(
      "photo",
      new Blob([new Uint8Array(foundPhotoJpeg)], { type: "image/jpeg" }),
      "audit_found_bag.jpg"
    );

    const reportRes = await fetch(`${BASE_URL}/api/reports/found`, {
      method: "POST",
      headers: { Cookie: `foundit_session=${tokenFinder}` },
      body: formDataFound,
    });
    assert(reportRes.status === 201, "Finder reports item successfully (201 Created)");
    const reportData = await reportRes.json();
    const itemId = reportData.item.id;
    cleanupItemIds.push(new mongoose.Types.ObjectId(itemId));

    assert(!("photoStorageKey" in reportData.item), "Response strictly omits photoStorageKey");
    assert(!("secretVerificationData" in reportData.item), "Response strictly omits secretVerificationData");

    // Track stored file on disk for cleanup
    const itemInDb = await Item.findById(itemId).select("+photoStorageKey");
    if (itemInDb?.photoStorageKey) {
      const { SECURE_STORAGE_PATH } = getEnv();
      cleanupFiles.push({
        path: path.resolve(process.cwd(), SECURE_STORAGE_PATH, "items", itemInDb.photoStorageKey),
      });
    }

    // -------------------------------------------------------------
    // Step 2: Public Student Discovery & Photo Privacy
    // -------------------------------------------------------------
    console.log("\n--- Step 2: Student Discovery & Media Privacy Invariants ---");
    const publicRes = await fetch(`${BASE_URL}/api/items/${itemId}`);
    assert(publicRes.status === 200, "Item discovery returns 200 OK");
    const publicData = await publicRes.json();
    assert(!("photoStorageKey" in publicData.item), "Public item detail omits photoStorageKey");
    assert(!("secretVerificationData" in publicData.item), "Public item detail omits secretVerificationData");

    // Student attempting to access photo receives 403 Forbidden
    const studentPhotoRes = await fetch(`${BASE_URL}/api/media/items/${itemId}/photo`, {
      headers: { Cookie: `foundit_session=${tokenClaimant}` },
    });
    assert(studentPhotoRes.status === 403, "Student attempting to fetch original item photo receives 403 Forbidden");

    // -------------------------------------------------------------
    // Step 3: Student A Submits Ownership Claim with Evidence Photo
    // -------------------------------------------------------------
    console.log("\n--- Step 3: Student A Submits Claim with Evidence Photo ---");
    const evidenceJpeg = createMockJpegBuffer();
    const claimFormA = new FormData();
    claimFormA.append("itemId", itemId);
    claimFormA.append(
      "descriptionProof",
      "Brown leather bag with brass buckles and engraved initials 'N.P.' on interior pocket."
    );
    claimFormA.append("lossDateLocation", "Left during afternoon guest lecture");
    claimFormA.append(
      "evidencePhoto",
      new Blob([new Uint8Array(evidenceJpeg)], { type: "image/jpeg" }),
      "audit_receipt_evidence.jpg"
    );

    const claimResA = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: { Cookie: `foundit_session=${tokenClaimant}` },
      body: claimFormA,
    });
    assert(claimResA.status === 201, "Student A submits claim (201 Created)");
    const claimDataA = await claimResA.json();
    const claimIdA = claimDataA.claimId;
    cleanupClaimIds.push(new mongoose.Types.ObjectId(claimIdA));

    // Verify item remains active
    const itemAfterClaim = await Item.findById(itemId);
    assert(itemAfterClaim?.status === "active", "Item status remains 'active' (status separation preserved)");

    // Track claim evidence file on disk for cleanup
    const claimInDbA = await Claim.findById(claimIdA).select("+evidencePhotoStorageKey");
    if (claimInDbA?.evidencePhotoStorageKey) {
      const { SECURE_STORAGE_PATH } = getEnv();
      cleanupFiles.push({
        path: path.resolve(process.cwd(), SECURE_STORAGE_PATH, "claims", claimInDbA.evidencePhotoStorageKey),
      });
    }

    // -------------------------------------------------------------
    // Step 4: Student C Submits Competing Claim
    // -------------------------------------------------------------
    console.log("\n--- Step 4: Student C Submits Competing Claim ---");
    const claimResC = await fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenCompetitor}`,
      },
      body: JSON.stringify({
        itemId,
        descriptionProof: "Dark brown leather bag with a notebook inside",
        lossDateLocation: "Lost around 3pm",
      }),
    });
    assert(claimResC.status === 201, "Student C submits competing claim (201 Created)");
    const claimDataC = await claimResC.json();
    const claimIdC = claimDataC.claimId;
    cleanupClaimIds.push(new mongoose.Types.ObjectId(claimIdC));

    // -------------------------------------------------------------
    // Step 5: Admin Inspects Claim Detail & Protected Media
    // -------------------------------------------------------------
    console.log("\n--- Step 5: Admin Review Inspection & Protected Media ---");
    // Admin claim inspection
    const adminDetailRes = await fetch(`${BASE_URL}/api/admin/claims/${claimIdA}`, {
      headers: { Cookie: `foundit_session=${tokenAdmin}` },
    });
    assert(adminDetailRes.status === 200, "Admin queries claim detail (200 OK)");
    const adminDetail = await adminDetailRes.json();
    assert(
      adminDetail.item.secretVerificationData.includes("N.P."),
      "Admin receives confidential verification data for evaluation"
    );
    assert(adminDetail.competingClaimsCount === 1, "Admin alert detects 1 competing claim");

    // Admin accesses item original photo
    const adminItemPhotoRes = await fetch(`${BASE_URL}/api/media/items/${itemId}/photo`, {
      headers: { Cookie: `foundit_session=${tokenAdmin}` },
    });
    assert(adminItemPhotoRes.status === 200, "Authorized Admin receives 200 OK for original item photo");

    // Admin accesses Student A's pre-loss evidence photo
    const adminEvidenceRes = await fetch(`${BASE_URL}/api/media/claims/${claimIdA}/evidence`, {
      headers: { Cookie: `foundit_session=${tokenAdmin}` },
    });
    assert(adminEvidenceRes.status === 200, "Authorized Admin receives 200 OK for claim evidence");

    // Student C attempting to view Student A's evidence receives 403
    const competitorEvidenceRes = await fetch(`${BASE_URL}/api/media/claims/${claimIdA}/evidence`, {
      headers: { Cookie: `foundit_session=${tokenCompetitor}` },
    });
    assert(competitorEvidenceRes.status === 403, "Student C accessing Student A evidence receives 403 Forbidden (BOLA/IDOR protection)");

    // -------------------------------------------------------------
    // Step 6: Admin Executes Atomic Approval Transaction
    // -------------------------------------------------------------
    console.log("\n--- Step 6: Atomic Claim Approval Transaction ---");
    const decisionRes = await fetch(`${BASE_URL}/api/admin/claims/${claimIdA}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({
        action: "approve",
        adminNotes: "Engraved initials N.P. confirmed. University ID verified at desk.",
      }),
    });
    assert(decisionRes.status === 200, "Admin approves claim successfully (200 OK)");
    const decisionData = await decisionRes.json();
    assert(decisionData.status === "approved", "Claim status updated to 'approved'");
    assert(decisionData.itemStatus === "resolved", "Item status updated to 'resolved'");
    assert(decisionData.rejectedCompetingCount === 1, "Competing claim automatically rejected");

    // -------------------------------------------------------------
    // Step 7: Verify Post-Decision State & Notifications
    // -------------------------------------------------------------
    console.log("\n--- Step 7: Post-Decision State & Notification Consistency ---");
    const verifiedItem = await Item.findById(itemId);
    const verifiedClaimA = await Claim.findById(claimIdA);
    const verifiedClaimC = await Claim.findById(claimIdC);

    assert(verifiedItem?.status === "resolved", "Item marked 'resolved' in database");
    assert(verifiedItem?.resolvedClaimId?.toString() === claimIdA, "Item resolvedClaimId set to approved claim");
    assert(verifiedClaimA?.status === "approved", "Claim A marked 'approved'");
    assert(verifiedClaimC?.status === "rejected", "Claim C automatically marked 'rejected'");

    // Verify notifications
    const claimantNotifs = await Notification.find({ userId: studentClaimant.id, isRead: false }).sort({ createdAt: -1 });
    const claimantNotif = claimantNotifs.find((n) => n.title.includes("Approved"));
    assert(claimantNotif !== undefined, "Approved claimant received approval notification");
    if (claimantNotif) cleanupNotificationIds.push(claimantNotif._id);

    const competitorNotifs = await Notification.find({ userId: studentCompetitor.id, isRead: false }).sort({ createdAt: -1 });
    const competitorNotif = competitorNotifs.find((n) => n.title.includes("Closed"));
    assert(competitorNotif !== undefined, "Competing claimant received auto-rejection notification");
    if (competitorNotif) cleanupNotificationIds.push(competitorNotif._id);

    const finderNotifs = await Notification.find({ userId: studentFinder.id, isRead: false }).sort({ createdAt: -1 });
    const finderNotif = finderNotifs.find((n) => n.title.includes("Resolved"));
    assert(finderNotif !== undefined, "Finder received resolution notification");
    if (finderNotif) cleanupNotificationIds.push(finderNotif._id);

    // Concurrency verification: Attempting to approve already resolved item fails with 409
    const secondApprovalRes = await fetch(`${BASE_URL}/api/admin/claims/${claimIdC}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenAdmin}`,
      },
      body: JSON.stringify({ action: "approve" }),
    });
    assert(secondApprovalRes.status === 409, "Subsequent approval attempt on resolved item rejected with 409 Conflict");

    console.log(`\n=================================================================`);
    console.log(`✓ All ${passed}/${total} End-to-End Audit Assertions Passed!`);
    console.log(`=================================================================`);
  } finally {
    console.log("\n--- Non-destructive cleanup of E2E audit records ---");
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
    for (const f of cleanupFiles) {
      await fs.unlink(f.path).catch(() => {});
    }
    console.log(`Cleaned up ${cleanupFiles.length} uploaded test media files.`);
    await mongoose.disconnect();
  }
}

runE2EAudit()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("E2E Audit Failed:", err);
    process.exit(1);
  });
