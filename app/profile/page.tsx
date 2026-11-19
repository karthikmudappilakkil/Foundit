"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { BottomNav } from "@/components/navigation/BottomNav";
import { Button } from "@/components/ui/Button";
import { ProfileInstallCard } from "@/components/pwa/ProfileInstallCard";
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
      badge: "Student",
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

      if (meRes.status === 401) {
        window.location.href = `/login?returnUrl=${encodeURIComponent("/profile")}`;
        return;
      }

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
    <div className="flex flex-col min-h-screen bg-zinc-50/50">
      <TopAppBar
        title="Profile"
        variant="title"
        unreadNotificationsCount={unreadCount}
      />

      <main className="max-w-3xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 md:py-8 flex flex-col gap-4 sm:gap-6 flex-1 pb-28 sm:pb-16 md:pb-12">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-zinc-400">
            <Loader2 className="w-5 h-5 animate-spin text-zinc-700" />
            <span className="text-xs">Loading profile details...</span>
          </div>
        ) : !user ? (
          /* Unauthenticated State */
          <div className="flex flex-col items-center justify-center py-10 px-6 text-center gap-4 rounded-2xl bg-white border border-zinc-200">
            <div className="w-12 h-12 rounded-full bg-zinc-100 text-zinc-700 flex items-center justify-center">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-bold text-zinc-900 text-base">
                Sign in required
              </span>
              <p className="text-xs text-zinc-500 max-w-xs">
                Log in to track your reports, view claims, and manage your account.
              </p>
            </div>
            <Link href="/login" className="w-full max-w-xs">
              <Button variant="primary" fullWidth size="md">
                Sign In
              </Button>
            </Link>
          </div>
        ) : (
          /* Live Authenticated User Card */
          <div className="flex flex-col gap-3">
            {user.role === "student" && (!user.isProfileComplete || isOnboarding) && (
              <div className="p-4 rounded-2xl bg-zinc-100 border border-zinc-200 flex flex-col gap-2.5">
                <div className="flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-zinc-700 flex-shrink-0 mt-0.5" />
                  <div className="flex flex-col gap-1">
                    <strong className="text-xs font-bold text-zinc-900">
                      Complete Student Registry Profile
                    </strong>
                    <p className="text-[11px] text-zinc-600 leading-relaxed">
                      Your institutional session is active ({user.email}). Please provide your department, academic year, and college roll number.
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
                    Complete Profile
                  </Button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-4 p-4 sm:p-5 rounded-2xl bg-white border border-zinc-200/90 shadow-subtle">
              <div className="w-14 h-14 rounded-full bg-[#1A1A1A] text-white font-bold text-base flex items-center justify-center flex-shrink-0 shadow-subtle">
                {user.avatarInitials}
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-zinc-900 text-base sm:text-lg truncate">
                    {user.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      id="edit-profile-btn"
                      onClick={openEditModal}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
                      aria-label="Edit Profile Details"
                      title="Edit Profile Details"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <span
                      className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-800 border border-zinc-200"
                    >
                      {user.role === "admin" ? "Campus Admin" : "Student"}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs sm:text-sm text-zinc-600 truncate font-medium">
                    {user.email}
                  </span>
                  {user.authProvider === "google" && (
                    <span className="text-[10px] bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded-md font-bold border border-zinc-200">
                      Google
                    </span>
                  )}
                </div>
                <span className="text-xs sm:text-sm text-zinc-500 mt-0.5 font-medium">
                  {user.department || "Department unassigned"} {user.year ? `· ${user.year}` : ""}
                </span>
                {user.role === "student" && (
                  <div className="flex flex-col gap-1 mt-1.5 pt-1.5 border-t border-zinc-100">
                    <span className="text-xs font-mono text-zinc-700 font-medium">
                      Roll No: {user.studentId || "Not set"}
                    </span>
                    <span className="text-xs font-medium">
                      {user.enrollmentStatus === "in_person_verified" ? (
                        <span className="text-zinc-900 font-bold">
                          ✓ Physical College ID Verified (Room 102)
                        </span>
                      ) : (
                        <span className="text-zinc-600 font-medium">
                          ⚠ In-Person ID Check Pending (Room 102)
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
                className={`p-4 rounded-2xl border flex flex-col gap-2.5 ${
                  user.enrollmentStatus === "in_person_verified"
                    ? "bg-white border-zinc-200"
                    : "bg-zinc-100/80 border-zinc-200"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {user.enrollmentStatus === "in_person_verified" ? (
                    <CheckCircle2 className="w-4 h-4 text-zinc-900 flex-shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-zinc-700 flex-shrink-0 mt-0.5" />
                  )}
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-xs font-bold text-zinc-900">
                        {user.enrollmentStatus === "in_person_verified"
                          ? "Student Verified Privileges"
                          : "Physical College ID Check"}
                      </strong>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider bg-zinc-200 text-zinc-800">
                        {user.enrollmentStatus === "in_person_verified"
                          ? "Verified"
                          : "Pending Check"}
                      </span>
                    </div>

                    {user.enrollmentStatus === "in_person_verified" ? (
                      <p className="text-[11px] text-zinc-600 leading-relaxed">
                        Your enrollment is verified. You have authorized access to submit reports, log found property, and file ownership claims.
                        {user.verifiedAt && (
                          <span className="block text-[10px] text-zinc-500 mt-0.5">
                            Verified on {new Date(user.verifiedAt).toLocaleDateString()} at Room 102.
                          </span>
                        )}
                      </p>
                    ) : (
                      <div className="flex flex-col gap-1.5 mt-0.5">
                        <p className="text-[11px] text-zinc-600 leading-relaxed">
                          To protect against fraudulent claims, Foundit requires physical student ID verification before unlocking reporting and claiming.
                        </p>

                        <div className="p-2.5 rounded-xl bg-white border border-zinc-200 flex items-start gap-2 text-xs">
                          <MapPin className="w-3.5 h-3.5 text-zinc-700 flex-shrink-0 mt-0.5" />
                          <div className="flex flex-col">
                            <span className="font-semibold text-zinc-900 text-[11px]">
                              Verification Desk:
                            </span>
                            <span className="text-[11px] text-zinc-700">
                              Lost &amp; Found Office · Room 102 (Admin Block)
                            </span>
                            <span className="text-[10px] text-zinc-500 mt-0.5">
                              Present your plastic college ID card to administration staff for verification.
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Permanent PWA Installation Card */}
        <ProfileInstallCard />

        {/* Menu Navigation Items */}
        <div className="flex flex-col divide-y divide-zinc-100 rounded-2xl border border-zinc-200/90 bg-white shadow-subtle px-3.5">
          {user && (
            <button
              type="button"
              id="profile-nav-edit"
              onClick={openEditModal}
              className="flex items-center justify-between py-4 group text-zinc-800 hover:text-black transition-colors text-left active:scale-[0.99]"
            >
              <div className="flex items-center gap-3.5">
                <Edit3 className="w-4.5 h-4.5 text-zinc-400 group-hover:text-black transition-colors" />
                <div className="flex flex-col">
                  <span className="text-sm font-bold text-zinc-900">Edit Profile</span>
                  <span className="text-xs text-zinc-500">
                    Update name, department, or academic year
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4.5 h-4.5 text-zinc-400 group-hover:text-black transition-colors" />
            </button>
          )}

          {user?.role === "admin" && (
            <Link
              href="/admin"
              id="profile-nav-admin"
              className="flex items-center justify-between py-4 group text-zinc-800 hover:text-black transition-colors active:scale-[0.99]"
            >
              <div className="flex items-center gap-3.5">
                <ShieldCheck className="w-4.5 h-4.5 text-zinc-900" />
                <div className="flex flex-col">
                  <span className="text-sm font-bold text-zinc-900">
                    Admin Console
                  </span>
                  <span className="text-xs text-zinc-500">
                    Review pending claims &amp; campus inventory
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-zinc-900 text-white">
                  Admin
                </span>
                <ChevronRight className="w-4.5 h-4.5 text-zinc-400 group-hover:text-black transition-colors" />
              </div>
            </Link>
          )}

          <Link
            href="/activity"
            id="profile-nav-activity"
            className="flex items-center justify-between py-4 group text-zinc-800 hover:text-black transition-colors active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <ClipboardList className="w-4.5 h-4.5 text-zinc-400 group-hover:text-black transition-colors" />
              <span className="text-sm font-bold text-zinc-900">My Activity</span>
            </div>
            <ChevronRight className="w-4.5 h-4.5 text-zinc-400 group-hover:text-black transition-colors" />
          </Link>

          <Link
            href="/activity?tab=notifications"
            id="profile-nav-notifications"
            className="flex items-center justify-between py-4 group text-zinc-800 hover:text-black transition-colors active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <Bell className="w-4.5 h-4.5 text-zinc-400 group-hover:text-black transition-colors" />
              <span className="text-sm font-bold text-zinc-900">Notifications</span>
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <span className="min-w-[20px] h-4.5 px-1.5 rounded-full bg-zinc-900 text-white text-xs font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
              <ChevronRight className="w-4.5 h-4.5 text-zinc-400 group-hover:text-black transition-colors" />
            </div>
          </Link>

          <button
            type="button"
            id="profile-btn-help"
            onClick={() => setShowHelpModal(true)}
            className="flex items-center justify-between py-4 group text-zinc-800 hover:text-black transition-colors text-left active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <HelpCircle className="w-4.5 h-4.5 text-zinc-400 group-hover:text-black transition-colors" />
              <span className="text-sm font-bold text-zinc-900">Help &amp; Office Hours</span>
            </div>
            <ChevronRight className="w-4.5 h-4.5 text-zinc-400 group-hover:text-black transition-colors" />
          </button>

          <button
            type="button"
            id="profile-btn-privacy"
            onClick={() => setShowPrivacyModal(true)}
            className="flex items-center justify-between py-4 group text-zinc-800 hover:text-black transition-colors text-left active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <ShieldCheck className="w-4.5 h-4.5 text-zinc-400 group-hover:text-black transition-colors" />
              <span className="text-sm font-bold text-zinc-900">Privacy &amp; Security Standards</span>
            </div>
            <ChevronRight className="w-4.5 h-4.5 text-zinc-400 group-hover:text-black transition-colors" />
          </button>

          {user && (
            <button
              type="button"
              id="profile-signout-btn"
              onClick={handleSignOut}
              className="flex items-center gap-3.5 py-4 text-zinc-700 hover:text-black transition-colors text-left active:scale-[0.99]"
            >
              <LogOut className="w-4.5 h-4.5 text-zinc-500" />
              <span className="text-sm font-bold text-zinc-900">Sign Out</span>
            </button>
          )}
        </div>

        {/* Evaluation Persona Switcher: Only active in local evaluation when ENABLE_DEMO_AUTH=true */}
        {demoAuthEnabled && (
          <div className="flex flex-col gap-2 p-3.5 rounded-2xl bg-white border border-zinc-200">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-900 tracking-tight">
                Evaluation Persona Switcher
              </span>
              <span className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
                Local Dev
              </span>
            </div>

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
                    className={`flex items-center justify-between p-2 rounded-xl border text-left transition-all ${
                      isCurrent
                        ? "bg-zinc-100 border-zinc-400"
                        : "bg-white border-zinc-200 hover:bg-zinc-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-zinc-900 text-white flex items-center justify-center flex-shrink-0">
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-semibold text-zinc-900 truncate">
                          {account.name}
                        </span>
                        <span className="text-[10px] text-zinc-500 truncate">
                          {account.email}
                        </span>
                      </div>
                    </div>

                    {isCurrent ? (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-zinc-900 bg-zinc-200 px-2 py-0.5 rounded-full flex-shrink-0">
                        <Check className="w-3 h-3" />
                        Active
                      </span>
                    ) : isSwitching === account.email ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400" />
                    ) : (
                      <span className="text-[10px] text-zinc-400">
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fadeIn"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-subtle border border-zinc-200 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-zinc-900" />
                <h2 id="edit-profile-modal-title" className="font-bold text-zinc-900 text-sm">
                  Edit Profile
                </h2>
              </div>
              <button
                type="button"
                id="close-edit-modal"
                onClick={() => setShowEditModal(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"
                aria-label="Close edit profile dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="flex flex-col gap-3">
              {editError && (
                <div className="p-2.5 rounded-xl bg-zinc-100 border border-zinc-300 text-xs text-zinc-800">
                  {editError}
                </div>
              )}

              {editSuccess && (
                <div className="p-2.5 rounded-xl bg-zinc-100 border border-zinc-300 text-xs text-zinc-900 flex items-center gap-1.5 font-medium">
                  <Check className="w-4 h-4 text-zinc-900" />
                  Profile updated successfully!
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label htmlFor="edit-name-input" className="text-xs font-semibold text-zinc-800">
                  Full Name <span className="text-zinc-500">*</span>
                </label>
                <input
                  id="edit-name-input"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-zinc-300 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                  placeholder="e.g. Sidharth K"
                  disabled={isSavingProfile}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="edit-dept-input" className="text-xs font-semibold text-zinc-800">
                  Department
                </label>
                <input
                  id="edit-dept-input"
                  type="text"
                  value={editDept}
                  onChange={(e) => setEditDept(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-zinc-300 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                  placeholder="e.g. B.Tech Computer Science"
                  disabled={isSavingProfile}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="edit-year-input" className="text-xs font-semibold text-zinc-800">
                  Academic Year
                </label>
                <input
                  id="edit-year-input"
                  type="text"
                  value={editYear}
                  onChange={(e) => setEditYear(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-zinc-300 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                  placeholder="e.g. 2nd Year"
                  disabled={isSavingProfile}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="edit-studentid-input" className="text-xs font-semibold text-zinc-800">
                  College Roll Number / Student ID
                </label>
                <input
                  id="edit-studentid-input"
                  type="text"
                  value={editStudentId}
                  onChange={(e) => setEditStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-zinc-300 focus:outline-none focus:ring-1 focus:ring-zinc-900 font-mono"
                  placeholder="e.g. 23CS042"
                  disabled={isSavingProfile}
                />
                <p className="text-[10px] text-zinc-500 leading-tight">
                  Roll numbers link your reports. Physical verification takes place at Room 102.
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fadeIn"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-subtle border border-zinc-200 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-zinc-900" />
                <h2 id="help-modal-title" className="font-bold text-zinc-900 text-sm">
                  Campus Help &amp; Support
                </h2>
              </div>
              <button
                type="button"
                id="close-help-modal"
                onClick={() => setShowHelpModal(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"
                aria-label="Close Help & Support dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2.5 text-xs text-zinc-600 leading-relaxed">
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                <MapPin className="w-4 h-4 text-zinc-700 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-zinc-900">Student Welfare &amp; Recovery Desk:</strong>
                  <p className="text-[11px] text-zinc-600 mt-0.5">Admin Block, Ground Floor, Room 102</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                <Clock className="w-4 h-4 text-zinc-700 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-zinc-900">Desk Hours:</strong>
                  <p className="text-[11px] text-zinc-600 mt-0.5">Monday – Friday: 9:00 AM – 5:00 PM</p>
                </div>
              </div>

              <p className="text-[11px] text-zinc-500">
                Found items must be turned into the nearest campus office within 24 hours. To claim items, present your physical student ID card at Room 102.
              </p>
            </div>

            <Button
              variant="primary"
              fullWidth
              size="sm"
              onClick={() => setShowHelpModal(false)}
            >
              Close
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fadeIn"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-subtle border border-zinc-200 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-zinc-900" />
                <h2 id="privacy-modal-title" className="font-bold text-zinc-900 text-sm">
                  Privacy &amp; Security Standards
                </h2>
              </div>
              <button
                type="button"
                id="close-privacy-modal"
                onClick={() => setShowPrivacyModal(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"
                aria-label="Close Privacy Policy dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2.5 text-xs text-zinc-600 leading-relaxed">
              <div className="flex items-start gap-2.5 p-2 rounded-xl bg-zinc-50 border border-zinc-200">
                <EyeOff className="w-4 h-4 text-zinc-700 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-zinc-900">Photo Redaction:</strong>
                  <p className="text-[11px] text-zinc-600 mt-0.5">Original item photos are withheld from students and replaced with category icons to prevent fraudulent claims.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 p-2 rounded-xl bg-zinc-50 border border-zinc-200">
                <Lock className="w-4 h-4 text-zinc-700 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-zinc-900">Confidential Claim Evidence:</strong>
                  <p className="text-[11px] text-zinc-600 mt-0.5">Pre-loss proof and secret markers are accessible only to authorized administrators and the claimant.</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 p-2 rounded-xl bg-zinc-50 border border-zinc-200">
                <Database className="w-4 h-4 text-zinc-700 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-zinc-900">Server Authorization:</strong>
                  <p className="text-[11px] text-zinc-600 mt-0.5">Session cookies and role checks are cryptographically signed and verified on every server request.</p>
                </div>
              </div>
            </div>

            <Button
              variant="primary"
              fullWidth
              size="sm"
              onClick={() => setShowPrivacyModal(false)}
            >
              Close
            </Button>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
