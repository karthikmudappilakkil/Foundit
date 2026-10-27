import { createSessionToken } from "../lib/auth/session";
import { connectToDatabase } from "../lib/db/mongodb";
import { Claim } from "../models/Claim";

const BASE_URL = "http://localhost:3000";

// Helper to create valid JPEG buffer with magic bytes FF D8 FF
function createMockJpegBuffer(): Buffer {
  const header = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  const body = Buffer.alloc(100, 0xaa);
  return Buffer.concat([header, body]);
}

async function runPhase4Tests() {
  console.log("=== Foundit Phase 4: Reports, Claims & Security Verification ===");
  let passed = 0;
  let total = 0;
  await connectToDatabase();

  function assert(condition: boolean, msg: string) {
    total++;
    if (!condition) {
      console.error(`❌ FAIL: ${msg}`);
      throw new Error(msg);
    }
    passed++;
    console.log(`✓ PASS: ${msg}`);
  }

  // 1. Session Tokens for testing
  const student1Id = "6ad6ea9378669db458aaee11"; // Sidharth K
  const student2Id = "6ad6ea9378669db458aaee15"; // Neha P
  const student3Id = "6ad6ea9378669db458aaee17"; // Arun M
  const adminId = "6ad6ea9378669db458aaee13";    // Admin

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

  const tokenStudent3 = await createSessionToken({
    userId: student3Id,
    role: "student",
    email: "arun.m@college.ac.in",
  });

  const tokenAdmin = await createSessionToken({
    userId: adminId,
    role: "admin",
    email: "admin@college.ac.in",
  });

  // Test 1: Unauthenticated Reporting Guard
  console.log("\n1. Testing Unauthenticated Reporting Guard...");
  const unauthRes1 = await fetch(`${BASE_URL}/api/reports/lost`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Unauth Item" }),
  });
  assert(unauthRes1.status === 401, "POST /api/reports/lost without session returns 401 Unauthorized");

  const unauthRes2 = await fetch(`${BASE_URL}/api/reports/found`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Unauth Item" }),
  });
  assert(unauthRes2.status === 401, "POST /api/reports/found without session returns 401 Unauthorized");

  // Test 2: Validation Guard (Missing / Invalid Fields)
  console.log("\n2. Testing Validation Guard (Missing Fields)...");
  const invalidRes = await fetch(`${BASE_URL}/api/reports/lost`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${tokenStudent1}`,
    },
    body: JSON.stringify({ name: "A" }), // Too short, missing category, description, location
  });
  assert(invalidRes.status === 400, "POST /api/reports/lost with invalid fields returns 400 Bad Request");

  // Test 3: Report Lost Item (Student 1)
  console.log("\n3. Testing Report Lost Item Flow...");
  const lostItemRes = await fetch(`${BASE_URL}/api/reports/lost`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${tokenStudent1}`,
    },
    body: JSON.stringify({
      name: "Blue Titanium Hydroflask",
      category: "water_bottles",
      description: "Blue 32oz bottle with a mountain sticker on the bottom side.",
      location: "Gymnasium Locker Room",
      itemDate: new Date().toISOString(),
      secretVerificationData: "Scratch shaped like letter X on cap base",
    }),
  });
  assert(lostItemRes.status === 201 || lostItemRes.status === 200, "POST /api/reports/lost creates or deduplicates item (200/201)");
  const lostData = await lostItemRes.json();
  assert(lostData.item.name === "Blue Titanium Hydroflask", "Item name matches");
  assert(lostData.item.status === "active", "Item status is active");
  assert(!("secretVerificationData" in lostData.item), "Response strictly omits secretVerificationData");

  // Test 4: Report Found Item with Secure Photo Upload (Student 1)
  console.log("\n4. Testing Report Found Item with Secure Photo Upload...");
  const jpegBuffer = createMockJpegBuffer();
  const formDataFound = new FormData();
  formDataFound.append("name", "Silver iPad Pro");
  formDataFound.append("category", "electronics");
  formDataFound.append("description", "11-inch silver tablet in a magnetic grey folio case.");
  formDataFound.append("location", "Library 3rd Floor Quiet Area");
  formDataFound.append("itemDate", new Date().toISOString());
  formDataFound.append("custodyLocation", "Library Main Circulation Desk");
  formDataFound.append("secretVerificationData", "Lock screen wallpaper shows a golden retriever");
  formDataFound.append(
    "photo",
    new Blob([new Uint8Array(jpegBuffer)], { type: "image/jpeg" }),
    "camera_upload_original.jpg"
  );

  const foundItemRes = await fetch(`${BASE_URL}/api/reports/found`, {
    method: "POST",
    headers: {
      Cookie: `foundit_session=${tokenStudent1}`,
    },
    body: formDataFound,
  });
  assert(foundItemRes.status === 201 || foundItemRes.status === 200, "POST /api/reports/found with photo creates or deduplicates item (200/201)");
  const foundData = await foundItemRes.json();
  const foundItemId = foundData.item.id;
  assert(foundData.item.name === "Silver iPad Pro", "Found item name matches");
  assert(!("photoStorageKey" in foundData.item), "Response strictly omits photoStorageKey");
  assert(!("secretVerificationData" in foundData.item), "Response strictly omits secretVerificationData");

  // Test 5: Verify Privacy in Student Discovery (GET /api/items & GET /api/items/:id)
  console.log("\n5. Verifying Student Discovery Privacy...");
  const studentItemRes = await fetch(`${BASE_URL}/api/items/${foundItemId}`, {
    headers: { Cookie: `foundit_session=${tokenStudent1}` },
  });
  assert(studentItemRes.status === 200, "GET /api/items/:id returns 200 OK");
  const studentData = await studentItemRes.json();
  assert(!("photoStorageKey" in studentData.item), "Student item detail omits photoStorageKey");
  assert(!("secretVerificationData" in studentData.item), "Student item detail omits secretVerificationData");

  // Test 6: Protected Media Authorization Guard (Found Item Photo)
  console.log("\n6. Testing Item Photo Authorization Guard...");
  // 6a: Student 2 (unauthorized student) attempts to view original photo
  const studentPhotoRes = await fetch(
    `${BASE_URL}/api/media/items/${foundItemId}/photo`,
    {
      headers: { Cookie: `foundit_session=${tokenStudent2}` },
    }
  );
  assert(
    studentPhotoRes.status === 403,
    "Student attempting to view original item photo receives 403 Forbidden"
  );

  // 6b: Admin views original photo
  const adminPhotoRes = await fetch(
    `${BASE_URL}/api/media/items/${foundItemId}/photo`,
    {
      headers: { Cookie: `foundit_session=${tokenAdmin}` },
    }
  );
  assert(adminPhotoRes.status === 200, "Authorized Admin receives 200 OK for original item photo");
  const contentType = adminPhotoRes.headers.get("content-type");
  assert(Boolean(contentType?.includes("image/jpeg")), "Media response Content-Type is image/jpeg");

  // Test 7: Ownership Claim Guard: Cannot claim item reported by self
  console.log("\n7. Testing Self-Claim Prevention...");
  const selfClaimRes = await fetch(`${BASE_URL}/api/claims`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${tokenStudent1}`, // Student 1 reported it
    },
    body: JSON.stringify({
      itemId: foundItemId,
      descriptionProof: "I am trying to claim an item I reported finding",
    }),
  });
  assert(selfClaimRes.status === 400, "Reporter claiming own found item returns 400 Bad Request");

  // Test 8: Submit Ownership Claim with Pre-Loss Evidence Photo (Student 2)
  console.log("\n8. Testing Valid Ownership Claim Submission with Evidence Photo...");
  await Claim.deleteMany({ itemId: foundItemId });
  const evidenceJpeg = createMockJpegBuffer();
  const claimFormData = new FormData();
  claimFormData.append("itemId", foundItemId);
  claimFormData.append(
    "descriptionProof",
    "Silver iPad Pro 128GB with a matte screen protector and small dent near USB-C port."
  );
  claimFormData.append("lossDateLocation", "Left on quiet desk on 3rd floor library around 4pm");
  claimFormData.append(
    "evidencePhoto",
    new Blob([new Uint8Array(evidenceJpeg)], { type: "image/jpeg" }),
    "purchase_receipt_photo.jpg"
  );

  const claimRes = await fetch(`${BASE_URL}/api/claims`, {
    method: "POST",
    headers: { Cookie: `foundit_session=${tokenStudent2}` },
    body: claimFormData,
  });
  assert(claimRes.status === 201, "POST /api/claims creates claim (201 Created)");
  const claimData = await claimRes.json();
  const claimId = claimData.claimId;
  assert(claimData.status === "pending", "Claim status is pending");

  // Test 9: Invariant Verification: Strict Status Separation
  console.log("\n9. Testing Invariant: Status Separation...");
  const checkItemRes = await fetch(`${BASE_URL}/api/items/${foundItemId}`, {
    headers: { Cookie: `foundit_session=${tokenStudent1}` },
  });
  const checkItemData = await checkItemRes.json();
  assert(
    checkItemData.item.status === "active",
    "Item status remains 'active' after claim submission (status separation invariant preserved)"
  );

  // Test 10: Duplicate Claim Prevention
  console.log("\n10. Testing Duplicate Claim Prevention...");
  const dupClaimRes = await fetch(`${BASE_URL}/api/claims`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `foundit_session=${tokenStudent2}`,
    },
    body: JSON.stringify({
      itemId: foundItemId,
      descriptionProof: "Submitting a second claim for the same iPad Pro",
    }),
  });
  assert(dupClaimRes.status === 409, "Duplicate claim by same claimant returns 409 Conflict");

  // Test 11: Claim Evidence Media Authorization Guards
  console.log("\n11. Testing Claim Evidence Media Authorization Guards...");
  // 11a: Third-party student (Student 3) attempts to view Student 2's evidence photo -> 403 Forbidden!
  const student3EvidenceRes = await fetch(
    `${BASE_URL}/api/media/claims/${claimId}/evidence`,
    {
      headers: { Cookie: `foundit_session=${tokenStudent3}` },
    }
  );
  assert(
    student3EvidenceRes.status === 403,
    "Third-party student attempting to view private claim evidence receives 403 Forbidden (BOLA/IDOR protection)"
  );

  // 11b: Permitted claimant (Student 2) views their own evidence photo -> 200 OK
  const claimantEvidenceRes = await fetch(
    `${BASE_URL}/api/media/claims/${claimId}/evidence`,
    {
      headers: { Cookie: `foundit_session=${tokenStudent2}` },
    }
  );
  assert(claimantEvidenceRes.status === 200, "Permitted claimant receives 200 OK for their own evidence");

  // 11c: Admin views claimant's evidence photo -> 200 OK
  const adminEvidenceRes = await fetch(
    `${BASE_URL}/api/media/claims/${claimId}/evidence`,
    {
      headers: { Cookie: `foundit_session=${tokenAdmin}` },
    }
  );
  assert(adminEvidenceRes.status === 200, "Authorized Admin receives 200 OK for claim evidence");

  // Test 12: Student Claims Query (IDOR Scoping)
  console.log("\n12. Testing Student Claims Query (GET /api/claims)...");
  const student2ClaimsRes = await fetch(`${BASE_URL}/api/claims`, {
    headers: { Cookie: `foundit_session=${tokenStudent2}` },
  });
  assert(student2ClaimsRes.status === 200, "GET /api/claims returns 200 OK");
  const student2ClaimsData = await student2ClaimsRes.json();
  assert(student2ClaimsData.claims.length >= 1, "Student 2 receives their submitted claim");
  assert(
    student2ClaimsData.claims[0].itemId === foundItemId,
    "Claim item ID matches the claimed item"
  );

  console.log(`\n=== All ${passed}/${total} Phase 4 Tests Passed Successfully! ===`);
}

runPhase4Tests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
