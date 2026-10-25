import mongoose, { ClientSession } from "mongoose";
import { connectToDatabase } from "./mongodb";

export class TransactionNotSupportedError extends Error {
  constructor(message?: string) {
    super(
      message ||
        "MongoDB multi-document transactions are required for this operation. A replica set (e.g. single-node 'rs0') is required. Standalone instances do not support transactions; operation aborted to prevent partial updates."
    );
    this.name = "TransactionNotSupportedError";
  }
}

/**
 * Executes an operation inside a MongoDB multi-document transaction.
 * Fails safely without performing partial updates if transactions are not supported.
 */
export async function runInTransaction<T>(
  fn: (session: ClientSession) => Promise<T>
): Promise<T> {
  await connectToDatabase();
  const session = await mongoose.startSession();

  try {
    let result: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    // @ts-expect-error result is assigned inside withTransaction
    return result;
  } catch (error: any) {
    // Detect standalone mongod error: transactions are only supported on replica sets
    if (
      error?.message?.includes("replica set") ||
      error?.message?.includes("Transaction numbers are only allowed") ||
      error?.code === 20 || // IllegalOperation
      error?.codeName === "IllegalOperation"
    ) {
      throw new TransactionNotSupportedError(
        `MongoDB multi-document transaction unavailable: ${error.message}. To resolve: configure MongoDB with a replica set (e.g. 'rs0') as documented in README.md.`
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
}
