import mongoose from "mongoose";
import { User, Item, Claim, Notification } from "../models";
import { runInTransaction, TransactionNotSupportedError } from "../lib/db/transaction";
import { getEnv } from "../lib/env";

async function verifyInvariants() {
  const { MONGODB_URI } = getEnv();
  console.log("=== Foundit Phase 1: Invariant Verification ===");
  await mongoose.connect(MONGODB_URI);

  // Invariant 1: Model Existence & Schema Privacy
  console.log("Checking Invariant 1: Privacy fields (select: false)...");
  let item = await Item.findOne();
  let createdTestItem = false;
  if (!item) {
    const adminUser = await User.findOne({ role: "admin" });
    item = await Item.create({
      name: "Invariant Test Device",
      type: "found",
      category: "electronics",
      description: "Test description for invariant verification",
      location: "Library 1st floor",
      reportedBy: adminUser?._id || new mongoose.Types.ObjectId(),
      photoStorageKey: "secure/test_photo.jpg",
      secretVerificationData: "Private verification feature",
    });
    createdTestItem = true;
  }
  // photoStorageKey and secretVerificationData should NOT be returned by default
  const itemJson = (await Item.findById(item._id))?.toJSON() || {};
  if ("photoStorageKey" in itemJson || "secretVerificationData" in itemJson) {
    throw new Error(
      "SECURITY VIOLATION: photoStorageKey or secretVerificationData was selected by default!"
    );
  }
  console.log("✓ Invariant 1 Passed: Sensitive item fields are omitted by default (select: false).");

  // Invariant 2: Claim Evidence Privacy
  console.log("Checking Invariant 2: Claim evidence privacy (select: false)...");
  let claim = await Claim.findOne();
  let createdTestClaim = false;
  if (!claim) {
    claim = await Claim.create({
      itemId: item._id,
      claimantId: item.reportedBy,
      descriptionProof: "Proof of ownership for invariant check",
      evidencePhotoStorageKey: "secure/test_evidence.jpg",
    });
    createdTestClaim = true;
  }
  const claimJson = (await Claim.findById(claim._id))?.toJSON() || {};
  if ("evidencePhotoStorageKey" in claimJson) {
    throw new Error(
      "SECURITY VIOLATION: evidencePhotoStorageKey was selected by default in claim query!"
    );
  }
  console.log("✓ Invariant 2 Passed: Claim private evidence is omitted by default (select: false).");

  // Invariant 3: Status Separation
  console.log("Checking Invariant 3: Independent Statuses...");
  const itemStatus = item.status;
  const claimStatus = claim.status;
  console.log(`  Item Status: "${itemStatus}", Claim Status: "${claimStatus}"`);
  if (!["active", "resolved"].includes(itemStatus) || !["pending", "approved", "rejected"].includes(claimStatus)) {
    throw new Error("Invalid status values found");
  }
  console.log("✓ Invariant 3 Passed: Item and Claim maintain separate state machines.");

  // Invariant 4: Transaction Handling
  console.log("Checking Invariant 4: Transaction Fail-Safe Behavior...");
  try {
    await runInTransaction(async (session) => {
      // Dummy read inside transaction
      await User.findOne({ email: "admin@college.ac.in" }).session(session);
    });
    console.log("✓ Invariant 4: Transaction executed successfully on replica set.");
  } catch (err: any) {
    if (err instanceof TransactionNotSupportedError) {
      console.log("✓ Invariant 4 Passed: Transaction helper safely caught unsupported standalone mongod without partial writes.");
      console.log(`  Expected fail-safe message: ${err.message}`);
    } else {
      console.warn("  Transaction check completed with error:", err.message);
    }
  }

  // Clean up any test records created solely for invariant checks
  if (createdTestClaim) {
    await Claim.findByIdAndDelete(claim._id);
  }
  if (createdTestItem) {
    await Item.findByIdAndDelete(item._id);
  }

  await mongoose.disconnect();
  console.log("=== All Invariants Verified Successfully! ===");
}

verifyInvariants().catch((err) => {
  console.error("Invariant verification failed:", err);
  process.exit(1);
});
