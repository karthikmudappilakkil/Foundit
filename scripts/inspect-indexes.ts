import { connectToDatabase } from "../lib/db/mongodb";
import { Claim } from "../models/Claim";
import mongoose from "mongoose";

async function inspect() {
  await connectToDatabase();
  console.log("Connected to DB:", mongoose.connection.name);
  console.log("ReadyState:", mongoose.connection.readyState);
  
  const indexes = await Claim.collection.indexes();
  console.log("Indexes on claims collection:\n", JSON.stringify(indexes, null, 2));
  process.exit(0);
}

inspect().catch((err) => {
  console.error("Inspection error:", err);
  process.exit(1);
});
