import { connectToDatabase } from "../lib/db/mongodb";
import { Claim } from "../models/Claim";
import mongoose from "mongoose";

export async function syncClaimIndexes() {
  await connectToDatabase();
  const collection = Claim.collection;
  const existingIndexes = await collection.indexes();
  console.log("Current indexes on claims:", existingIndexes.map((i) => i.name));

  // If old unconditional index exists, drop it
  const oldIndex = existingIndexes.find((i) => i.name === "itemId_1_claimantId_1");
  if (oldIndex && !oldIndex.partialFilterExpression) {
    console.log("Dropping old unconditional index: itemId_1_claimantId_1...");
    await collection.dropIndex("itemId_1_claimantId_1");
    console.log("Dropped itemId_1_claimantId_1 successfully.");
  }

  // Ensure new indexes are built
  await Claim.syncIndexes();
  const updatedIndexes = await collection.indexes();
  console.log("Updated indexes on claims:\n", JSON.stringify(updatedIndexes, null, 2));
}

if (process.argv[1]?.includes("sync-claim-indexes")) {
  syncClaimIndexes()
    .then(() => {
      console.log("Index synchronization complete.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Index sync error:", err);
      process.exit(1);
    });
}
