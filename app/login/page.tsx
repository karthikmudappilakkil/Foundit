"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Lock,
  Loader2,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  GraduationCap,
  Shield,
  User,
} from "lucide-react";
import { getSafeRedirectUrl } from "@/lib/utils/redirect";

function GoogleIcon() {
  return (
    <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [showDemoSelector, setShowDemoSelector] = useState(false);
  const [demoAuthEnabled, setDemoAuthEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Check if demo authentication is enabled in current environment
    fetch("/api/auth/demo-login")
      .then((res) => res.json())
      .then((data) => setDemoAuthEnabled(Boolean(data.enabled)))
      .catch(() => setDemoAuthEnabled(false));

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const err = params.get("error");
      if (err) {
        if (err === "google_not_configured") {
          setError(
            "Google OAuth is not configured on this server. Please contact the administrator."
          );
        } else if (
          err === "invalid_state" ||
          err === "oauth_state_mismatch" ||
          err === "invalid_oauth_state"
        ) {
          setError(
            "OAuth security validation failed (invalid state/CSRF). Please try signing in again."
          );
        } else if (err === "oauth_session_expired") {
          setError(
            "Your sign-in session expired. Please click Continue with Google to try again."
          );
        } else if (err === "access_denied") {
          setError("Google sign-in was cancelled.");
        } else if (err === "account_conflict") {
          setError(
            "An account with this email is already linked to a different Google identity."
          );
        } else if (err === "account_unlinked") {
          setError(
            "An account with this email already exists without Google login. Automatic linking is disabled for security."
          );
        } else if (err === "token_expired") {
          setError("Your Google authentication token has expired. Please sign in again.");
        } else if (err === "unverified_email") {
          setError(
            "Your Google account email is not verified by Google. Please verify it before signing in."
          );
        } else if (err === "domain_not_allowed") {
          setError(
            "Your email domain is not authorized for campus access. Please sign in with an approved institutional Google account."
          );
        } else {
          setError("Google sign-in could not be completed. Please try again.");
        }
      }
    }
  }, []);

  const demoAccounts = [
    {
      role: "student",
      name: "Sidharth K",
      email: "sidharth.k@college.ac.in",
      detail: "B.Tech CSE · 2nd Year",
      icon: GraduationCap,
      badge: "Student",
    },
    {
      role: "admin",
      name: "Campus Security Admin",
      email: "admin@college.ac.in",
      detail: "Campus Safety & Administration",
      icon: Shield,
      badge: "Admin",
    },
    {
      role: "student",
      name: "Neha P",
      email: "neha.p@college.ac.in",
      detail: "B.Tech ECE · 3rd Year",
      icon: User,
      badge: "Student",
    },
  ];

  const handleGoogleLogin = () => {
    setIsGoogleLoading(true);
    setError(null);
    const params = new URLSearchParams(window.location.search);
    const returnUrl = params.get("returnUrl");
    const target = returnUrl
      ? `/api/auth/google?returnUrl=${encodeURIComponent(returnUrl)}`
      : "/api/auth/google";
    window.location.href = target;
  };

  const handleDemoLogin = async (emailToUse: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailToUse }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Authentication failed");
      }

      const params = new URLSearchParams(window.location.search);
      const safeTarget = getSafeRedirectUrl(params.get("returnUrl"), "/");
      router.push(safeTarget);
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "Failed to log in");
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-zinc-50/50 sm:bg-zinc-100/60 px-4 sm:px-6 py-8 sm:py-12 justify-center items-center text-center">
      {/* Center Gate Card matching CCE Foundit - Minimalist Gate Reference */}
      <div className="w-full max-w-sm sm:max-w-md p-6 sm:p-8 rounded-2xl bg-white sm:border sm:border-zinc-200/80 sm:shadow-card flex flex-col items-center my-auto">
        {/* Minimal Bullseye Icon */}
        <div className="w-12 h-12 rounded-full border border-zinc-200/90 flex items-center justify-center mb-6 bg-white shadow-subtle">
          <div className="w-3.5 h-3.5 rounded-full bg-[#1A1A1A]" />
        </div>

        {/* Identity Headings */}
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1A1A1A]">
          foundit
        </h1>
        <p className="mt-2 text-xs font-bold uppercase tracking-widest text-zinc-600">
          Christ College of Engineering
        </p>
        <p className="mt-1 text-xs sm:text-sm text-zinc-500 font-medium">
          Campus property recovery registry
        </p>

        {/* Error notification if present */}
        {error && (
          <div className="mt-6 w-full p-4 rounded-xl bg-red-50/90 border border-red-200 text-xs sm:text-sm text-red-700 flex items-start gap-2.5 text-left shadow-subtle">
            <AlertCircle className="w-4.5 h-4.5 text-red-600 flex-shrink-0 mt-0.5" />
            <span className="leading-relaxed font-medium">{error}</span>
          </div>
        )}

        {/* Primary Action: Google OAuth Button */}
        <div className="mt-8 w-full">
          <button
            type="button"
            id="google-signin-btn"
            onClick={handleGoogleLogin}
            disabled={isGoogleLoading || isLoading}
            className="w-full flex items-center justify-center gap-3 py-3.5 px-4 rounded-xl border border-zinc-200/90 bg-white hover:bg-zinc-50 hover:border-zinc-300 text-zinc-900 font-bold text-sm sm:text-base shadow-subtle transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900"
          >
            {isGoogleLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-zinc-600" />
            ) : (
              <GoogleIcon />
            )}
            <span>Continue with Google</span>
          </button>
        </div>

        {/* Institutional Realm Notice */}
        <div className="mt-10 flex flex-col items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-zinc-100 text-zinc-700 text-xs font-bold tracking-wider uppercase border border-zinc-200/80">
            <Lock className="w-3.5 h-3.5 text-zinc-600" />
            <span>Institutional Realm</span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-600 max-w-xs leading-relaxed mt-1">
            Authorized access restricted to verified{" "}
            <span className="font-bold text-zinc-800">@cce.edu.in</span> accounts.
          </p>
        </div>

        {/* Safe Local Dev Personas Accordion (Disabled in production) */}
        {demoAuthEnabled && (
          <div className="mt-8 pt-4 border-t border-zinc-100 w-full text-left">
            <button
              type="button"
              id="toggle-demo-accounts-btn"
              onClick={() => setShowDemoSelector(!showDemoSelector)}
              className="flex items-center justify-between w-full text-[11px] text-zinc-400 hover:text-zinc-700 py-1 transition-colors"
            >
              <span>Development test personas</span>
              {showDemoSelector ? (
                <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              )}
            </button>

            {showDemoSelector && (
              <div className="flex flex-col gap-2 mt-2 p-2.5 rounded-xl bg-zinc-50 border border-zinc-200/80">
                {demoAccounts.map((account) => {
                  const Icon = account.icon;
                  return (
                    <button
                      key={account.email}
                      type="button"
                      disabled={isLoading}
                      onClick={() => handleDemoLogin(account.email)}
                      className="flex items-center justify-between p-2 rounded-lg bg-white border border-zinc-200/60 hover:border-zinc-300 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-md bg-zinc-100 flex items-center justify-center text-zinc-700">
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-semibold text-zinc-800">
                            {account.name}
                          </span>
                          <span className="text-[10px] text-zinc-400">
                            {account.email}
                          </span>
                        </div>
                      </div>
                      <span className="text-[10px] text-zinc-500 font-medium">
                        {account.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Accreditation Note */}
      <footer className="w-full text-center text-[11px] text-zinc-400 tracking-wide mt-8">
        Autonomous • IRCCS Affiliated
      </footer>
    </div>
  );
}
