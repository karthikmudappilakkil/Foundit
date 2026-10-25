"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { BottomNav } from "@/components/navigation/BottomNav";
import { Button } from "@/components/ui/Button";
import {
  ClipboardList,
  Bell,
  HelpCircle,
  ShieldCheck,
  LogOut,
  ChevronRight,
  Shield,
  GraduationCap,
  UserCheck,
  Check,
  X,
  Loader2,
  Clock,
  MapPin,
  Lock,
  EyeOff,
  Database,
  ArrowRight,
  Edit3,
  Info,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

export interface UserProfileData {
  id: string;
  name: string;
  email: string;
  role: "student" | "admin";
  googleId?: string;
  studentId?: string;
  isProfileComplete?: boolean;
  enrollmentStatus?: "unverified" | "in_person_verified";
  authProvider?: "google" | "demo";
  department?: string;
  year?: string;
  avatarInitials: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfileData | null>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSwitching, setIsSwitching] = useState<string | null>(null);
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState<boolean>(false);
  const [showEditModal, setShowEditModal] = useState<boolean>(false);
  const [editName, setEditName] = useState<string>("");
  const [editDept, setEditDept] = useState<string>("");
  const [editYear, setEditYear] = useState<string>("");
  const [editStudentId, setEditStudentId] = useState<string>("");
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSuccess, setEditSuccess] = useState<boolean>(false);
  const [isOnboarding, setIsOnboarding] = useState<boolean>(false);
  const [demoAuthEnabled, setDemoAuthEnabled] = useState<boolean>(false);

  // Approved evaluation identities matching lib/auth/demo-auth.ts
  const demoAccounts = [
    {
      name: "Sidharth K",
      email: "sidharth.k@college.ac.in",
      role: "student",
      detail: "B.Tech CSE · 2nd Year",
      badge: "Student (Reference)",
      icon: GraduationCap,
    },
    {
      name: "Campus Security Admin",
      email: "admin@college.ac.in",
      role: "admin",
      detail: "Campus Safety & Administration",
      badge: "Authorized Admin",
      icon: Shield,
    },
    {
      name: "Neha P",
      email: "neha.p@college.ac.in",
      role: "student",
      detail: "B.Tech ECE · 3rd Year",
      badge: "Student Claimant",
      icon: UserCheck,
    },
    {
      name: "Arun M",
      email: "arun.m@college.ac.in",
      role: "student",
      detail: "B.Tech Mechanical · 1st Year",
      badge: "Student Claimant",
      icon: UserCheck,
    },
  ];

  const fetchSessionAndData = async () => {
    setIsLoading(true);
    try {
      const [meRes, notifRes, demoRes] = await Promise.all([
        fetch("/api/auth/me"),
        fetch("/api/notifications"),
        fetch("/api/auth/demo-login"),
      ]);

      if (meRes.ok) {
        const meData = await meRes.json();
        setUser(meData.user || null);
      }

      if (notifRes.ok) {
        const notifData = await notifRes.json();
        setUnreadCount(notifData.unreadCount || 0);
      }

      if (demoRes.ok) {
        const demoData = await demoRes.json();
        setDemoAuthEnabled(Boolean(demoData.enabled));
      }
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSessionAndData();
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("onboarding") === "true") {
        setIsOnboarding(true);
      }
    }
  }, []);

  const handleSwitchAccount = async (targetEmail: string) => {
    if (user?.email === targetEmail) return;

    setIsSwitching(targetEmail);
    try {
      const res = await fetch("/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });

      if (res.ok) {
        await fetchSessionAndData();
        router.refresh();
      }
    } catch (err) {
      console.error("Failed to switch account:", err);
    } finally {
      setIsSwitching(null);
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch (err) {
      console.error("Failed to sign out:", err);
    }
  };

  const openEditModal = () => {
    if (!user) return;
    setEditName(user.name);
    setEditDept(user.department || "");
    setEditYear(user.year || "");
    setEditStudentId(user.studentId || "");
    setEditError(null);
    setEditSuccess(false);
    setShowEditModal(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      setEditError("Name is required");
      return;
    }
    setIsSavingProfile(true);
    setEditError(null);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          department: editDept.trim() || undefined,
          year: editYear.trim() || undefined,
          studentId: editStudentId.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || "Failed to update profile");
        return;
      }
      setUser(data.user);
      setIsOnboarding(false);
      setEditSuccess(true);
      setTimeout(() => {
        setShowEditModal(false);
        setEditSuccess(false);
      }, 800);
    } catch (err: any) {
      setEditError(err.message || "Network error updating profile");
    } finally {
      setIsSavingProfile(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <TopAppBar
        title="Profile"
        variant="title"
        unreadNotificationsCount={unreadCount}
      />

      <main className="px-4 py-4 flex flex-col gap-5 flex-1">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-foundit-blue" />
            <span className="text-xs">Loading profile details...</span>
          </div>
        ) : !user ? (
          /* Unauthenticated State */
          <div className="flex flex-col items-center justify-center py-10 px-6 text-center gap-4 rounded-2xl bg-slate-50 border border-slate-100">
            <div className="w-14 h-14 rounded-full bg-blue-100 text-foundit-blue flex items-center justify-center">
              <GraduationCap className="w-7 h-7" />
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-bold text-slate-900 text-base">
                Sign in to Foundit
              </span>
              <p className="text-xs text-slate-500 max-w-xs">
                Log in to track your lost reports, view your ownership claims, and receive status notifications.
              </p>
            </div>
            <Link href="/login" className="w-full max-w-xs">
              <Button variant="primary" fullWidth size="md">
                Sign In
              </Button>
            </Link>
          </div>
        ) : (
          /* Live Authenticated User Card matching Screen 9 */
          <div className="flex flex-col gap-3">
            {user.role === "student" && (!user.isProfileComplete || isOnboarding) && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col gap-2.5">
                <div className="flex items-start gap-2.5">
                  <Info className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="flex flex-col gap-1">
                    <strong className="text-xs font-bold text-amber-900">
                      Complete Your Student Profile
                    </strong>
                    <p className="text-[11px] text-amber-800 leading-relaxed">
                      Your Google account is authenticated ({user.email}). Please provide your department, academic year, and college roll number before reporting lost items or filing ownership claims.
                    </p>
                    <p className="text-[10px] text-amber-700/80 leading-relaxed">
                      <em>Note:</em> Entering a roll number helps campus staff identify your submissions, but does not automatically certify college enrollment. Physical college ID cards are verified in person at Room 102 during item handover.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end pt-1">
                  <Button
                    variant="primary"
                    size="sm"
                    id="complete-profile-banner-btn"
                    onClick={openEditModal}
                  >
                    Complete Profile Now
                  </Button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100 shadow-subtle">
              <div className="w-14 h-14 rounded-full bg-foundit-blue text-white font-bold text-lg flex items-center justify-center flex-shrink-0 shadow-float">
                {user.avatarInitials}
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 text-base truncate">
                    {user.name}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      id="edit-profile-btn"
                      onClick={openEditModal}
                      className="p-1 rounded-md text-slate-400 hover:text-foundit-blue hover:bg-slate-200/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue"
                      aria-label="Edit Profile Details"
                      title="Edit Profile Details"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0 ${
                        user.role === "admin"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-blue-100 text-foundit-blue"
                      }`}
                    >
                      {user.role === "admin" ? "Campus Admin" : "Student"}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-xs text-slate-500 truncate">
                    {user.email}
                  </span>
                  {user.authProvider === "google" && (
                    <span className="text-[9px] bg-slate-200/90 text-slate-700 px-1.5 py-0.2 rounded font-medium">
                      Google
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-400 mt-0.5">
                  {user.department || "Department not set"} {user.year ? `· ${user.year}` : ""}
                </span>
                {user.role === "student" && (
                  <div className="flex flex-col gap-0.5 mt-1 pt-1 border-t border-slate-200/60">
                    <span className="text-[11px] font-mono text-slate-600">
                      Roll No: {user.studentId || "Not set"}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500">
                      {user.enrollmentStatus === "in_person_verified" ? (
                        <span className="text-emerald-700 font-semibold">
                          ✓ Physical College ID Verified (Room 102)
                        </span>
                      ) : (
                        <span className="text-amber-700 font-semibold">
                          ⚠ Physical ID Check Pending (Room 102)
                        </span>
                      )}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Student Privilege & Enrollment Verification Card */}
            {user.role === "student" && (
              <div
                className={`p-4 rounded-2xl border flex flex-col gap-3 ${
                  user.enrollmentStatus === "in_person_verified"
                    ? "bg-emerald-50/70 border-emerald-200"
                    : "bg-amber-50/80 border-amber-200"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {user.enrollmentStatus === "in_person_verified" ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  )}
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <strong
                        className={`text-xs font-bold ${
                          user.enrollmentStatus === "in_person_verified"
                            ? "text-emerald-950"
                            : "text-amber-950"
                        }`}
                      >
                        {user.enrollmentStatus === "in_person_verified"
                          ? "Verified Student Privileges Active"
                          : "Physical College ID Verification Required"}
                      </strong>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          user.enrollmentStatus === "in_person_verified"
                            ? "bg-emerald-200 text-emerald-800"
                            : "bg-amber-200 text-amber-900"
                        }`}
                      >
                        {user.enrollmentStatus === "in_person_verified"
                          ? "Verified"
                          : "Pending ID Check"}
                      </span>
                    </div>

                    {user.enrollmentStatus === "in_person_verified" ? (
                      <p className="text-[11px] text-emerald-800 leading-relaxed">
                        Your college student enrollment is verified. You have full access to report lost items, hand over found property, and submit ownership claims.
                        {user.verifiedAt && (
                          <span className="block text-[10px] text-emerald-700 mt-1">
                            Verified on {new Date(user.verifiedAt).toLocaleDateString()} at Room 102.
                          </span>
                        )}
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2 mt-1">
                        <p className="text-[11px] text-amber-900 leading-relaxed">
                          To protect students against false claims and unauthorized submissions, Foundit requires physical college ID verification before unlocking reporting and claiming.
                        </p>

                        <div className="p-2.5 rounded-xl bg-white/80 border border-amber-200/80 flex items-start gap-2 text-xs">
                          <MapPin className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
                          <div className="flex flex-col">
                            <span className="font-semibold text-amber-950 text-[11px]">
                              Where to Verify Physical ID:
                            </span>
                            <span className="text-[11px] text-amber-800 font-medium">
                              Lost &amp; Found Office · Room 102 (Admin Block, Ground Floor)
                            </span>
                            <span className="text-[10px] text-amber-700/90 mt-0.5">
                              Present your plastic college ID card to administration staff for a quick 30-second in-person verification.
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Privilege Matrix Breakdown */}
                    <div className="mt-2 pt-2 border-t border-slate-200/40 grid grid-cols-2 gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <Check className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                        <span>Browse Catalog: <strong>Active</strong></span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-700">
                        {user.enrollmentStatus === "in_person_verified" ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-amber-700 flex-shrink-0" />
                        )}
                        <span>Report Lost: <strong>{user.enrollmentStatus === "in_person_verified" ? "Active" : "Locked"}</strong></span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-700">
                        {user.enrollmentStatus === "in_person_verified" ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-amber-700 flex-shrink-0" />
                        )}
                        <span>Report Found: <strong>{user.enrollmentStatus === "in_person_verified" ? "Active" : "Locked"}</strong></span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-700">
                        {user.enrollmentStatus === "in_person_verified" ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-amber-700 flex-shrink-0" />
                        )}
                        <span>Submit Claims: <strong>{user.enrollmentStatus === "in_person_verified" ? "Active" : "Locked"}</strong></span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Menu Navigation Items matching Screen 9 */}
        <div className="flex flex-col divide-y divide-slate-100 rounded-2xl border border-slate-100 px-3 bg-white">
          {user && (
            <button
              type="button"
              id="profile-nav-edit"
              onClick={openEditModal}
              className="flex items-center justify-between py-3.5 group text-slate-800 hover:text-foundit-blue transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue rounded-lg text-left"
            >
              <div className="flex items-center gap-3">
                <Edit3 className="w-5 h-5 text-slate-500 group-hover:text-foundit-blue transition-colors" />
                <div className="flex flex-col">
                  <span className="text-sm font-medium">Edit Profile</span>
                  <span className="text-[11px] text-slate-500">
                    Update your name, department, or academic year
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-foundit-blue transition-colors" />
            </button>
          )}

          {user?.role === "admin" && (
            <Link
              href="/admin"
              id="profile-nav-admin"
              className="flex items-center justify-between py-3.5 group text-slate-800 hover:text-foundit-blue transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue rounded-lg"
            >
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-amber-600 group-hover:text-amber-700 transition-colors" />
                <div className="flex flex-col">
                  <span className="text-sm font-semibold text-slate-900">
                    Admin Console
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Review pending claims &amp; campus inventory
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  Admin
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-foundit-blue transition-colors" />
              </div>
            </Link>
          )}

          <Link
            href="/activity"
            id="profile-nav-activity"
            className="flex items-center justify-between py-3.5 group text-slate-800 hover:text-foundit-blue transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue rounded-lg"
          >
            <div className="flex items-center gap-3">
              <ClipboardList className="w-5 h-5 text-slate-500 group-hover:text-foundit-blue transition-colors" />
              <span className="text-sm font-medium">My Activity</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-foundit-blue transition-colors" />
          </Link>

          <Link
            href="/activity?tab=notifications"
            id="profile-nav-notifications"
            className="flex items-center justify-between py-3.5 group text-slate-800 hover:text-foundit-blue transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue rounded-lg"
          >
            <div className="flex items-center gap-3">
              <Bell className="w-5 h-5 text-slate-500 group-hover:text-foundit-blue transition-colors" />
              <span className="text-sm font-medium">Notifications</span>
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-foundit-blue text-white text-[11px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-foundit-blue transition-colors" />
            </div>
          </Link>

          <button
            type="button"
            id="profile-btn-help"
            onClick={() => setShowHelpModal(true)}
            className="flex items-center justify-between py-3.5 group text-slate-800 hover:text-foundit-blue transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue rounded-lg text-left"
          >
            <div className="flex items-center gap-3">
              <HelpCircle className="w-5 h-5 text-slate-500 group-hover:text-foundit-blue transition-colors" />
              <span className="text-sm font-medium">Help &amp; Support</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-foundit-blue transition-colors" />
          </button>

          <button
            type="button"
            id="profile-btn-privacy"
            onClick={() => setShowPrivacyModal(true)}
            className="flex items-center justify-between py-3.5 group text-slate-800 hover:text-foundit-blue transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue rounded-lg text-left"
          >
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-slate-500 group-hover:text-foundit-blue transition-colors" />
              <span className="text-sm font-medium">Privacy &amp; Security Policy</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-foundit-blue transition-colors" />
          </button>

          {user && (
            <button
              type="button"
              id="profile-signout-btn"
              onClick={handleSignOut}
              className="flex items-center gap-3 py-3.5 text-rose-600 hover:text-rose-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-lg text-left"
            >
              <LogOut className="w-5 h-5 text-rose-600" />
              <span className="text-sm font-semibold">Sign Out</span>
            </button>
          )}
        </div>

        {/* Evaluation Account Switcher */}
        {demoAuthEnabled && (
          <div className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 tracking-tight">
                Evaluation Account Switcher
              </span>
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                Server Verified
              </span>
            </div>

            <p className="text-[11px] text-slate-500 leading-tight">
              Instantly switch personas to test student discovery, claim filing, and administrator views. Roles are strictly enforced from MongoDB records.
            </p>

            <div className="flex flex-col gap-1.5 mt-1">
              {demoAccounts.map((account) => {
                const isCurrent = user?.email === account.email;
                const Icon = account.icon;

                return (
                  <button
                    key={account.email}
                    type="button"
                    id={`switch-user-${account.email.split("@")[0].replace(".", "-")}`}
                    onClick={() => handleSwitchAccount(account.email)}
                    disabled={isCurrent || isSwitching !== null}
                    className={`flex items-center justify-between p-2.5 rounded-xl border text-left transition-all ${
                      isCurrent
                        ? "bg-white border-foundit-blue shadow-subtle ring-1 ring-foundit-blue/20"
                        : "bg-white/70 border-slate-200/80 hover:bg-white hover:border-slate-300"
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
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {account.name}
                        </span>
                        <span className="text-[10px] text-slate-500 truncate">
                          {account.email} · {account.badge}
                        </span>
                      </div>
                    </div>

                    {isCurrent ? (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-foundit-blue bg-blue-50 px-2 py-0.5 rounded-full flex-shrink-0">
                        <Check className="w-3 h-3" />
                        Active
                      </span>
                    ) : isSwitching === account.email ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
                    ) : (
                      <span className="text-[10px] text-slate-400 group-hover:text-slate-600">
                        Switch
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Accessible Edit Profile Modal */}
      {showEditModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-float border border-slate-100 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-foundit-blue" />
                <h2 id="edit-profile-modal-title" className="font-bold text-slate-900 text-base">
                  Edit Profile
                </h2>
              </div>
              <button
                type="button"
                id="close-edit-modal"
                onClick={() => setShowEditModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-foundit-blue focus-visible:outline-none"
                aria-label="Close edit profile dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="flex flex-col gap-3.5">
              {editError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {editError}
                </div>
              )}

              {editSuccess && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-1.5 font-medium">
                  <Check className="w-4 h-4" />
                  Profile updated successfully!
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label htmlFor="edit-name-input" className="text-xs font-semibold text-slate-700">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="edit-name-input"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-foundit-blue"
                  placeholder="e.g. Sidharth K"
                  disabled={isSavingProfile}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="edit-dept-input" className="text-xs font-semibold text-slate-700">
                  Department
                </label>
                <input
                  id="edit-dept-input"
                  type="text"
                  value={editDept}
                  onChange={(e) => setEditDept(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-foundit-blue"
                  placeholder="e.g. B.Tech Computer Science"
                  disabled={isSavingProfile}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="edit-year-input" className="text-xs font-semibold text-slate-700">
                  Academic Year
                </label>
                <input
                  id="edit-year-input"
                  type="text"
                  value={editYear}
                  onChange={(e) => setEditYear(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-foundit-blue"
                  placeholder="e.g. 2nd Year"
                  disabled={isSavingProfile}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="edit-studentid-input" className="text-xs font-semibold text-slate-700">
                  College Roll Number / Student ID
                </label>
                <input
                  id="edit-studentid-input"
                  type="text"
                  value={editStudentId}
                  onChange={(e) => setEditStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-foundit-blue font-mono"
                  placeholder="e.g. 23CS042"
                  disabled={isSavingProfile}
                />
                <p className="text-[10px] text-slate-500 leading-tight">
                  Entering your roll number links your reports and claims. Physical College ID verification occurs in person at the Lost &amp; Found Office (Room 102).
                </p>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  fullWidth
                  onClick={() => setShowEditModal(false)}
                  disabled={isSavingProfile}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  fullWidth
                  disabled={isSavingProfile || !editName.trim()}
                >
                  {isSavingProfile ? (
                    <span className="flex items-center gap-1.5 justify-center">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Saving...
                    </span>
                  ) : (
                    "Save Changes"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Accessible Help & Support Modal */}
      {showHelpModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-float border border-slate-100 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-foundit-blue" />
                <h2 id="help-modal-title" className="font-bold text-slate-900 text-base">
                  Campus Help &amp; Support
                </h2>
              </div>
              <button
                type="button"
                id="close-help-modal"
                onClick={() => setShowHelpModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-foundit-blue focus-visible:outline-none"
                aria-label="Close Help & Support dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs text-slate-600 leading-relaxed">
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <MapPin className="w-4 h-4 text-foundit-blue flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">Physical Lost &amp; Found Office:</strong>
                  <p>Student Center, Ground Floor, Room 102</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <Clock className="w-4 h-4 text-foundit-blue flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">Operating Hours:</strong>
                  <p>Monday – Friday: 9:00 AM – 5:00 PM</p>
                  <p>Saturday: 10:00 AM – 1:00 PM (Urgent queries only)</p>
                </div>
              </div>

              <p>
                Found items must be handed in to the nearest department desk or Campus Safety within 24 hours. To reclaim an item, submit a claim online or present your College ID card in person.
              </p>
            </div>

            <Button
              variant="primary"
              fullWidth
              size="sm"
              onClick={() => setShowHelpModal(false)}
            >
              Understood
            </Button>
          </div>
        </div>
      )}

      {/* Accessible Privacy & Security Safeguards Modal */}
      {showPrivacyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="privacy-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-float border border-slate-100 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h2 id="privacy-modal-title" className="font-bold text-slate-900 text-base">
                  Privacy &amp; Security Policy
                </h2>
              </div>
              <button
                type="button"
                id="close-privacy-modal"
                onClick={() => setShowPrivacyModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-foundit-blue focus-visible:outline-none"
                aria-label="Close Privacy Policy dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2.5 text-xs text-slate-600 leading-relaxed">
              <div className="flex items-start gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-100">
                <EyeOff className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">Photo Redaction:</strong>
                  <p>Ordinary students never receive original item photos. Neutral category icons prevent fraudulent claims.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-100">
                <Lock className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">Private Claim Evidence:</strong>
                  <p>Pre-loss photos and verification proofs are encrypted on disk and accessible solely to authorized administrators and the claimant.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-100">
                <Database className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">Server Verification:</strong>
                  <p>Secret identifying features are verified server-side with Mongoose projection protection.</p>
                </div>
              </div>
            </div>

            <Button
              variant="primary"
              fullWidth
              size="sm"
              onClick={() => setShowPrivacyModal(false)}
            >
              Close Policy
            </Button>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
