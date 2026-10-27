import mongoose from "mongoose";
import { connectToDatabase } from "../lib/db/mongodb";
import { createSessionToken } from "../lib/auth/session";
import { Item } from "../models/Item";
import { Notification } from "../models/Notification";
import { User } from "../models/User";

const BASE_URL = "http://localhost:3000";

async function runPhase7Tests() {
  console.log("=================================================================");
  console.log("   Foundit Phase 7: Complete Application End-to-End Suite        ");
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

  // Initialize & resolve personas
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

  const student1 = await loginAs("sidharth.k@college.ac.in");
  const student2 = await loginAs("neha.p@college.ac.in");
  const admin = await loginAs("admin@college.ac.in");

  const tokenStudent1 = await createSessionToken({
    userId: student1.id,
    role: "student",
    email: student1.email,
  });

  const tokenStudent2 = await createSessionToken({
    userId: student2.id,
    role: "student",
    email: student2.email,
  });

  const tokenAdmin = await createSessionToken({
    userId: admin.id,
    role: "admin",
    email: admin.email,
  });

  const cookieStudent1 = `foundit_session=${tokenStudent1}`;
  const cookieStudent2 = `foundit_session=${tokenStudent2}`;
  const cookieAdmin = `foundit_session=${tokenAdmin}`;

  console.log("\n--- Suite 1: Profile Management (PATCH /api/auth/me) ---");

  // 1. Unauthenticated profile update rejected with 401
  const unauthPatch = await fetch(`${BASE_URL}/api/auth/me`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Hacker" }),
  });
  assert(unauthPatch.status === 401, "Unauthenticated profile update returns 401 Unauthorized");

  // 2. Profile update with short name rejected with 400
  const shortNamePatch = await fetch(`${BASE_URL}/api/auth/me`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieStudent1,
    },
    body: JSON.stringify({ name: "A" }),
  });
  assert(shortNamePatch.status === 400, "Profile update with name < 2 chars returns 400 Validation Error");

  // 3. Profile update with empty body rejected with 400
  const emptyPatch = await fetch(`${BASE_URL}/api/auth/me`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieStudent1,
    },
    body: JSON.stringify({}),
  });
  assert(emptyPatch.status === 400, "Profile update with missing name returns 400 Validation Error");

  // 4. Successful profile update for Student 1
  const originalStudent1 = await User.findById(student1.id);
  const originalName = originalStudent1?.name || "Sidharth K";
  const originalDept = originalStudent1?.department || "B.Tech CSE";
  const originalYear = originalStudent1?.year || "2nd Year";

  const validPatch = await fetch(`${BASE_URL}/api/auth/me`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieStudent1,
    },
    body: JSON.stringify({
      name: "Sidharth Kumar",
      department: "B.Tech Computer Science & Engg",
      year: "3rd Year",
    }),
  });
  assert(validPatch.status === 200, "Valid profile update returns 200 OK");
  const validData = await validPatch.json();
  assert(validData.success === true, "Response has success: true");
  assert(validData.user.name === "Sidharth Kumar", "Updated name returned in response");
  assert(validData.user.avatarInitials === "SK", "Avatar initials recomputed correctly ('SK')");
  assert(validData.user.year === "3rd Year", "Updated year returned in response");

  // 5. Verify database record directly in MongoDB
  const dbUser = await User.findById(student1.id);
  assert(dbUser?.name === "Sidharth Kumar", "Database record verified for updated name");
  assert(dbUser?.department === "B.Tech Computer Science & Engg", "Database record verified for updated department");
  assert(dbUser?.avatarInitials === "SK", "Database record verified for avatar initials");

  // 6. Restore original profile data cleanly
  const restorePatch = await fetch(`${BASE_URL}/api/auth/me`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieStudent1,
    },
    body: JSON.stringify({
      name: originalName,
      department: originalDept,
      year: originalYear,
    }),
  });
  assert(restorePatch.status === 200, "Student profile restored to original reference values");

  console.log("\n--- Suite 2: Item Status Update & Lifecycle Resolution (PATCH /api/items/[id]) ---");

  // Create an isolated test lost item for Student 1
  const testLostItem = await Item.create({
    type: "lost",
    name: "Phase 7 Test Lost Calculator",
    category: "electronics",
    description: "Casio FX-991EX scientific calculator with blue sticker",
    location: "Mechanical Block Room 204",
    itemDate: new Date(),
    reportedBy: new mongoose.Types.ObjectId(student1.id),
    status: "active",
  });
  const testItemId = testLostItem._id.toString();

  // 7. Unauthenticated item update returns 401
  const unauthItemPatch = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "resolved" }),
  });
  assert(unauthItemPatch.status === 401, "Unauthenticated item update returns 401 Unauthorized");

  // 8. Invalid item ID returns 400
  const invalidIdPatch = await fetch(`${BASE_URL}/api/items/not-a-valid-id`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieStudent1,
    },
    body: JSON.stringify({ status: "resolved" }),
  });
  assert(invalidIdPatch.status === 400, "Invalid item ID returns 400 Bad Request");

  // 9. Non-existent item returns 404
  const nonExistentId = new mongoose.Types.ObjectId().toString();
  const nonExistentPatch = await fetch(`${BASE_URL}/api/items/${nonExistentId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieStudent1,
    },
    body: JSON.stringify({ status: "resolved" }),
  });
  assert(nonExistentPatch.status === 404, "Non-existent item returns 404 Not Found");

  // 10. Invalid status returns 400
  const invalidStatusPatch = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieStudent1,
    },
    body: JSON.stringify({ status: "destroyed" }),
  });
  assert(invalidStatusPatch.status === 400, "Invalid status enum returns 400 Validation Error");

  // 11. Unauthorized student (Student 2) attempting to resolve Student 1's item returns 403
  const forbiddenPatch = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieStudent2,
    },
    body: JSON.stringify({ status: "resolved" }),
  });
  assert(forbiddenPatch.status === 403, "Non-reporter student cannot update another user's item (403 Forbidden)");

  // 12. Reporter (Student 1) successfully resolves own item
  const reporterResolve = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieStudent1,
    },
    body: JSON.stringify({ status: "resolved" }),
  });
  assert(reporterResolve.status === 200, "Reporter can resolve their own reported item (200 OK)");
  const resolveData = await reporterResolve.json();
  assert(resolveData.success === true, "Item update returns success: true");
  assert(resolveData.item.status === "resolved", "Item status in response is 'resolved'");

  // Verify in MongoDB
  const dbItem = await Item.findById(testItemId);
  assert(dbItem?.status === "resolved", "Database record confirmed resolved");

  // 13. Admin can re-activate or resolve items
  const adminActivePatch = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieAdmin,
    },
    body: JSON.stringify({ status: "active" }),
  });
  assert(adminActivePatch.status === 200, "Admin can update item status to 'active' (200 OK)");

  // Admin resolves the item -> should generate notification for reporter
  const adminResolvePatch = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieAdmin,
    },
    body: JSON.stringify({ status: "resolved" }),
  });
  assert(adminResolvePatch.status === 200, "Admin can resolve item (200 OK)");

  // 14. Check notification created for reporter (Student 1)
  const notif = await Notification.findOne({
    userId: new mongoose.Types.ObjectId(student1.id),
    title: "Item Status Updated",
  }).sort({ createdAt: -1 });
  assert(notif !== null, "Notification created for reporter upon admin status change");
  assert(
    notif?.message.includes("Phase 7 Test Lost Calculator") === true,
    "Notification message contains item name"
  );

  console.log("\n--- Suite 3: Item Details & Security Invariants ---");

  // 15. Item detail includes reportedById (authenticated student)
  const itemGet = await fetch(`${BASE_URL}/api/items/${testItemId}`, {
    headers: { Cookie: cookieStudent1 },
  });
  assert(itemGet.status === 200, "GET /api/items/[id] returns 200 OK");
  const getItemData = await itemGet.json();
  assert(getItemData.item.reportedById === student1.id, "Serialized item includes reportedById");
  assert(getItemData.item.photoStorageKey === undefined, "photoStorageKey is strictly not exposed");
  assert(getItemData.item.secretVerificationData === undefined, "secretVerificationData is strictly not exposed");

  console.log("\n--- Suite 4: Browse Filtering with Type Toggle ---");

  // 16. Browse items by type=found (authenticated student)
  const foundItemsRes = await fetch(`${BASE_URL}/api/items?type=found`, {
    headers: { Cookie: cookieStudent1 },
  });
  assert(foundItemsRes.status === 200, "GET /api/items?type=found returns 200 OK");
  const foundItemsData = await foundItemsRes.json();
  const allFound = foundItemsData.items.every((i: any) => i.type === "found");
  assert(allFound, "All returned items with type=found have type === 'found'");

  // 17. Browse items by type=lost (authenticated student)
  const lostItemsRes = await fetch(`${BASE_URL}/api/items?type=lost`, {
    headers: { Cookie: cookieStudent1 },
  });
  assert(lostItemsRes.status === 200, "GET /api/items?type=lost returns 200 OK");
  const lostItemsData = await lostItemsRes.json();
  const allLost = lostItemsData.items.every((i: any) => i.type === "lost");
  assert(allLost, "All returned items with type=lost have type === 'lost'");

  // 18. Browse items with type=all (authenticated student)
  const allItemsRes = await fetch(`${BASE_URL}/api/items?type=all`, {
    headers: { Cookie: cookieStudent1 },
  });
  assert(allItemsRes.status === 200, "GET /api/items?type=all returns 200 OK");

  // Clean up isolated test records
  await Item.findByIdAndDelete(testItemId);
  if (notif) {
    await Notification.findByIdAndDelete(notif._id);
  }

  console.log(`\n=================================================================`);
  console.log(`   Foundit Phase 7 Suite Complete: ${passed}/${total} PASSED (100%)`);
  console.log(`=================================================================\n`);
}

runPhase7Tests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Test execution failed:", err);
    process.exit(1);
  });
