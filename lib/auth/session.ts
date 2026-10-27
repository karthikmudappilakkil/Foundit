import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getEnv } from "@/lib/env";
import { UserRole } from "@/models/User";

export const COOKIE_NAME = "foundit_session";

export interface SessionPayload {
  userId: string;
  role: UserRole;
  email: string;
}

function getSecretKey(): Uint8Array {
  const { SESSION_SECRET } = getEnv();
  return new TextEncoder().encode(SESSION_SECRET);
}

/**
 * Creates and signs a server-side JWT session token
 */
export async function createSessionToken(payload: SessionPayload): Promise<string> {
  const secret = getSecretKey();
  return new SignJWT({
    userId: payload.userId,
    role: payload.role,
    email: payload.email,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);
}

/**
 * Sets the signed session token as an HttpOnly, secure cookie on both
 * next/headers cookies() and the optional NextResponse instance (for redirect / edge route handlers).
 */
export async function setSessionCookie(
  payload: SessionPayload,
  response?: any
): Promise<string> {
  const token = await createSessionToken(payload);
  const isProduction = process.env.NODE_ENV === "production";
  const cookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 7 * 24 * 60 * 60, // 7 days
  };

  try {
    const cookieStore = cookies();
    cookieStore.set(COOKIE_NAME, token, cookieOptions);
  } catch {
    // Outside server action / request context
  }

  if (response?.cookies?.set) {
    response.cookies.set(COOKIE_NAME, token, cookieOptions);
  }

  return token;
}

/**
 * Verifies a signed session token
 */
export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const secret = getSecretKey();
    const { payload } = await jwtVerify(token, secret);
    return {
      userId: payload.userId as string,
      role: payload.role as UserRole,
      email: payload.email as string,
    };
  } catch {
    return null;
  }
}

/**
 * Reads and verifies the current session from the HttpOnly cookie
 */
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  return verifySessionToken(token);
}

/**
 * Clears the session cookie safely across all environments and attached NextResponse
 */
export async function clearSessionCookie(response?: any): Promise<void> {
  const isProduction = process.env.NODE_ENV === "production";
  const clearOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  };

  try {
    const cookieStore = cookies();
    cookieStore.set(COOKIE_NAME, "", clearOptions);
    cookieStore.delete(COOKIE_NAME);
  } catch {
    // Outside server action / request context
  }

  if (response?.cookies?.set) {
    response.cookies.set(COOKIE_NAME, "", clearOptions);
  }
}
