import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import { parseEnvFileContent } from "./verify-deployment-env";

export interface DatabaseCheckResult {
  category: string;
  name: string;
  status: "PASS" | "FAIL" | "UNKNOWN" | "WARN";
  message: string;
  details?: Record<string, unknown>;
}

export interface DatabaseValidationSummary {
  isConnected: boolean;
  canPerformTransactions: boolean | "UNKNOWN";
  indexesValid: boolean;
  isValid: boolean;
  passedCount: number;
  failedCount: number;
  unknownCount: number;
  warnCount: number;
  results: DatabaseCheckResult[];
  errors: string[];
  warnings: string[];
  databaseName?: string;
  topology?: string;
}

export interface ExpectedIndexSpec {
  name: string;
  key: Record<string, number>;
  unique: boolean;
  partialFilterExpression?: Record<string, any>;
}

/**
 * Expected partial unique indexes on the claims collection.
 * Exact definitions from models/Claim.ts.
 */
export const REQUIRED_CLAIM_INDEXES: ExpectedIndexSpec[] = [
  {
    name: "unique_active_claim_per_claimant_item",
    key: { itemId: 1, claimantId: 1 },
    unique: true,
    partialFilterExpression: { status: { $in: ["pending", "approved"] } },
  },
  {
    name: "unique_approved_claim_per_item",
    key: { itemId: 1 },
    unique: true,
    partialFilterExpression: { status: "approved" },
  },
];

/**
 * Redacts username, password, and sensitive credentials from a MongoDB connection string.
 */
export function redactMongoUri(uri: string): string {
  if (!uri) return "";
  try {
    // Mask username:password@ in mongodb:// or mongodb+srv://
    return uri.replace(/\/\/([^:]+):([^@]+)@/, "//***:***@");
  } catch {
    return "[Redacted URI]";
  }
}

/**
 * Recursively sorts object keys for deterministic deep equality comparison.
 */
export function sortObjectDeep(obj: any): any {
  if (obj === null || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(sortObjectDeep);

  const sorted: Record<string, any> = {};
  for (const key of Object.keys(obj).sort()) {
    sorted[key] = sortObjectDeep(obj[key]);
  }
  return sorted;
}

/**
 * Checks whether two index key specifications match in both keys and sort directions.
 */
export function matchIndexKeys(
  actual: Record<string, any>,
  expected: Record<string, any>
): boolean {
  if (!actual || !expected) return false;
  const actualKeys = Object.keys(actual);
  const expectedKeys = Object.keys(expected);
  if (actualKeys.length !== expectedKeys.length) return false;

  return expectedKeys.every(
    (k, idx) => actualKeys[idx] === k && Number(actual[k]) === Number(expected[k])
  );
}

/**
 * Checks whether two partialFilterExpressions match semantically.
 */
export function matchPartialFilter(actual: any, expected: any): boolean {
  if (!actual && !expected) return true;
  if (!actual || !expected) return false;

  const sortedActual = JSON.stringify(sortObjectDeep(actual));
  const sortedExpected = JSON.stringify(sortObjectDeep(expected));
  return sortedActual === sortedExpected;
}

/**
 * Verifies an array of actual index metadata objects from MongoDB claims collection
 * against the required application specifications. Pure function for robust unit testing.
 */
export function verifyClaimIndexesMetadata(
  actualIndexes: Array<Record<string, any>>
): { valid: boolean; results: DatabaseCheckResult[] } {
  const results: DatabaseCheckResult[] = [];
  let allValid = true;

  // 1. Check for legacy unconditional unique index on itemId + claimantId
  const legacyUnconditional = actualIndexes.find((idx) => {
    const keys = idx.key || {};
    return (
      matchIndexKeys(keys, { itemId: 1, claimantId: 1 }) &&
      idx.unique === true &&
      !idx.partialFilterExpression
    );
  });

  if (legacyUnconditional) {
    allValid = false;
    results.push({
      category: "Claim Indexes",
      name: "Legacy Unconditional Index Absence",
      status: "FAIL",
      message: `Detected legacy unconditional unique index ('${legacyUnconditional.name}') without partialFilterExpression. This index blocks students from re-claiming an item after previous claim rejection.`,
    });
  } else {
    results.push({
      category: "Claim Indexes",
      name: "Legacy Unconditional Index Absence",
      status: "PASS",
      message: "No legacy unconditional unique index found on itemId + claimantId.",
    });
  }

  // 2. Verify each required partial unique index
  for (const expected of REQUIRED_CLAIM_INDEXES) {
    // Find index by exact name or matching key + unique
    const foundByName = actualIndexes.find((idx) => idx.name === expected.name);
    const foundByKey = actualIndexes.find(
      (idx) => matchIndexKeys(idx.key || {}, expected.key) && idx.unique === expected.unique
    );

    const actual = foundByName || foundByKey;

    if (!actual) {
      allValid = false;
      results.push({
        category: "Claim Indexes",
        name: expected.name,
        status: "FAIL",
        message: `Missing required index '${expected.name}'. Expected unique=true, key=${JSON.stringify(
          expected.key
        )}, partialFilter=${JSON.stringify(expected.partialFilterExpression)}.`,
      });
      continue;
    }

    // Verify name
    if (actual.name !== expected.name) {
      allValid = false;
      results.push({
        category: "Claim Indexes",
        name: expected.name,
        status: "FAIL",
        message: `Index has incorrect name: found '${actual.name}', expected '${expected.name}'.`,
      });
      continue;
    }

    // Verify uniqueness
    if (actual.unique !== true) {
      allValid = false;
      results.push({
        category: "Claim Indexes",
        name: expected.name,
        status: "FAIL",
        message: `Index '${expected.name}' is not configured as unique (found unique=${actual.unique}).`,
      });
      continue;
    }

    // Verify key fields
    if (!matchIndexKeys(actual.key || {}, expected.key)) {
      allValid = false;
      results.push({
        category: "Claim Indexes",
        name: expected.name,
        status: "FAIL",
        message: `Index '${expected.name}' key fields mismatch. Found: ${JSON.stringify(
          actual.key
        )}, Expected: ${JSON.stringify(expected.key)}.`,
      });
      continue;
    }

    // Verify partialFilterExpression
    if (!matchPartialFilter(actual.partialFilterExpression, expected.partialFilterExpression)) {
      allValid = false;
      results.push({
        category: "Claim Indexes",
        name: expected.name,
        status: "FAIL",
        message: `Index '${expected.name}' partialFilterExpression mismatch. Found: ${JSON.stringify(
          actual.partialFilterExpression || null
        )}, Expected: ${JSON.stringify(expected.partialFilterExpression)}.`,
      });
      continue;
    }

    results.push({
      category: "Claim Indexes",
      name: expected.name,
      status: "PASS",
      message: `Verified required index: unique=true, key=${JSON.stringify(
        expected.key
      )}, partialFilter=${JSON.stringify(expected.partialFilterExpression)}.`,
    });
  }

  return { valid: allValid, results };
}

/**
 * Inspects server metadata to verify transaction capability without executing writes.
 * Pure function evaluating metadata for unit testing.
 */
export function evaluateTransactionCapability(serverMeta: {
  setName?: string;
  isWritablePrimary?: boolean;
  msg?: string;
  topologyType?: string;
}): { status: "PASS" | "FAIL" | "UNKNOWN"; message: string } {
  if (serverMeta.setName) {
    return {
      status: "PASS",
      message: `Multi-document transactions supported. Deployment is an active replica set (setName: '${serverMeta.setName}').`,
    };
  }

  if (serverMeta.msg === "isdbgrid" || serverMeta.topologyType === "Sharded") {
    return {
      status: "PASS",
      message: "Multi-document transactions supported. Deployment is a sharded cluster.",
    };
  }

  if (
    serverMeta.topologyType === "ReplicaSetWithPrimary" ||
    serverMeta.topologyType === "ReplicaSetNoPrimary"
  ) {
    return {
      status: "PASS",
      message: `Multi-document transactions supported. Client topology is '${serverMeta.topologyType}'.`,
    };
  }

  if (serverMeta.topologyType === "Single" && !serverMeta.setName) {
    return {
      status: "FAIL",
      message:
        "MongoDB deployment is a standalone mongod instance without a replica set. Multi-document transactions are NOT supported; operations requiring transactions will fail.",
    };
  }

  return {
    status: "UNKNOWN",
    message: `Unable to safely confirm replica set status. Topology reported: '${serverMeta.topologyType || "unknown"}'.`,
  };
}

/**
 * Connects to MongoDB in a strictly read-only manner, inspects server metadata
 * for transaction support, and verifies claim collection indexes.
 */
export async function verifyDatabaseReadiness(
  mongoUri: string
): Promise<DatabaseValidationSummary> {
  const results: DatabaseCheckResult[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  let isConnected = false;
  let canPerformTransactions: boolean | "UNKNOWN" = "UNKNOWN";
  let indexesValid = false;
  let dbName: string | undefined;
  let topology: string | undefined;

  let connection: typeof mongoose | null = null;

  try {
    const redactedUri = redactMongoUri(mongoUri);

    // ─────────────────────────────────────────────────────────────
    // 1. Read-Only Connection (Zero writes, zero data document reads)
    // ─────────────────────────────────────────────────────────────
    connection = await mongoose.connect(mongoUri, {
      bufferCommands: false,
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 2,
    });

    isConnected = connection.connection.readyState === 1;
    const db = connection.connection.db;

    if (!isConnected || !db) {
      throw new Error("Mongoose connection established but database object is undefined.");
    }

    dbName = db.databaseName;

    // Ping server to confirm active read connection
    await db.command({ ping: 1 });

    results.push({
      category: "Database Connectivity",
      name: "Connection & Ping",
      status: "PASS",
      message: `Successfully connected to database '${dbName}' (${redactedUri}). Server is responsive.`,
    });

    // ─────────────────────────────────────────────────────────────
    // 2. Transaction Capability (Read-only metadata inspection)
    // ─────────────────────────────────────────────────────────────
    let helloMeta: Record<string, any> = {};
    try {
      helloMeta = await db.command({ hello: 1 });
    } catch {
      try {
        helloMeta = await db.command({ isMaster: 1 });
      } catch (err: any) {
        helloMeta = {};
      }
    }

    const client = connection.connection.getClient() as any;
    topology = client?.topology?.description?.type;

    const txEval = evaluateTransactionCapability({
      setName: helloMeta.setName,
      isWritablePrimary: helloMeta.isWritablePrimary,
      msg: helloMeta.msg,
      topologyType: topology,
    });

    results.push({
      category: "Transaction Capability",
      name: "Replica Set & Multi-Document Transactions",
      status: txEval.status,
      message: txEval.message,
    });

    if (txEval.status === "PASS") {
      canPerformTransactions = true;
    } else if (txEval.status === "FAIL") {
      canPerformTransactions = false;
      errors.push(`[Transaction Capability] ${txEval.message}`);
    } else {
      canPerformTransactions = "UNKNOWN";
      warnings.push(`[Transaction Capability] ${txEval.message}`);
    }

    // ─────────────────────────────────────────────────────────────
    // 3. Claims Collection Index Inspection (Metadata only)
    // ─────────────────────────────────────────────────────────────
    const collections = await db.listCollections({ name: "claims" }).toArray();
    if (collections.length === 0) {
      results.push({
        category: "Claim Indexes",
        name: "Claims Collection Existence",
        status: "WARN",
        message: "Claims collection does not exist yet in database catalog (empty database).",
      });
      warnings.push("[Claim Indexes] Claims collection not yet created.");
    } else {
      const claimsColl = db.collection("claims");
      const actualIndexes = await claimsColl.indexes();

      const indexEval = verifyClaimIndexesMetadata(actualIndexes);
      results.push(...indexEval.results);

      indexesValid = indexEval.valid;
      if (!indexEval.valid) {
        for (const res of indexEval.results) {
          if (res.status === "FAIL") {
            errors.push(`[Claim Indexes] ${res.name}: ${res.message}`);
          }
        }
      }
    }
  } catch (err: any) {
    const errorMsg = err?.message || String(err);
    results.push({
      category: "Database Connectivity",
      name: "Connection Failure",
      status: "FAIL",
      message: `Failed to connect or query database: ${errorMsg}`,
    });
    errors.push(`[Database Connectivity] ${errorMsg}`);
  } finally {
    if (connection) {
      try {
        await mongoose.disconnect();
      } catch {
        // Safe disconnect cleanup
      }
    }
  }

  const passedCount = results.filter((r) => r.status === "PASS").length;
  const failedCount = results.filter((r) => r.status === "FAIL").length;
  const unknownCount = results.filter((r) => r.status === "UNKNOWN").length;
  const warnCount = results.filter((r) => r.status === "WARN").length;

  const isValid = isConnected && canPerformTransactions === true && failedCount === 0;

  return {
    isConnected,
    canPerformTransactions,
    indexesValid,
    isValid,
    passedCount,
    failedCount,
    unknownCount,
    warnCount,
    results,
    errors,
    warnings,
    databaseName: dbName,
    topology,
  };
}

/**
 * CLI Runner: Reads an explicit environment file and runs read-only database readiness checks.
 */
export async function runCli(targetFilePath?: string): Promise<number> {
  console.log("=================================================================");
  console.log("   Foundit — Read-Only Production Database Readiness Check      ");
  console.log("=================================================================\n");

  let mongoUri = "";
  let sourceDescription = "";

  if (targetFilePath) {
    const resolvedPath = path.resolve(process.cwd(), targetFilePath);
    if (!fs.existsSync(resolvedPath)) {
      console.error(`❌ Error: Specified environment file not found: ${resolvedPath}\n`);
      return 1;
    }
    const content = fs.readFileSync(resolvedPath, "utf-8");
    const parsed = parseEnvFileContent(content);
    mongoUri = parsed.MONGODB_URI || "";
    sourceDescription = `File: ${targetFilePath}`;
  } else if (process.env.ENV_FILE) {
    const resolvedPath = path.resolve(process.cwd(), process.env.ENV_FILE);
    if (!fs.existsSync(resolvedPath)) {
      console.error(`❌ Error: Specified ENV_FILE not found: ${resolvedPath}\n`);
      return 1;
    }
    const content = fs.readFileSync(resolvedPath, "utf-8");
    const parsed = parseEnvFileContent(content);
    mongoUri = parsed.MONGODB_URI || "";
    sourceDescription = `File: ${process.env.ENV_FILE}`;
  } else if (process.env.MONGODB_URI) {
    mongoUri = process.env.MONGODB_URI;
    sourceDescription = "Environment: process.env.MONGODB_URI";
  } else if (fs.existsSync(path.resolve(process.cwd(), ".env"))) {
    const resolvedPath = path.resolve(process.cwd(), ".env");
    const content = fs.readFileSync(resolvedPath, "utf-8");
    const parsed = parseEnvFileContent(content);
    mongoUri = parsed.MONGODB_URI || "";
    sourceDescription = "File: .env";
  } else {
    console.error("❌ Error: No production environment file or MONGODB_URI specified.\n");
    console.error("Usage:");
    console.error("  npm run verify:database -- <path-to-production-env-file>");
    console.error("  ENV_FILE=/path/to/.env npm run verify:database\n");
    console.error("Example:");
    console.error("  npm run verify:database -- .env\n");
    return 1;
  }

  if (!mongoUri) {
    console.error(`❌ Error: MONGODB_URI not found in ${sourceDescription}.\n`);
    return 1;
  }

  console.log(`Inspecting database from source: ${sourceDescription}`);
  console.log(`Target: ${redactMongoUri(mongoUri)}\n`);

  const summary = await verifyDatabaseReadiness(mongoUri);

  // Group and format results by category
  const categories = Array.from(new Set(summary.results.map((r) => r.category)));

  for (const cat of categories) {
    console.log(`--- ${cat} ---`);
    const catResults = summary.results.filter((r) => r.category === cat);
    for (const res of catResults) {
      if (res.status === "PASS") {
        console.log(`  ✓ PASS: [${res.name}] ${res.message}`);
      } else if (res.status === "WARN") {
        console.log(`  ⚠️ WARN: [${res.name}] ${res.message}`);
      } else if (res.status === "UNKNOWN") {
        console.log(`  ❓ UNKNOWN: [${res.name}] ${res.message}`);
      } else {
        console.log(`  ❌ FAIL: [${res.name}] ${res.message}`);
      }
    }
    console.log();
  }

  console.log("=================================================================");
  if (summary.isValid) {
    console.log(`  RESULT: PASSED (${summary.passedCount} checks passed, ${summary.warnCount} warnings)`);
    console.log("  Database deployment is verified ready for production transactions.");
    console.log("=================================================================\n");
    return 0;
  } else {
    console.log(
      `  RESULT: FAILED (${summary.failedCount} failed, ${summary.unknownCount} unknown, ${summary.passedCount} passed)`
    );
    console.log("  Please correct the database issues above before deploying.");
    console.log("=================================================================\n");
    return 1;
  }
}

// Execute when invoked directly
if (process.argv[1] && process.argv[1].endsWith("verify-deployment-db.ts")) {
  const targetFile = process.argv[2];
  runCli(targetFile)
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error("Fatal error:", err);
      process.exit(1);
    });
}
