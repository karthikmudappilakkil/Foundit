const BASE_URL = "http://localhost:3000";

async function runTests() {
  console.log("=== Foundit Phase 3: Automated API & Security Verification ===");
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

  // Test 1: GET /api/items & Privacy Verification
  console.log("\n1. Testing GET /api/items (Student Discovery)...");
  const res1 = await fetch(`${BASE_URL}/api/items`);
  assert(res1.status === 200, "GET /api/items returns 200 OK");
  const data1 = await res1.json();
  assert(data1.success === true, "Response has success: true");
  assert(Array.isArray(data1.items) && data1.items.length > 0, `Returned ${data1.items.length} items`);

  // Verify privacy: student items must NEVER have photoStorageKey or secretVerificationData
  for (const item of data1.items) {
    assert(!("photoStorageKey" in item), `Item ${item.name} does NOT contain photoStorageKey`);
    assert(!("secretVerificationData" in item), `Item ${item.name} does NOT contain secretVerificationData`);
  }

  // Test 2: Category Filter
  console.log("\n2. Testing Category Filtering (?category=electronics)...");
  const res2 = await fetch(`${BASE_URL}/api/items?category=electronics`);
  assert(res2.status === 200, "Category filter returns 200 OK");
  const data2 = await res2.json();
  assert(data2.items.length > 0, `Found ${data2.items.length} electronics items`);
  for (const item of data2.items) {
    assert(item.category === "electronics", `Item ${item.name} category is electronics`);
  }

  // Test 3: Search Query Filter
  console.log("\n3. Testing Keyword Search (?q=laptop)...");
  const res3 = await fetch(`${BASE_URL}/api/items?q=laptop`);
  assert(res3.status === 200, "Search query returns 200 OK");
  const data3 = await res3.json();
  assert(data3.items.length > 0, `Found ${data3.items.length} items for query 'laptop'`);
  assert(data3.items[0].name.toLowerCase().includes("laptop"), "Result name contains 'laptop'");

  // Test 4: Single Item Details (Valid ID)
  console.log("\n4. Testing GET /api/items/:id (Item Details)...");
  const targetId = data3.items[0].id;
  const res4 = await fetch(`${BASE_URL}/api/items/${targetId}`);
  assert(res4.status === 200, `GET /api/items/${targetId} returns 200 OK`);
  const data4 = await res4.json();
  assert(data4.item.id === targetId, "Item ID matches requested ID");
  assert(!("photoStorageKey" in data4.item), "Item details omit photoStorageKey");
  assert(!("secretVerificationData" in data4.item), "Item details omit secretVerificationData");

  // Test 5: Invalid IDs & 404
  console.log("\n5. Testing Invalid Item IDs...");
  const res5a = await fetch(`${BASE_URL}/api/items/invalid-id-format`);
  assert(res5a.status === 404, "Invalid ObjectId format returns 404");
  const res5b = await fetch(`${BASE_URL}/api/items/6ad6ea9378669db458aa9999`);
  assert(res5b.status === 404, "Non-existent ObjectId returns 404");

  // Test 6: Demo Authentication (Student Persona)
  console.log("\n6. Testing Demo Login (Student Persona)...");
  const res6 = await fetch(`${BASE_URL}/api/auth/demo-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "sidharth.k@college.ac.in" }),
  });
  assert(res6.status === 200, "Demo login returns 200 OK");
  const data6 = await res6.json();
  assert(data6.user.role === "student", "Role is server-determined as 'student'");
  assert(data6.user.name === "Sidharth K", "User name is 'Sidharth K'");
  const setCookie = res6.headers.get("set-cookie");
  assert(setCookie !== null && setCookie.includes("foundit_session"), "Sets 'foundit_session' cookie");
  assert(setCookie !== null && setCookie.includes("HttpOnly"), "Session cookie is HttpOnly");

  // Test 7: Demo Authentication (Admin Persona)
  console.log("\n7. Testing Demo Login (Admin Persona)...");
  const res7 = await fetch(`${BASE_URL}/api/auth/demo-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "admin@college.ac.in" }),
  });
  assert(res7.status === 200, "Admin demo login returns 200 OK");
  const data7 = await res7.json();
  assert(data7.user.role === "admin", "Role is server-determined as 'admin'");

  // Test 8: Non-existent user login
  console.log("\n8. Testing Non-Existent User Login...");
  const res8 = await fetch(`${BASE_URL}/api/auth/demo-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "nonexistent@college.ac.in" }),
  });
  assert(res8.status === 401, "Non-existent user returns 401 Unauthorized");

  console.log(`\n=== All ${passed}/${total} Phase 3 Tests Passed Successfully! ===`);
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
