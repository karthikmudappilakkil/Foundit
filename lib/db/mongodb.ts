import mongoose from "mongoose";
import { getEnv } from "@/lib/env";

declare global {
  // eslint-disable-next-line no-var
  var mongooseCache: {
    conn: typeof mongoose | null;
    promise: Promise<typeof mongoose> | null;
    requestId: string | null;
  } | undefined;
}

let cached = global.mongooseCache;

if (!cached) {
  cached = global.mongooseCache = { conn: null, promise: null, requestId: null };
}

/**
 * Returns connection options optimized for serverless edge execution (Cloudflare Workers / Workerd).
 * Sets explicit, fast timeouts to prevent driver commands like _Connection.sendCommand from hanging.
 */
export function getMongooseConnectionOptions(isProduction: boolean): mongoose.ConnectOptions {
  return {
    bufferCommands: false,
    autoIndex: !isProduction, // Disable background index creation in production to prevent hanging _Connection.sendCommand
    maxPoolSize: isProduction ? 2 : 10,
    serverSelectionTimeoutMS: 5000, // 5s timeout instead of 30s default
    connectTimeoutMS: 5000,
    socketTimeoutMS: 10000,
  };
}

/**
 * Attempts to extract the active request ID (e.g. Cloudflare cf-ray or x-request-id)
 * from the Next.js request context if available.
 */
async function getActiveRequestId(): Promise<string | null> {
  try {
    const { headers } = await import("next/headers");
    const h = headers();
    return h.get("cf-ray") || h.get("x-request-id") || null;
  } catch {
    // Outside request context (e.g., build time, migration, test script)
    return null;
  }
}

export async function connectToDatabase(): Promise<typeof mongoose> {
  const env = getEnv();
  const isProduction = env.NODE_ENV === "production";
  const currentRequestId = await getActiveRequestId();

  // In Cloudflare Workers / production edge, TCP sockets cannot be shared across different
  // incoming HTTP requests. If a new request arrives, any connection from a previous request
  // must be disconnected before opening a fresh socket in the current request context.
  // Using close(true) force-terminates dead sockets in ~1ms without hanging on network drains.
  if (isProduction && currentRequestId && cached?.requestId && cached.requestId !== currentRequestId) {
    if (mongoose.connection?.readyState !== 0) {
      try {
        await Promise.race([
          mongoose.connection.close(true),
          new Promise((resolve) => setTimeout(resolve, 500)),
        ]);
      } catch {
        // Disconnect error ignored; will reconnect fresh
      }
    }
    // Reset Mongoose internal force-close state flags so subsequent connect() and model queries succeed
    (mongoose.connection as any).$wasForceClosed = false;
    (mongoose.connection as any)._closeCalled = false;
    (mongoose.connection as any)._destroyCalled = false;

    cached.conn = null;
    cached.promise = null;
    cached.requestId = null;
  }

  // 1. If connection is already established and ready (readyState === 1), reuse immediately
  if (cached?.conn && cached.conn.connection?.readyState === 1) {
    return cached.conn;
  }

  // 2. If a connection attempt is currently in flight (readyState === 2), await existing promise
  if (cached?.promise && (mongoose.connection?.readyState === 2 || cached.conn?.connection?.readyState === 2)) {
    try {
      cached.conn = await cached.promise;
      return cached.conn;
    } catch {
      cached.promise = null;
      cached.conn = null;
    }
  }

  // 3. Initiate fresh connection if disconnected or never connected
  if (!cached?.promise || mongoose.connection?.readyState === 0) {
    (mongoose.connection as any).$wasForceClosed = false;
    (mongoose.connection as any)._closeCalled = false;
    (mongoose.connection as any)._destroyCalled = false;

    const opts = getMongooseConnectionOptions(isProduction);

    cached!.promise = mongoose.connect(env.MONGODB_URI, opts).then((m) => {
      return m;
    });
  }

  try {
    cached!.conn = await cached!.promise;
    cached!.requestId = currentRequestId;
  } catch (error) {
    cached!.promise = null;
    cached!.conn = null;
    cached!.requestId = null;
    throw error;
  }

  return cached!.conn;
}
