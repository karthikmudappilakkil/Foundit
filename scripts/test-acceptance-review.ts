import fs from "fs/promises";
import path from "path";
import mongoose from "mongoose";
import { connectToDatabase } from "../lib/db/mongodb";
import { createSessionToken } from "../lib/auth/session";
import { Item } from "../models/Item";
import { Claim } from "../models/Claim";
import { getEnv } from "../lib/env";

const BASE_URL = "http://localhost:3000";

function createMockJpegBuffer(): Buffer {
  const header = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  const body = Buffer.alloc(100, 0xcc);
  return Buffer.concat([header, body]);
}

async function runAcceptanceReview() {
  console.log("=================================================================");
  console.log("       Foundit Phase 4: Acceptance Review & Security Audit        ");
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

  // 1. MongoDB Atlas Runtime Verification
  console.log("--- Item 5: MongoDB Atlas Configuration & Runtime Verification ---");
  await connectToDatabase();
  const dbName = mongoose.connection.name;
  const readyState = mongoose.connection.readyState;
  assert(readyState === 1, "Mongoose active connection state is 1 (connected)");
  assert(dbName === "Foundit", `Active runtime database is '${dbName}' (matches target Foundit database)`);
  
  const { MONGODB_URI } = getEnv();
  assert(MONGODB_URI.startsWith("mongodb+srv://"), "Active connection string uses Atlas 'mongodb+srv://' protocol");
  assert(!MONGODB_URI.includes("localhost"), "Active connection string does not use localhost");
  console.log(`✓ Active MongoDB Host: Atlas cluster verified safely without credentials.\n`);

  // Setup test session tokens
  const reporterStudentId = "6ad6ea9378669db458aaee11"; // Sidharth K
  const claimant1Id = "6ad6ea9378669db458aaee15";       // Neha P
  const claimant2Id = "6ad6ea9378669db458aaee17";       // Arun M
  const adminId = "6ad6ea9378669db458aaee13";           // Admin

  const tokenReporter = await createSessionToken({ userId: reporterStudentId, role: "student", email: "sidharth.k@college.ac.in" });
  const tokenClaimant1 = await createSessionToken({ userId: claimant1Id, role: "student", email: "neha.p@college.ac.in" });
  const tokenClaimant2 = await createSessionToken({ userId: claimant2Id, role: "student", email: "arun.m@college.ac.in" });
  const tokenAdmin = await createSessionToken({ userId: adminId, role: "admin", email: "admin@college.ac.in" });

  // Create a dedicated active found item for acceptance tests
  const testFoundRes = await fetch(`${BASE_URL}/api/reports/found`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${tokenReporter}`,
    },
    body: JSON.stringify({
      name: "Acceptance Test Anker Power Bank",
      category: "electronics",
      description: "20,000mAh black portable charger found in Library Cafe",
      location: "Library Cafe Booth 4",
      itemDate: new Date().toISOString(),
      custodyLocation: "Library Circulation Desk",
      secretVerificationData: "Scratch shaped like star near power button",
    }),
  });

  assert(testFoundRes.status === 201 || testFoundRes.status === 200, "Created or retrieved test found item for acceptance suite (200/201)");
  const foundItemData = await testFoundRes.json();
  const testItemId = foundItemData.item.id;

  // 2. Concurrent Claim Submissions & Database Constraints
  console.log("\n--- Item 1: Concurrent Claim Submissions & Constraint Handling ---");
  await Claim.deleteMany({ itemId: testItemId });
  console.log("Simulating 5 simultaneous concurrent claim submissions from Claimant 1...");
  
  const concurrentPromises = Array.from({ length: 5 }).map((_, idx) =>
    fetch(`${BASE_URL}/api/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `foundit_session=${tokenClaimant1}`,
      },
      body: JSON.stringify({
        itemId: testItemId,
        descriptionProof: `Concurrent claim attempt #${idx + 1} for Anker Power Bank`,
        lossDateLocation: "Lost around 2pm yesterday",
      }),
    })
  );

  const concurrentResults = await Promise.all(concurrentPromises);
  const statusCodes = concurrentResults.map((r) => r.status);
  console.log("Concurrent response HTTP status codes:", statusCodes);

  const successCount = statusCodes.filter((s) => s === 201).length;
  const conflictCount = statusCodes.filter((s) => s === 409).length;

  assert(successCount === 1, `Exactly 1 concurrent claim succeeded (201 Created), received: ${successCount}`);
  assert(conflictCount === 4, `Remaining 4 concurrent attempts were safely rejected (409 Conflict), received: ${conflictCount}`);

  // Verify database state: Exactly ONE claim document exists for (testItemId, claimant1Id)
  const dbClaims = await Claim.find({ itemId: testItemId, claimantId: claimant1Id });
  assert(dbClaims.length === 1, `Database contains exactly 1 claim document for user/item pair (unique constraint verified)`);

  // 3. Upload Failure Cleanup
  console.log("\n--- Item 2: Upload Failure Cleanup & Storage Safety ---");
  const { SECURE_STORAGE_PATH } = getEnv();
  const itemsDir = path.resolve(process.cwd(), SECURE_STORAGE_PATH, "items");
  const claimsDir = path.resolve(process.cwd(), SECURE_STORAGE_PATH, "claims");

  const initialItemsFiles = await fs.readdir(itemsDir).catch(() => []);
  const initialClaimsFiles = await fs.readdir(claimsDir).catch(() => []);

  // 3a. Report found item with invalid schema (missing location) but with uploaded photo
  console.log("Testing upload cleanup when text validation fails...");
  const invalidFoundForm = new FormData();
  invalidFoundForm.append("name", "Faulty Report Item");
  invalidFoundForm.append("category", "other");
  // Missing location and description
  invalidFoundForm.append(
    "photo",
    new Blob([new Uint8Array(createMockJpegBuffer())], { type: "image/jpeg" }),
    "faulty_report.jpg"
  );

  const invalidFoundRes = await fetch(`${BASE_URL}/api/reports/found`, {
    method: "POST",
    headers: { Cookie: `foundit_session=${tokenReporter}` },
    body: invalidFoundForm,
  });
  assert(invalidFoundRes.status === 400, "Invalid found report rejected with 400 Bad Request");

  const postInvalidItemsFiles = await fs.readdir(itemsDir).catch(() => []);
  assert(
    postInvalidItemsFiles.length === initialItemsFiles.length,
    "No orphaned item photos created when validation fails (upload deferral confirmed)"
  );

  // 3b. Submit claim with photo on already-claimed item (conflict check failure)
  console.log("Testing upload cleanup when business logic conflict occurs...");
  const conflictClaimForm = new FormData();
  conflictClaimForm.append("itemId", testItemId);
  conflictClaimForm.append("descriptionProof", "Attempting another claim with a photo on already claimed item");
  conflictClaimForm.append(
    "evidencePhoto",
    new Blob([new Uint8Array(createMockJpegBuffer())], { type: "image/jpeg" }),
    "orphan_test.jpg"
  );

  const conflictClaimRes = await fetch(`${BASE_URL}/api/claims`, {
    method: "POST",
    headers: { Cookie: `foundit_session=${tokenClaimant1}` },
    body: conflictClaimForm,
  });
  assert(conflictClaimRes.status === 409, "Duplicate claim rejected with 409 Conflict");

  const postConflictClaimsFiles = await fs.readdir(claimsDir).catch(() => []);
  assert(
    postConflictClaimsFiles.length === initialClaimsFiles.length,
    "No orphaned evidence photos created on claim conflict/rejection (storage cleanup confirmed)"
  );

  // 4. Authentication and Authorization Guards
  console.log("\n--- Item 3: Authentication and Authorization Verification ---");
  // 4a. Unauthenticated attempts
  const unauthLost = await fetch(`${BASE_URL}/api/reports/lost`, { method: "POST" });
  assert(unauthLost.status === 401, "POST /api/reports/lost without auth returns 401");

  const unauthFound = await fetch(`${BASE_URL}/api/reports/found`, { method: "POST" });
  assert(unauthFound.status === 401, "POST /api/reports/found without auth returns 401");

  const unauthMyReports = await fetch(`${BASE_URL}/api/reports/my`);
  assert(unauthMyReports.status === 401, "GET /api/reports/my without auth returns 401");

  const unauthClaimsPost = await fetch(`${BASE_URL}/api/claims`, { method: "POST" });
  assert(unauthClaimsPost.status === 401, "POST /api/claims without auth returns 401");

  const unauthClaimsGet = await fetch(`${BASE_URL}/api/claims`);
  assert(unauthClaimsGet.status === 401, "GET /api/claims without auth returns 401");

  const unauthItemPhoto = await fetch(`${BASE_URL}/api/media/items/${testItemId}/photo`);
  assert(unauthItemPhoto.status === 401 || unauthItemPhoto.status === 403, "GET item photo without admin auth returns 401 or 403");

  // 4b. Role-based media restrictions
  const studentItemPhoto = await fetch(`${BASE_URL}/api/media/items/${testItemId}/photo`, {
    headers: { Cookie: `foundit_session=${tokenClaimant1}` },
  });
  assert(studentItemPhoto.status === 403, "Student role accessing item photo receives 403 Forbidden");

  // 4c. IDOR claim evidence protection
  const existingClaim = await Claim.findOne({ itemId: testItemId, claimantId: claimant1Id });
  const claimId = existingClaim!._id.toString();

  const thirdPartyEvidence = await fetch(`${BASE_URL}/api/media/claims/${claimId}/evidence`, {
    headers: { Cookie: `foundit_session=${tokenClaimant2}` },
  });
  assert(thirdPartyEvidence.status === 403, "Unrelated student accessing another user's claim evidence receives 403 Forbidden");

  // 5. Sensitive Data Audit (APIs & Data Shapes)
  console.log("\n--- Item 4: Sensitive Data & Privacy Audit ---");
  // 5a. Item detail privacy check (authenticated student)
  const studentItemDetail = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
    headers: { Cookie: `foundit_session=${tokenClaimant1}` },
  }).then((r) => r.json());
  assert(!("photoStorageKey" in studentItemDetail.item), "photoStorageKey omitted from student item detail");
  assert(!("secretVerificationData" in studentItemDetail.item), "secretVerificationData omitted from student item detail");

  // 5b. Items discovery listing privacy check (authenticated student)
  const studentItemsListing = await fetch(`${BASE_URL}/api/items`, {
    headers: { Cookie: `foundit_session=${tokenClaimant1}` },
  }).then((r) => r.json());
  const foundInList = studentItemsListing.items.find((i: any) => i.id === testItemId);
  if (foundInList) {
    assert(!("photoStorageKey" in foundInList), "photoStorageKey omitted from items discovery listing");
    assert(!("secretVerificationData" in foundInList), "secretVerificationData omitted from items discovery listing");
  }

  // 5c. Claimant's claims query
  const claimantClaims = await fetch(`${BASE_URL}/api/claims`, {
    headers: { Cookie: `foundit_session=${tokenClaimant1}` },
  }).then((r) => r.json());
  const userClaim = claimantClaims.claims.find((c: any) => c.id === claimId);
  if (userClaim) {
    assert(!("evidencePhotoStorageKey" in userClaim), "evidencePhotoStorageKey strictly omitted from claims query");
    assert(!("secretVerificationData" in userClaim), "secretVerificationData strictly omitted from claims query");
    assert("hasEvidencePhoto" in userClaim, "Replaced with boolean flag 'hasEvidencePhoto'");
  }

  console.log(`\n=================================================================`);
  console.log(`✓ All ${passed}/${total} Acceptance Review Assertions Passed Successfully!`);
  console.log(`=================================================================\n`);
}

runAcceptanceReview()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Acceptance review test failed:", err);
    process.exit(1);
  });
