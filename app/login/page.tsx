"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Shield,
  User,
  GraduationCap,
  ArrowRight,
  Loader2,
  Info,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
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
  const [selectedEmail, setSelectedEmail] = useState("sidharth.k@college.ac.in");
  const [customEmail, setCustomEmail] = useState("");
  const [useCustom, setUseCustom] = useState(false);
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
      badge: "Student (Reference)",
    },
    {
      role: "admin",
      name: "Campus Security Admin",
      email: "admin@college.ac.in",
      detail: "Campus Safety & Administration",
      icon: Shield,
      badge: "Authorized Admin",
    },
    {
      role: "student",
      name: "Neha P",
      email: "neha.p@college.ac.in",
      detail: "B.Tech ECE · 3rd Year",
      icon: User,
      badge: "Student Claimant",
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

      // Successful server-side authentication: validate returnUrl against open-redirect attacks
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
    <div className="flex flex-col min-h-screen bg-white px-5 py-6 justify-between pb-8">
      {/* Brand & Slogan Section matching Screen 1 */}
      <div className="flex flex-col items-center text-center mt-4">
        <div className="w-16 h-16 rounded-full bg-foundit-blue flex items-center justify-center text-white mb-3 shadow-float">
          <Sparkles className="w-8 h-8" />
        </div>

        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Foundit
        </h1>

        <div className="mt-2 text-xs text-slate-500 font-normal leading-relaxed">
          <p>Lost something? Found something?</p>
          <p className="font-semibold text-slate-700">Let&apos;s get it back.</p>
        </div>
      </div>

      {/* Main Authentication Card */}
      <div className="my-6 flex flex-col gap-4 max-w-sm mx-auto w-full">
        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {/* Primary Action: Google OAuth */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            id="google-signin-btn"
            onClick={handleGoogleLogin}
            disabled={isGoogleLoading || isLoading}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm shadow-subtle transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue"
          >
            {isGoogleLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-slate-600" />
            ) : (
              <GoogleIcon />
            )}
            <span>Continue with Google</span>
          </button>
          <p className="text-[11px] text-slate-400 text-center">
            Sign in with your personal or student Gmail account
          </p>
        </div>

        {/* Evaluation Personas Drawer / Accordion */}
        {demoAuthEnabled && (
          <div className="pt-2 border-t border-slate-100 flex flex-col gap-3">
            <button
              type="button"
              id="toggle-demo-accounts-btn"
              onClick={() => setShowDemoSelector(!showDemoSelector)}
              className="flex items-center justify-between text-xs text-slate-500 hover:text-slate-800 py-1 transition-colors"
            >
              <span className="font-medium">
                {showDemoSelector
                  ? "Hide evaluation personas"
                  : "Or continue with local evaluation personas..."}
              </span>
              {showDemoSelector ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {showDemoSelector && (
              <div className="flex flex-col gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-100 animate-fadeIn">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    Local Test Personas
                  </span>
                  <span className="text-[10px] text-slate-400">Server Enforced</span>
                </div>

                <div className="flex flex-col gap-1.5">
                  {demoAccounts.map((account) => {
                    const Icon = account.icon;
                    const isSelected = !useCustom && selectedEmail === account.email;

                    return (
                      <button
                        key={account.email}
                        type="button"
                        id={`login-btn-${account.email.split("@")[0].replace(".", "-")}`}
                        onClick={() => {
                          setUseCustom(false);
                          setSelectedEmail(account.email);
                          handleDemoLogin(account.email);
                        }}
                        disabled={isLoading || isGoogleLoading}
                        className={`flex items-center justify-between p-2.5 rounded-xl border text-left transition-all ${
                          isSelected
                            ? "border-foundit-blue bg-white shadow-subtle ring-1 ring-foundit-blue/20"
                            : "border-slate-200/80 bg-white/70 hover:bg-white"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${
                              account.role === "admin"
                                ? "bg-slate-900 text-white"
                                : "bg-blue-100 text-foundit-blue"
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="font-semibold text-xs text-slate-900 truncate">
                              {account.name}
                            </span>
                            <span className="text-[10px] text-slate-500 truncate">
                              {account.email}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`text-[9px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0 ${
                            account.role === "admin"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {account.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom email option */}
                <div className="pt-1">
                  {useCustom ? (
                    <div className="flex flex-col gap-2">
                      <Input
                        label="Custom College Email"
                        placeholder="name@college.ac.in"
                        type="email"
                        value={customEmail}
                        onChange={(e) => setCustomEmail(e.target.value)}
                      />
                      <div className="flex items-center gap-2">
                        <Button
                          variant="primary"
                          size="sm"
                          fullWidth
                          isLoading={isLoading}
                          onClick={() => handleDemoLogin(customEmail)}
                        >
                          Sign In as Custom User
                        </Button>
                        <button
                          type="button"
                          onClick={() => setUseCustom(false)}
                          className="text-[10px] text-slate-500 hover:text-slate-800 underline"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setUseCustom(true)}
                      className="text-[11px] text-foundit-blue hover:underline text-left font-medium"
                    >
                      Or enter another seeded test email...
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Security Disclaimer Section */}
      <div className="flex flex-col gap-3 max-w-sm mx-auto w-full">
        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-500 leading-tight">
          <Info className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 mt-0.5" />
          <span>
            <strong>Secure Session Architecture:</strong> Sessions are cryptographically signed with jose and stored in HttpOnly, SameSite cookies. Student roles cannot be escalated from the client.
          </span>
        </div>
      </div>
    </div>
  );
}
