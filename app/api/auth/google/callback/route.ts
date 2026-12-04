import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { User, UserRole } from "@/models/User";
import { setSessionCookie } from "@/lib/auth/session";
import { computeInitials } from "@/lib/utils/format";
import { getSafeRedirectUrl } from "@/lib/utils/redirect";
import { getEnv } from "@/lib/env";
import {
  OAUTH_FLOW_COOKIE,
  verifyOAuthFlowToken,
  exchangeGoogleCode,
  verifyGoogleIdToken,
  isConfiguredAdmin,
  isCollegeEmail,
  isAllowedForLogin,
  isAllowedEmailDomain,
  GoogleTokenPayload,
} from "@/lib/auth/google";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");
  const errorDescription = searchParams.get("error_description");

  const env = getEnv();
  const isProduction = env.NODE_ENV === "production";

  // Helper to clear oauth flow cookie on response
  const clearFlowCookie = (response: NextResponse) => {
    response.cookies.set(OAUTH_FLOW_COOKIE, "", {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return response;
  };

  // 1. Handle user cancellation or error from Google OAuth dialog
  if (error) {
    const target =
      error === "access_denied"
        ? "/login?error=access_denied"
        : `/login?error=${encodeURIComponent(errorDescription || error)}`;
    return clearFlowCookie(NextResponse.redirect(new URL(target, req.url)));
  }

  // 2. Validate presence of code and state
  if (!code || !state) {
    const target = "/login?error=missing_oauth_parameters";
    return clearFlowCookie(NextResponse.redirect(new URL(target, req.url)));
  }

  // 3. Read and cryptographically verify the OAuth flow state cookie
  const flowCookie = req.cookies.get(OAUTH_FLOW_COOKIE)?.value;
  if (!flowCookie) {
    const target = "/login?error=oauth_session_expired";
    return clearFlowCookie(NextResponse.redirect(new URL(target, req.url)));
  }

  const flowPayload = await verifyOAuthFlowToken(flowCookie);
  if (!flowPayload) {
    const target = "/login?error=invalid_oauth_state";
    return clearFlowCookie(NextResponse.redirect(new URL(target, req.url)));
  }

  // 4. State validation: strict CSRF check
  if (flowPayload.state !== state) {
    const target = "/login?error=oauth_state_mismatch";
    return clearFlowCookie(NextResponse.redirect(new URL(target, req.url)));
  }

  type OAuthCallbackStage =
    | "token_exchange"
    | "id_token_verification"
    | "domain_validation"
    | "database_connect"
    | "user_lookup"
    | "user_provisioning"
    | "user_update"
    | "session_creation"
    | "redirect_dispatch";

  let currentStage: OAuthCallbackStage = "token_exchange";

  try {
    let tokenPayload: GoogleTokenPayload;

    // 5. Code exchange & ID token verification
    // Support testing mode with mock token if configured in headers or query
    const mockToken = req.headers.get("x-mock-google-id-token");
    if (mockToken && env.NODE_ENV !== "production") {
      currentStage = "id_token_verification";
      tokenPayload = await verifyGoogleIdToken(mockToken, {
        expectedNonce: flowPayload.nonce,
        mockSecretKey: env.SESSION_SECRET,
      });
    } else {
      currentStage = "token_exchange";
      const tokens = await exchangeGoogleCode({
        code,
        codeVerifier: flowPayload.codeVerifier,
      });

      currentStage = "id_token_verification";
      tokenPayload = await verifyGoogleIdToken(tokens.id_token, {
        expectedNonce: flowPayload.nonce,
      });
    }

    // 5.5 Institutional College Email Restriction (@cce.edu.in) & Admin Allowlist Guard
    // Server-side policy: Only verified @cce.edu.in college email addresses and server-configured
    // administrators are authorized. All personal Gmail, Yahoo, Outlook and other domains are rejected.
    currentStage = "domain_validation";
    if (!isAllowedForLogin(tokenPayload.email)) {
      const target = "/login?error=domain_not_allowed";
      return clearFlowCookie(NextResponse.redirect(new URL(target, req.url)));
    }

    // 6. Database User Resolution & Safe Identity Mapping
    currentStage = "database_connect";
    await connectToDatabase();

    // Primary lookup by stable, immutable Google subject ID ('sub')
    currentStage = "user_lookup";
    let user = await User.findOne({ googleId: tokenPayload.sub }).maxTimeMS(4000);

    if (!user) {
      // Check if an existing account exists with the same email
      const existingByEmail = await User.findOne({ email: tokenPayload.email }).maxTimeMS(4000);

      if (existingByEmail) {
        // Prevent Account Takeover:
        // Do NOT automatically link accounts based only on matching email addresses.
        if (existingByEmail.googleId && existingByEmail.googleId !== tokenPayload.sub) {
          const target = "/login?error=account_conflict";
          return clearFlowCookie(NextResponse.redirect(new URL(target, req.url)));
        }

        // Only link existing unlinked accounts if the user is a server-configured admin
        if (!existingByEmail.googleId && isConfiguredAdmin(tokenPayload.email)) {
          currentStage = "user_update";
          existingByEmail.googleId = tokenPayload.sub;
          existingByEmail.authProvider = "google";
          existingByEmail.role = "admin";
          await existingByEmail.save();
          user = existingByEmail;
        } else {
          // Reject email-only takeover for ordinary accounts
          const target = "/login?error=account_unlinked";
          return clearFlowCookie(NextResponse.redirect(new URL(target, req.url)));
        }
      } else {
        // 7. Create new Google user account:
        // By default, role is strictly 'student'. Only emails in ADMIN_EMAILS become 'admin'.
        currentStage = "user_provisioning";
        const role: UserRole = isConfiguredAdmin(tokenPayload.email)
          ? "admin"
          : "student";

        const initials = computeInitials(tokenPayload.name);
        // Verified @cce.edu.in ownership satisfies student enrollment eligibility without physical ID checks
        const isVerifiedCollegeStudent = role === "student" && isCollegeEmail(tokenPayload.email);

        try {
          user = await User.create({
            googleId: tokenPayload.sub,
            email: tokenPayload.email,
            name: tokenPayload.name,
            role,
            department: "General",
            year: role === "admin" ? "Staff" : "1st Year",
            avatarInitials: initials,
            authProvider: "google",
            isProfileComplete: role === "admin", // Students complete name/dept/year on profile
            enrollmentStatus: isVerifiedCollegeStudent || role === "admin" ? "in_person_verified" : "unverified",
          });
        } catch (createErr: any) {
          if (createErr?.code === 11000) {
            // Concurrent callback resolution: retrieve user created by simultaneous request
            user = await User.findOne({ googleId: tokenPayload.sub }).maxTimeMS(4000);
            if (!user) {
              throw createErr;
            }
          } else {
            throw createErr;
          }
        }
      }
    } else {
      // Existing Google user returning:
      // Enforce role consistency: if email was added to ADMIN_EMAILS, update to admin; otherwise preserve DB role
      let needsSave = false;
      if (isConfiguredAdmin(user.email) && user.role !== "admin") {
        user.role = "admin";
        needsSave = true;
      }
      // If a student account has an official college email, ensure enrollmentStatus reflects verified
      if (user.role === "student" && user.enrollmentStatus !== "in_person_verified" && isCollegeEmail(user.email)) {
        user.enrollmentStatus = "in_person_verified";
        needsSave = true;
      }
      if (needsSave) {
        currentStage = "user_update";
        await user.save();
      }
    }

    // 8. Redirect destination:
    // If student has not completed campus onboarding, direct to profile with onboarding banner
    currentStage = "redirect_dispatch";
    let destination = getSafeRedirectUrl(flowPayload.returnUrl, "/");
    if (!user.isProfileComplete && user.role === "student") {
      destination = "/profile?onboarding=true";
    }

    const response = NextResponse.redirect(new URL(destination, req.url));

    // 9. Issue server-signed HttpOnly application session cookie attached directly to redirect response
    currentStage = "session_creation";
    await setSessionCookie(
      {
        userId: user._id.toString(),
        role: user.role,
        email: user.email,
      },
      response
    );

    return clearFlowCookie(response);
  } catch (err: any) {
    let errorCode = "auth_failed";
    if (err?.message?.includes("expired")) {
      errorCode = "token_expired";
    } else if (err?.message?.includes("not verified")) {
      errorCode = "unverified_email";
    } else if (err?.message?.includes("nonce")) {
      errorCode = "invalid_state";
    }

    // Minimal sanitized server-side diagnostic logging:
    // Strictly redacts any tokens, credentials, state secrets, codes, or cookies.
    const safeErrorName = err?.name || "Error";
    const rawMsg = typeof err?.message === "string" ? err.message : String(err || "Unknown error");
    const safeMessage = rawMsg
      .replace(/mongodb(\+srv)?:\/\/[^\s@]+@/gi, "mongodb://[REDACTED_CREDENTIALS]@")
      .replace(/(client_secret|code|code_verifier|access_token|id_token|state|nonce)=[^&\s]+/gi, "$1=[REDACTED]")
      .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[REDACTED_JWT]");

    console.error(
      `[Google OAuth Callback] Failure at stage "${currentStage}" (code: ${errorCode}): ${safeErrorName}: ${safeMessage}`
    );

    const target = `/login?error=${errorCode}`;
    return clearFlowCookie(NextResponse.redirect(new URL(target, req.url)));
  }
}
