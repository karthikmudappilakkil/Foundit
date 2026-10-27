import assert from "assert";
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import {
  setSessionCookie,
  clearSessionCookie,
  verifySessionToken,
  COOKIE_NAME,
} from "../lib/auth/session";
import { safeToIsoString } from "../lib/data/items";

async function runProductionStabilityTests() {
  console.log("\n=================================================================");
  console.log("   Foundit: Production Stabilization Regression Test Suite      ");
  console.log("=================================================================\n");

  let passed = 0;
  let total = 0;

  function test(description: string, fn: () => void | Promise<void>) {
    total++;
    try {
      const res = fn();
      if (res && typeof (res as any).then === "function") {
        return (res as any).then(() => {
          passed++;
          console.log(`✓ PASS: ${description}`);
        });
      }
      passed++;
      console.log(`✓ PASS: ${description}`);
    } catch (err) {
      console.error(`❌ FAIL: ${description}`);
      throw err;
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 1. Session Cookie Attachment on Redirect & JSON Responses
  // ─────────────────────────────────────────────────────────────
  console.log("--- 1. Session Cookie Attachment on NextResponse ---");

  await test("setSessionCookie attaches foundit_session directly to NextResponse.redirect", async () => {
    const redirectResponse = NextResponse.redirect(new URL("/profile", "https://foundit.foundit-app.workers.dev"));
    const token = await setSessionCookie(
      {
        userId: "6ad73f4e12c6e6ccb886b7e6",
        role: "student",
        email: "student.test@college.ac.in",
      },
      redirectResponse
    );

    assert(Boolean(token), "Token generated");
    const cookie = redirectResponse.cookies.get(COOKIE_NAME);
    assert(cookie !== undefined, "Redirect response contains foundit_session cookie");
    assert(cookie?.value === token, "Redirect cookie value matches signed JWT token");
    assert(cookie?.httpOnly === true, "Cookie is httpOnly");
    assert(cookie?.path === "/", "Cookie path is /");
    assert(cookie?.sameSite === "lax", "Cookie sameSite is lax");
    assert(cookie?.maxAge === 7 * 24 * 60 * 60, "Cookie maxAge is 7 days");

    // Verify token payload
    const verified = await verifySessionToken(token);
    assert(verified?.userId === "6ad73f4e12c6e6ccb886b7e6", "Verified session has correct userId");
    assert(verified?.role === "student", "Verified session has correct role");
  });

  await test("clearSessionCookie attaches immediate expiration directly to NextResponse.json", async () => {
    const jsonResponse = NextResponse.json({ success: true });
    await clearSessionCookie(jsonResponse);

    const cookie = jsonResponse.cookies.get(COOKIE_NAME);
    assert(cookie !== undefined, "JSON response contains foundit_session clear cookie");
    assert(cookie?.value === "", "Clear cookie value is empty string");
    assert(cookie?.maxAge === 0, "Clear cookie maxAge is 0 (immediate expiration)");
    assert(cookie?.path === "/", "Clear cookie path is /");
  });

  // ─────────────────────────────────────────────────────────────
  // 2. Safe ISO Date Serialization
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 2. Safe ISO Date Serialization ---");

  test("safeToIsoString handles Date objects correctly", () => {
    const d = new Date("2026-10-27T16:00:00.000Z");
    assert.strictEqual(safeToIsoString(d), "2026-10-27T16:00:00.000Z");
  });

  test("safeToIsoString handles ISO strings correctly", () => {
    assert.strictEqual(safeToIsoString("2026-10-24T18:52:07.677Z"), "2026-10-24T18:52:07.677Z");
  });

  test("safeToIsoString handles null and undefined without throwing RangeError", () => {
    const nullResult = safeToIsoString(null);
    assert(!isNaN(new Date(nullResult).getTime()), "Null returns valid ISO timestamp");

    const undefinedResult = safeToIsoString(undefined);
    assert(!isNaN(new Date(undefinedResult).getTime()), "Undefined returns valid ISO timestamp");
  });

  test("safeToIsoString handles invalid date strings without throwing RangeError", () => {
    const invalidResult = safeToIsoString("not-a-valid-date");
    assert(!isNaN(new Date(invalidResult).getTime()), "Invalid string returns fallback valid ISO timestamp");
  });

  test("safeToIsoString handles NaN or corrupted values safely", () => {
    const nanResult = safeToIsoString(NaN);
    assert(!isNaN(new Date(nanResult).getTime()), "NaN returns fallback valid ISO timestamp");
  });

  // ─────────────────────────────────────────────────────────────
  // 3. ObjectId Validation Resilience
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 3. ObjectId Validation Resilience ---");

  test("Valid MongoDB ObjectId is confirmed", () => {
    assert(mongoose.Types.ObjectId.isValid("6ad73f4e12c6e6ccb886b7e6") === true);
    assert(mongoose.Types.ObjectId.isValid(new mongoose.Types.ObjectId().toString()) === true);
  });

  test("Malformed IDs are strictly rejected before database querying", () => {
    assert(mongoose.Types.ObjectId.isValid("invalid-id") === false);
    assert(mongoose.Types.ObjectId.isValid("12345") === false);
    assert(mongoose.Types.ObjectId.isValid("") === false);
    assert(mongoose.Types.ObjectId.isValid(null as any) === false);
    assert(mongoose.Types.ObjectId.isValid(undefined as any) === false);
  });

  // ─────────────────────────────────────────────────────────────
  // 4. Session Persistence Across Simulated Navigation
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 4. Session Persistence Across Simulated Navigation ---");

  await test("Signed session token round-trip verifies reliably", async () => {
    const payload = {
      userId: new mongoose.Types.ObjectId().toString(),
      role: "student" as const,
      email: "student.roundtrip@college.ac.in",
    };

    const token = await setSessionCookie(payload);
    const verified = await verifySessionToken(token);

    assert(verified !== null, "Session round-trip verification succeeded");
    assert.strictEqual(verified?.userId, payload.userId, "User ID matches exactly");
    assert.strictEqual(verified?.role, payload.role, "Role matches exactly");
    assert.strictEqual(verified?.email, payload.email, "Email matches exactly");
  });

  console.log("\n=================================================================");
  console.log(`   Production Stability Suite Complete: ${passed}/${total} assertions passed!`);
  console.log("=================================================================\n");
}

runProductionStabilityTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Test execution failed:", err);
    process.exit(1);
  });
