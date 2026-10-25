import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSafeRedirectUrl } from "@/lib/utils/redirect";
import { getEnv } from "@/lib/env";
import {
  generateOAuthParams,
  createOAuthFlowToken,
  buildGoogleAuthUrl,
  OAUTH_FLOW_COOKIE,
} from "@/lib/auth/google";

export async function GET(req: NextRequest) {
  try {
    const env = getEnv();

    if (!env.GOOGLE_CLIENT_ID) {
      return NextResponse.redirect(
        new URL("/login?error=google_not_configured", req.url)
      );
    }

    const { searchParams } = new URL(req.url);
    const returnUrl = getSafeRedirectUrl(searchParams.get("returnUrl"), "/");

    // 1. Generate cryptographic state, PKCE verifier/challenge, and nonce
    const { state, codeVerifier, codeChallenge, nonce } = generateOAuthParams();

    // 2. Pack and cryptographically sign the flow state into a 10-minute HttpOnly cookie
    const flowToken = await createOAuthFlowToken({
      state,
      codeVerifier,
      nonce,
      returnUrl,
    });

    // 3. Build Google OAuth consent URL with PKCE
    const authUrl = buildGoogleAuthUrl({
      state,
      codeChallenge,
      nonce,
    });

    const isProduction = env.NODE_ENV === "production";
    const response = NextResponse.redirect(authUrl);

    // 4. Set secure HttpOnly cookie for CSRF and PKCE verification on callback
    response.cookies.set(OAUTH_FLOW_COOKIE, flowToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      path: "/",
      maxAge: 600, // 10 minutes
    });

    return response;
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to initiate Google sign in" },
      { status: 500 }
    );
  }
}
