import crypto from "crypto";
import {
  SignJWT,
  jwtVerify,
  createLocalJWKSet,
  decodeProtectedHeader,
  type JSONWebKeySet,
} from "jose";
import { getEnv } from "@/lib/env";

export const OAUTH_FLOW_COOKIE = "foundit_oauth_flow";
export const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";

export interface OAuthFlowPayload {
  state: string;
  codeVerifier: string;
  nonce: string;
  returnUrl: string;
}

export interface GoogleTokenPayload {
  sub: string;
  email: string;
  email_verified: boolean;
  name: string;
  picture?: string;
  nonce?: string;
  iss: string;
  aud: string;
  exp: number;
}

function getSecretKey(): Uint8Array {
  const { SESSION_SECRET } = getEnv();
  return new TextEncoder().encode(SESSION_SECRET);
}

/**
 * Creates cryptographically random PKCE verifier, challenge, state, and nonce.
 */
export function generateOAuthParams() {
  const state = crypto.randomBytes(32).toString("hex");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const nonce = crypto.randomBytes(32).toString("hex");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");

  return { state, codeVerifier, codeChallenge, nonce };
}

/**
 * Signs the OAuth flow state parameters into an HttpOnly cookie to guarantee
 * CSRF protection and tamper-proof storage of the PKCE verifier and nonce.
 */
export async function createOAuthFlowToken(payload: OAuthFlowPayload): Promise<string> {
  const secret = getSecretKey();
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m") // 10 minutes max to complete authentication
    .sign(secret);
}

/**
 * Verifies and decodes the OAuth flow state token from the HttpOnly cookie.
 */
export async function verifyOAuthFlowToken(token: string): Promise<OAuthFlowPayload | null> {
  if (!token) return null;
  try {
    const secret = getSecretKey();
    const { payload } = await jwtVerify(token, secret);
    return {
      state: payload.state as string,
      codeVerifier: payload.codeVerifier as string,
      nonce: payload.nonce as string,
      returnUrl: (payload.returnUrl as string) || "/",
    };
  } catch {
    return null;
  }
}

/**
 * Builds the Google OAuth 2.0 authorization URL with PKCE and nonce.
 */
export function buildGoogleAuthUrl(params: {
  state: string;
  codeChallenge: string;
  nonce: string;
  clientId?: string;
  redirectUri?: string;
}): string {
  const env = getEnv();
  const clientId = params.clientId || env.GOOGLE_CLIENT_ID;
  const redirectUri =
    params.redirectUri || `${env.NEXT_PUBLIC_APP_URL}/api/auth/google/callback`;

  if (!clientId) {
    throw new Error(
      "Google OAuth is not configured. Missing GOOGLE_CLIENT_ID in environment."
    );
  }

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");

  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("nonce", params.nonce);
  url.searchParams.set("prompt", "select_account");
  url.searchParams.set("access_type", "online");

  return url.toString();
}

/**
 * Exchanges the Google authorization code and PKCE verifier for Google tokens.
 */
export async function exchangeGoogleCode(params: {
  code: string;
  codeVerifier: string;
}): Promise<{ id_token: string; access_token: string }> {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, NEXT_PUBLIC_APP_URL } = getEnv();
  const redirectUri = `${NEXT_PUBLIC_APP_URL.replace(/\/+$/, "")}/api/auth/google/callback`;

  const body = new URLSearchParams({
    code: params.code.trim(),
    client_id: GOOGLE_CLIENT_ID.trim(),
    client_secret: GOOGLE_CLIENT_SECRET.trim(),
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
    code_verifier: params.codeVerifier.trim(),
  });

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google token exchange failed (${response.status}): ${errorBody}`);
  }

  return response.json();
}

interface CachedJWKS {
  jwks: JSONWebKeySet;
  expiresAt: number;
}

let cachedGoogleJWKS: CachedJWKS | null = null;

/**
 * Resets the in-memory JWKS cache (primarily for tests).
 */
export function resetGoogleJWKSCache(): void {
  cachedGoogleJWKS = null;
}

/**
 * Parses Cache-Control header max-age in seconds. Defaults to 3600 (1h) if not present.
 */
function parseMaxAge(cacheControlHeader: string | null): number {
  if (!cacheControlHeader) return 3600;
  const match = cacheControlHeader.match(/max-age=(\d+)/i);
  if (!match) return 3600;
  const seconds = parseInt(match[1], 10);
  if (isNaN(seconds) || seconds <= 0) return 3600;
  // Clamp between 5 minutes and 24 hours
  return Math.max(300, Math.min(seconds, 86400));
}

/**
 * Fetches Google's public JWKS using web standard fetch() with timeout.
 * Cloudflare Workers natively supports fetch() and does not implement Node's https.get.
 */
export async function fetchGoogleJWKS(options?: {
  timeoutMs?: number;
  jwksUrl?: string;
  fetchFn?: typeof fetch;
}): Promise<JSONWebKeySet> {
  const timeoutMs = options?.timeoutMs ?? 5000;
  const url = options?.jwksUrl ?? GOOGLE_JWKS_URL;
  const customFetch = options?.fetchFn ?? globalThis.fetch;

  let response: Response;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    response = await customFetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
  } catch (err: any) {
    throw new Error(
      `Failed to fetch Google JWKS: ${
        err?.name === "AbortError" ? "network timeout" : err?.message || String(err)
      }`
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch Google JWKS: HTTP ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as JSONWebKeySet;
  if (!data || !Array.isArray(data.keys) || data.keys.length === 0) {
    throw new Error("Invalid Google JWKS response: missing or empty 'keys' array");
  }

  const maxAgeSeconds = parseMaxAge(response.headers.get("cache-control"));
  cachedGoogleJWKS = {
    jwks: data,
    expiresAt: Date.now() + maxAgeSeconds * 1000,
  };

  return data;
}

/**
 * Retrieves Google's public JWKS, using the cached key set if still valid
 * and if the requested key ID (kid) is present. If the kid is unknown or the
 * cache is expired, triggers a fresh fetch to support key rotation.
 */
export async function getGoogleJWKS(
  kid?: string,
  options?: {
    timeoutMs?: number;
    jwksUrl?: string;
    jwksOverride?: JSONWebKeySet;
    fetchFn?: typeof fetch;
  }
): Promise<JSONWebKeySet> {
  if (options?.jwksOverride) {
    return options.jwksOverride;
  }

  const now = Date.now();
  const isCacheValid = cachedGoogleJWKS !== null && cachedGoogleJWKS.expiresAt > now;
  const hasMatchingKid =
    isCacheValid && (!kid || cachedGoogleJWKS!.jwks.keys.some((k: any) => k.kid === kid));

  if (hasMatchingKid) {
    return cachedGoogleJWKS!.jwks;
  }

  // Cache expired OR key ID not present in cache (key rotation). Fetch fresh JWKS.
  try {
    const fresh = await fetchGoogleJWKS(options);
    return fresh;
  } catch (fetchErr) {
    // If network fetch fails, but we have a cached set containing the kid, fall back to it
    if (cachedGoogleJWKS && kid && cachedGoogleJWKS.jwks.keys.some((k: any) => k.kid === kid)) {
      return cachedGoogleJWKS.jwks;
    }
    throw fetchErr;
  }
}

export interface VerifyIdTokenOptions {
  expectedNonce?: string;
  expectedAudience?: string;
  expectedClientId?: string;
  mockSecretKey?: string; // For deterministic offline testing
  jwksOverride?: JSONWebKeySet; // For deterministic offline testing with JWKS fixtures
  jwksFetchFn?: typeof fetch; // Custom fetch fn for testing or custom timeouts
}

/**
 * Strictly verifies the Google ID token:
 * 1. Signature validity against Google's live JWKS (or mock test secret).
 * 2. Issuer must be 'https://accounts.google.com' or 'accounts.google.com'.
 * 3. Audience must match the configured GOOGLE_CLIENT_ID.
 * 4. Token must not be expired.
 * 5. Email must be marked as verified by Google.
 * 6. Nonce must match the cryptographic nonce in the flow state.
 */
export async function verifyGoogleIdToken(
  idTokenOrOptions: string | ({ idToken: string } & VerifyIdTokenOptions),
  maybeOptions: VerifyIdTokenOptions = {}
): Promise<GoogleTokenPayload> {
  const idToken =
    typeof idTokenOrOptions === "string"
      ? idTokenOrOptions
      : idTokenOrOptions.idToken;
  const options: VerifyIdTokenOptions =
    typeof idTokenOrOptions === "string"
      ? maybeOptions
      : { ...idTokenOrOptions, ...maybeOptions };

  const env = getEnv();
  const expectedAud =
    options.expectedAudience || options.expectedClientId || env.GOOGLE_CLIENT_ID;

  let verifiedPayload: any;

  if (options.mockSecretKey) {
    // Deterministic offline verification for automated tests
    const key = new TextEncoder().encode(options.mockSecretKey);
    const { payload } = await jwtVerify(idToken, key);
    verifiedPayload = payload;
  } else {
    // 1. Decode protected header without verifying yet to inspect algorithm and key ID
    const header = decodeProtectedHeader(idToken);

    // Google ID tokens are strictly signed with RS256
    if (header.alg !== "RS256") {
      throw new Error(`Unsupported ID token algorithm: expected 'RS256', got '${header.alg}'`);
    }

    if (!header.kid) {
      throw new Error("Missing 'kid' (key ID) header in Google ID token");
    }

    // 2. Fetch or retrieve cached Google JWKS (handles key rotation and Cloudflare fetch)
    const jwks = await getGoogleJWKS(header.kid, {
      jwksOverride: options.jwksOverride,
      fetchFn: options.jwksFetchFn,
    });

    const keyExists = jwks.keys.some((k: any) => k.kid === header.kid);
    if (!keyExists) {
      throw new Error(`Google JWKS does not contain matching key for kid: '${header.kid}'`);
    }

    // 3. Cryptographically verify signature using Web Crypto subtle via createLocalJWKSet
    const localJWKS = createLocalJWKSet(jwks);
    const { payload } = await jwtVerify(idToken, localJWKS, {
      algorithms: ["RS256"],
    });
    verifiedPayload = payload;
  }

  // 1. Verify Issuer
  const validIssuers = ["https://accounts.google.com", "accounts.google.com"];
  if (!validIssuers.includes(verifiedPayload.iss)) {
    throw new Error(`Invalid ID token issuer: expected Google, received '${verifiedPayload.iss}'`);
  }

  // 2. Verify Audience
  if (expectedAud && verifiedPayload.aud !== expectedAud) {
    throw new Error(`Invalid ID token audience: expected '${expectedAud}', received '${verifiedPayload.aud}'`);
  }

  // 3. Verify Expiration
  const nowInSeconds = Math.floor(Date.now() / 1000);
  if (verifiedPayload.exp && verifiedPayload.exp < nowInSeconds) {
    throw new Error("Google ID token has expired");
  }

  // 4. Verify Email Verification
  if (!verifiedPayload.email_verified) {
    throw new Error("Google account email is not verified");
  }

  // 5. Verify Nonce
  if (options.expectedNonce && verifiedPayload.nonce !== options.expectedNonce) {
    throw new Error("Invalid OAuth nonce: potential replay or injection attack");
  }

  // 6. Verify Subject exists
  if (!verifiedPayload.sub || typeof verifiedPayload.sub !== "string") {
    throw new Error("Missing subject identifier in Google ID token");
  }

  return {
    sub: verifiedPayload.sub,
    email: (verifiedPayload.email || "").toLowerCase().trim(),
    email_verified: Boolean(verifiedPayload.email_verified),
    name: verifiedPayload.name || verifiedPayload.email?.split("@")[0] || "Student",
    picture: verifiedPayload.picture,
    nonce: verifiedPayload.nonce,
    iss: verifiedPayload.iss,
    aud: verifiedPayload.aud,
    exp: verifiedPayload.exp,
  };
}

/**
 * Checks if a given email is listed in the server-configured administrator allowlist.
 */
export function isConfiguredAdmin(email: string, adminEmailsOverride?: string): boolean {
  const envAdmins = adminEmailsOverride !== undefined ? adminEmailsOverride : getEnv().ADMIN_EMAILS;
  const normalized = email.toLowerCase().trim();
  const admins = envAdmins
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return admins.includes(normalized);
}

/**
 * Official Christ College of Engineering email domain.
 * All ordinary student access requires verified ownership of an address under this domain.
 */
export const COLLEGE_EMAIL_DOMAIN = "cce.edu.in";

/**
 * Validates whether an email strictly belongs to the official CCE college domain (@cce.edu.in).
 * - Trims whitespace and compares domains case-insensitively.
 * - Rejects non-college domains (e.g. gmail.com, yahoo.com, outlook.com).
 * - Rejects deceptive lookalike domains (e.g. student@cce.edu.in.example.com, student@fakecce.edu.in).
 */
export function isCollegeEmail(email: string): boolean {
  if (!email || typeof email !== "string") return false;
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf("@");
  if (atIndex === -1 || atIndex === 0 || atIndex !== trimmed.indexOf("@")) {
    return false; // Must contain exactly one '@' character and a non-empty local-part
  }
  const localPart = trimmed.slice(0, atIndex);
  const domainPart = trimmed.slice(atIndex + 1);
  if (!localPart || !domainPart) return false;
  return domainPart === COLLEGE_EMAIL_DOMAIN;
}

/**
 * Evaluates whether an authenticated Google user is authorized to sign into Foundit:
 * 1. Configured administrators in ADMIN_EMAILS are always allowed, preserving existing admin accounts.
 * 2. All other users must possess a verified official college email address (@cce.edu.in).
 */
export function isAllowedForLogin(email: string, adminEmailsOverride?: string): boolean {
  if (isConfiguredAdmin(email, adminEmailsOverride)) {
    return true; // Configured administrators are always authorized
  }
  return isCollegeEmail(email);
}

/**
 * Evaluates whether an email belongs to an allowed institutional email domain.
 * If custom allowedDomainsOverride is provided, checks that list.
 * Otherwise, enforces the college email domain restriction (@cce.edu.in) alongside admin allowlisting.
 */
export function isAllowedEmailDomain(email: string, allowedDomainsOverride?: string): boolean {
  if (allowedDomainsOverride !== undefined) {
    if (!allowedDomainsOverride.trim()) {
      return true; // Explicitly empty override permits all (for specific test assertions)
    }
    const emailDomain = email.toLowerCase().trim().split("@")[1];
    if (!emailDomain) return false;
    const allowed = allowedDomainsOverride
      .split(",")
      .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
      .filter(Boolean);
    return allowed.length === 0 || allowed.includes(emailDomain);
  }
  return isAllowedForLogin(email);
}

