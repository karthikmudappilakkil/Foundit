import mongoose from "mongoose";
import {
  redactMongoUri,
  evaluateTransactionCapability,
  verifyClaimIndexesMetadata,
  verifyDatabaseReadiness,
  REQUIRED_CLAIM_INDEXES,
  matchIndexKeys,
  matchPartialFilter,
} from "./verify-deployment-db";
import { getMongooseConnectionOptions } from "../lib/db/mongodb";
import { getRecentlyFoundItems } from "../lib/data/items";
import { getCurrentUser } from "../lib/auth/demo-auth";

async function runTests() {
  console.log("=================================================================");
  console.log("   Foundit: Database Readiness Validation Test Suite             ");
  console.log("=================================================================\n");

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, msg: string) {
    total++;
    if (!condition) {
      console.error(`❌ FAIL: ${msg}`);
      throw new Error(`Test assertion failed: ${msg}`);
    }
    passed++;
    console.log(`✓ PASS: ${msg}`);
  }

  // ─────────────────────────────────────────────────────────────
  // 1. Connection String Credential Redaction
  // ─────────────────────────────────────────────────────────────
  console.log("--- 1. Connection String Credential Redaction ---");
  {
    const uri1 = "mongodb+srv://admin_user:super_secret_pw_12345@cluster0.abcde.mongodb.net/foundit";
    const redacted1 = redactMongoUri(uri1);
    assert(!redacted1.includes("super_secret_pw_12345"), "Password is redacted from URI");
    assert(!redacted1.includes("admin_user"), "Username is redacted from URI");
    assert(redacted1.includes("//***:***@"), "Credentials replaced with standard mask");
    assert(redacted1.includes("cluster0.abcde.mongodb.net/foundit"), "Host and database preserved");

    const uri2 = "mongodb://user%40domain:p%40ssw%3Ard@mongo1.campus.internal:27017,mongo2:27017/prod";
    const redacted2 = redactMongoUri(uri2);
    assert(!redacted2.includes("p%40ssw%3Ard"), "URL-encoded password is redacted");
    assert(!redacted2.includes("user%40domain"), "URL-encoded username is redacted");
  }

  // ─────────────────────────────────────────────────────────────
  // 2. Transaction Capability: Replica Set & Sharded Deployments
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 2. Transaction Capability Evaluation ---");
  {
    // Replica set with setName
    const resReplSet = evaluateTransactionCapability({
      setName: "rs0",
      isWritablePrimary: true,
      topologyType: "ReplicaSetWithPrimary",
    });
    assert(resReplSet.status === "PASS", "Active replica set with setName passes");
    assert(resReplSet.message.includes("rs0"), "Replica set name reported");

    // Atlas replica set
    const resAtlas = evaluateTransactionCapability({
      setName: "atlas-126flf-shard-0",
      isWritablePrimary: true,
      topologyType: "ReplicaSetWithPrimary",
    });
    assert(resAtlas.status === "PASS", "MongoDB Atlas replica set passes");

    // Sharded mongos cluster
    const resSharded = evaluateTransactionCapability({
      msg: "isdbgrid",
      topologyType: "Sharded",
    });
    assert(resSharded.status === "PASS", "Sharded cluster passes");

    // Client topology fallback
    const resTopologyOnly = evaluateTransactionCapability({
      topologyType: "ReplicaSetWithPrimary",
    });
    assert(resTopologyOnly.status === "PASS", "ReplicaSetWithPrimary topology passes");

    // Standalone mongod instance (no transactions)
    const resStandalone = evaluateTransactionCapability({
      topologyType: "Single",
    });
    assert(resStandalone.status === "FAIL", "Standalone mongod without replica set fails");
    assert(resStandalone.message.includes("NOT supported"), "Explicitly explains transactions unsupported");

    // Unknown topology
    const resUnknown = evaluateTransactionCapability({
      topologyType: "UnknownCustomTopology",
    });
    assert(resUnknown.status === "UNKNOWN", "Uncertain metadata reports UNKNOWN rather than PASS");
  }

  // ─────────────────────────────────────────────────────────────
  // 3. Key Matching and Partial Filter Logic
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 3. Key Matching and Partial Filter Logic ---");
  {
    assert(
      matchIndexKeys({ itemId: 1, claimantId: 1 }, { itemId: 1, claimantId: 1 }),
      "Exact key match passes"
    );
    assert(
      !matchIndexKeys({ claimantId: 1, itemId: 1 }, { itemId: 1, claimantId: 1 }),
      "Reversed key order is rejected"
    );
    assert(
      !matchIndexKeys({ itemId: -1, claimantId: 1 }, { itemId: 1, claimantId: 1 }),
      "Mismatched sort direction is rejected"
    );
    assert(
      !matchIndexKeys({ itemId: 1 }, { itemId: 1, claimantId: 1 }),
      "Partial key subset is rejected"
    );

    assert(
      matchPartialFilter(
        { status: { $in: ["pending", "approved"] } },
        { status: { $in: ["pending", "approved"] } }
      ),
      "Identical partial filter passes"
    );
    assert(
      !matchPartialFilter(
        { status: { $in: ["pending"] } },
        { status: { $in: ["pending", "approved"] } }
      ),
      "Incomplete status array in partial filter is rejected"
    );
    assert(
      !matchPartialFilter({ status: "pending" }, { status: "approved" }),
      "Wrong status literal in partial filter is rejected"
    );
    assert(
      !matchPartialFilter(null, { status: "approved" }),
      "Missing partial filter is rejected when one is required"
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 4. Required Claim Indexes Validation (Pure Metadata)
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 4. Required Claim Indexes Validation ---");
  {
    const VALID_INDEXES = [
      { v: 2, key: { _id: 1 }, name: "_id_" },
      { v: 2, key: { itemId: 1 }, name: "itemId_1", background: true },
      { v: 2, key: { claimantId: 1 }, name: "claimantId_1", background: true },
      { v: 2, key: { status: 1 }, name: "status_1", background: true },
      { v: 2, key: { itemId: 1, status: 1 }, name: "itemId_1_status_1", background: true },
      { v: 2, key: { claimantId: 1, createdAt: -1 }, name: "claimantId_1_createdAt_-1", background: true },
      {
        v: 2,
        key: { itemId: 1, claimantId: 1 },
        name: "unique_active_claim_per_claimant_item",
        background: true,
        unique: true,
        partialFilterExpression: { status: { $in: ["pending", "approved"] } },
      },
      {
        v: 2,
        key: { itemId: 1 },
        name: "unique_approved_claim_per_item",
        background: true,
        unique: true,
        partialFilterExpression: { status: "approved" },
      },
    ];

    // Case A: Correct index definitions
    const resA = verifyClaimIndexesMetadata(VALID_INDEXES);
    assert(resA.valid === true, "Valid claim indexes pass verification");
    assert(
      resA.results.every((r) => r.status === "PASS"),
      "All individual index checks pass"
    );

    // Case B: Missing active claim index
    const indexesWithoutActive = VALID_INDEXES.filter(
      (i) => i.name !== "unique_active_claim_per_claimant_item"
    );
    const resB = verifyClaimIndexesMetadata(indexesWithoutActive);
    assert(resB.valid === false, "Missing active claim index triggers failure");
    assert(
      resB.results.some(
        (r) => r.name === "unique_active_claim_per_claimant_item" && r.status === "FAIL"
      ),
      "Error identifies missing unique_active_claim_per_claimant_item"
    );

    // Case C: Missing approved claim index
    const indexesWithoutApproved = VALID_INDEXES.filter(
      (i) => i.name !== "unique_approved_claim_per_item"
    );
    const resC = verifyClaimIndexesMetadata(indexesWithoutApproved);
    assert(resC.valid === false, "Missing approved claim index triggers failure");
    assert(
      resC.results.some(
        (r) => r.name === "unique_approved_claim_per_item" && r.status === "FAIL"
      ),
      "Error identifies missing unique_approved_claim_per_item"
    );

    // Case D: Non-unique active claim index
    const nonUniqueActive = VALID_INDEXES.map((i) =>
      i.name === "unique_active_claim_per_claimant_item" ? { ...i, unique: false } : i
    );
    const resD = verifyClaimIndexesMetadata(nonUniqueActive);
    assert(resD.valid === false, "Active claim index with unique: false triggers failure");
    assert(
      resD.results.some((r) => r.message.includes("not configured as unique")),
      "Error cites uniqueness requirement"
    );

    // Case E: Non-unique approved claim index
    const nonUniqueApproved = VALID_INDEXES.map((i) =>
      i.name === "unique_approved_claim_per_item" ? { ...i, unique: false } : i
    );
    const resE = verifyClaimIndexesMetadata(nonUniqueApproved);
    assert(resE.valid === false, "Approved claim index with unique: false triggers failure");

    // Case F: Incorrect partial filter (e.g. only pending, forgetting approved)
    const incorrectFilter = VALID_INDEXES.map((i) =>
      i.name === "unique_active_claim_per_claimant_item"
        ? { ...i, partialFilterExpression: { status: "pending" } }
        : i
    );
    const resF = verifyClaimIndexesMetadata(incorrectFilter);
    assert(resF.valid === false, "Incorrect partialFilterExpression triggers failure");
    assert(
      resF.results.some((r) => r.message.includes("partialFilterExpression mismatch")),
      "Error cites partial filter mismatch"
    );

    // Case G: Legacy unconditional unique index detected
    const withLegacy = [
      ...VALID_INDEXES,
      {
        v: 2,
        key: { itemId: 1, claimantId: 1 },
        name: "itemId_1_claimantId_1",
        unique: true,
        // No partialFilterExpression -> unconditional
      },
    ];
    const resG = verifyClaimIndexesMetadata(withLegacy);
    assert(resG.valid === false, "Legacy unconditional index triggers failure");
    assert(
      resG.results.some(
        (r) =>
          r.name === "Legacy Unconditional Index Absence" &&
          r.status === "FAIL" &&
          r.message.includes("Detected legacy unconditional unique index")
      ),
      "Error cites legacy unconditional index"
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 5. Connection Failure Handling & Redaction
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 5. Connection Failure Handling & Redaction ---");
  {
    const SECRET_PW = "SUPER_SECRET_FAIL_PASSWORD_12345";
    const fakeUri = `mongodb://test_user:${SECRET_PW}@127.0.0.1:9999/test_db?serverSelectionTimeoutMS=200`;

    const summary = await verifyDatabaseReadiness(fakeUri);
    assert(summary.isConnected === false, "Connection failure reported correctly");
    assert(summary.isValid === false, "Invalid summary produced on connection failure");
    assert(
      summary.results.some((r) => r.status === "FAIL" && r.name === "Connection Failure"),
      "Connection Failure result recorded"
    );

    const allOutput = [
      ...summary.results.map((r) => r.message),
      ...summary.errors,
      ...summary.warnings,
    ].join(" ");

    assert(!allOutput.includes(SECRET_PW), "Secret password not leaked in failure output");
    assert(mongoose.connection.readyState === 0, "Connection cleaned up after failure");
  }

  // ─────────────────────────────────────────────────────────────
  // 6. Live Database Readiness Verification (Read-Only)
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 6. Live Database Readiness Verification (Read-Only) ---");
  {
    // If running with an env file that has MONGODB_URI (e.g. live Atlas connection)
    const liveUri = process.env.MONGODB_URI;
    if (liveUri) {
      const summary = await verifyDatabaseReadiness(liveUri);
      assert(summary.isConnected === true, "Live database connected successfully");
      assert(summary.canPerformTransactions === true, "Live database supports transactions");
      assert(summary.indexesValid === true, "Live claim indexes are verified");
      assert(summary.isValid === true, "Live database readiness check passed");
      assert(mongoose.connection.readyState === 0, "Connection closed cleanly after verification");
    } else {
      console.log("ℹ️ Skipping live database check (MONGODB_URI not provided in process.env)");
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 7. Serverless Connection Resilience & Graceful Error Handling
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 7. Serverless Connection Resilience & Graceful Error Handling ---");
  {
    // Test production connection options
    const prodOpts = getMongooseConnectionOptions(true);
    assert(prodOpts.autoIndex === false, "autoIndex is disabled in production");
    assert(prodOpts.bufferCommands === false, "bufferCommands is disabled");
    assert(prodOpts.maxPoolSize === 2, "maxPoolSize is restricted to 2 for serverless isolates");
    assert(prodOpts.serverSelectionTimeoutMS === 5000, "serverSelectionTimeoutMS is set to 5000ms");
    assert(prodOpts.connectTimeoutMS === 5000, "connectTimeoutMS is set to 5000ms");
    assert(prodOpts.socketTimeoutMS === 10000, "socketTimeoutMS is set to 10000ms");

    // Test dev connection options
    const devOpts = getMongooseConnectionOptions(false);
    assert(devOpts.autoIndex === true, "autoIndex is enabled in development");
    assert(devOpts.maxPoolSize === 10, "maxPoolSize is 10 in development");

    // Test error propagation: genuine database failures must not be swallowed with fake empty arrays
    let getRecentlyFoundItemsFailed = false;
    try {
      await getRecentlyFoundItems(4);
    } catch {
      getRecentlyFoundItemsFailed = true;
    }
    assert(
      getRecentlyFoundItemsFailed,
      "getRecentlyFoundItems propagates database errors to error boundary instead of returning fake empty array"
    );

    const user = await getCurrentUser();
    assert(user === null, "getCurrentUser returns null on database error without throwing");
  }

  console.log("\n=================================================================");
  console.log(`   Test Suite Complete: ${passed}/${total} assertions passed!`);
  console.log("=================================================================\n");
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
