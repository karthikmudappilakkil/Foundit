import crypto from "crypto";
import { SignJWT, jwtVerify, createRemoteJWKSet } from "jose";
import { getEnv } from "@/lib/env";

export const OAUTH_FLOW_COOKIE = "foundit_oauth_flow";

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
  const redirectUri = `${NEXT_PUBLIC_APP_URL}/api/auth/google/callback`;

  const body = new URLSearchParams({
    code: params.code,
    client_id: GOOGLE_CLIENT_ID,
    client_secret: GOOGLE_CLIENT_SECRET,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
    code_verifier: params.codeVerifier,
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

// Remote Google JWKS cache for production token verification
const googleJWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);

export interface VerifyIdTokenOptions {
  expectedNonce?: string;
  expectedAudience?: string;
  expectedClientId?: string;
  mockSecretKey?: string; // For deterministic offline testing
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
    // Production RS256 signature verification against Google's public certs
    const { payload } = await jwtVerify(idToken, googleJWKS);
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
 * Evaluates whether an email belongs to an allowed institutional email domain.
 * If allowedDomains is empty or unset, all valid email domains are permitted (initial open policy).
 * Multiple domains can be comma-separated (e.g., 'college.ac.in, alumni.college.ac.in').
 * NOTE: Per campus security policy, email domain matching does NOT substitute for physical ID verification.
 */
export function isAllowedEmailDomain(email: string, allowedDomainsOverride?: string): boolean {
  const rawAllowed =
    allowedDomainsOverride !== undefined
      ? allowedDomainsOverride
      : getEnv().ALLOWED_EMAIL_DOMAINS;
  if (!rawAllowed || !rawAllowed.trim()) {
    return true; // No restriction configured; permit all valid Google domains
  }
  const emailDomain = email.toLowerCase().trim().split("@")[1];
  if (!emailDomain) return false;
  const allowed = rawAllowed
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
  return allowed.length === 0 || allowed.includes(emailDomain);
}

