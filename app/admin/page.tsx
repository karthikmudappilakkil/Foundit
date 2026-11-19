"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { CategoryIcon } from "@/components/icons/CategoryIcon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import {
  ShieldAlert,
  ClipboardList,
  CheckCircle2,
  XCircle,
  Clock,
  Package,
  Search,
  ChevronRight,
  Loader2,
  AlertTriangle,
  ArrowRight,
  FileCheck,
  UserCheck,
  Image as ImageIcon,
} from "lucide-react";

interface AdminStats {
  pendingClaims: number;
  approvedClaims: number;
  rejectedClaims: number;
  activeItems: number;
  resolvedItems: number;
  totalReports: number;
  activeLost: number;
  activeFound: number;
  unverifiedStudents?: number;
  verifiedStudents?: number;
}

interface AdminStudentItem {
  id: string;
  name: string;
  email: string;
  role: "student";
  studentId: string | null;
  department: string;
  year: string;
  isProfileComplete: boolean;
  enrollmentStatus: "unverified" | "in_person_verified";
  authProvider: "google" | "demo";
  avatarInitials: string;
  createdAt: string | null;
  verifiedAt: string | null;
  verifiedBy: {
    id: string;
    name: string;
    email: string;
  } | null;
}

interface AdminClaimItem {
  id: string;
  status: "pending" | "approved" | "rejected";
  descriptionProof: string;
  lossDateLocation: string;
  hasEvidencePhoto: boolean;
  createdAt: string;
  reviewedAt: string | null;
  adminNotes: string;
  reviewer: {
    name: string;
    email: string;
    avatarInitials: string;
  } | null;
  claimant: {
    id: string;
    name: string;
    email: string;
    department: string;
    year: string;
    avatarInitials: string;
  };
  item: {
    id: string;
    name: string;
    category: any;
    location: string;
    itemDate: string;
    type: "lost" | "found";
    status: "active" | "resolved";
  };
}

interface AdminCampusItem {
  id: string;
  name: string;
  category: any;
  type: "lost" | "found";
  status: "active" | "resolved";
  location: string;
  description: string;
  itemDate: string;
  createdAt: string;
  hasOriginalPhoto: boolean;
  reporter: {
    id: string;
    name: string;
    email: string;
    avatarInitials: string;
  };
}

function AdminDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") || "claims";

  const [activeTab, setActiveTab] = useState<
    "claims" | "items" | "students" | "history"
  >(initialTab as any);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [claims, setClaims] = useState<AdminClaimItem[]>([]);
  const [items, setItems] = useState<AdminCampusItem[]>([]);
  const [students, setStudents] = useState<AdminStudentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isForbidden, setIsForbidden] = useState(false);

  // Filters for items tab
  const [itemTypeFilter, setItemTypeFilter] = useState<"all" | "lost" | "found">("all");
  const [itemStatusFilter, setItemStatusFilter] = useState<"all" | "active" | "resolved">("all");
  const [itemSearchQuery, setItemSearchQuery] = useState("");

  // Filters and state for students tab
  const [studentFilter, setStudentFilter] = useState<
    "all" | "unverified" | "in_person_verified"
  >("all");
  const [studentSearchQuery, setStudentSearchQuery] = useState("");
  const [verifyingUserId, setVerifyingUserId] = useState<string | null>(null);
  const [verifySuccessMsg, setVerifySuccessMsg] = useState<string | null>(null);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      // 1. Fetch Admin Stats
      const statsRes = await fetch("/api/admin/stats");
      if (statsRes.status === 401) {
        window.location.href = `/login?returnUrl=${encodeURIComponent("/admin")}`;
        return;
      }
      if (statsRes.status === 403) {
        setIsForbidden(true);
        setIsLoading(false);
        return;
      }
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData.stats);
      }

      // 2. Fetch Claims
      const claimsRes = await fetch("/api/admin/claims");
      if (claimsRes.ok) {
        const claimsData = await claimsRes.json();
        setClaims(claimsData.claims || []);
      }

      // 3. Fetch Items
      const itemsRes = await fetch("/api/admin/items");
      if (itemsRes.ok) {
        const itemsData = await itemsRes.json();
        setItems(itemsData.items || []);
      }

      // 4. Fetch Students
      const studentsRes = await fetch("/api/admin/users");
      if (studentsRes.ok) {
        const studentsData = await studentsRes.json();
        setStudents(studentsData.users || []);
      }
    } catch (err) {
      console.error("Failed to load admin data:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyStudent = async (studentId: string, studentName: string) => {
    setVerifyingUserId(studentId);
    setVerifySuccessMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${studentId}/verify-enrollment`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to verify student enrollment");
        return;
      }
      setVerifySuccessMsg(`Physical college ID verified for ${studentName}`);
      setStudents((prev) =>
        prev.map((s) =>
          s.id === studentId
            ? {
                ...s,
                enrollmentStatus: "in_person_verified",
                verifiedAt: new Date().toISOString(),
              }
            : s
        )
      );
      if (stats) {
        setStats({
          ...stats,
          unverifiedStudents: Math.max(0, (stats.unverifiedStudents ?? 1) - 1),
          verifiedStudents: (stats.verifiedStudents ?? 0) + 1,
        });
      }
    } catch (err) {
      alert("Network error completing enrollment verification");
    } finally {
      setVerifyingUserId(null);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  if (isForbidden) {
    return (
      <div className="flex flex-col min-h-screen bg-zinc-50/50">
        <TopAppBar title="Admin Console" variant="title" />
        <main className="px-5 py-12 flex flex-col items-center justify-center text-center gap-4 flex-1">
          <div className="w-14 h-14 rounded-2xl bg-zinc-100 text-zinc-900 border border-zinc-200 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-bold text-zinc-900">
            Administrator Access Required
          </h1>
          <p className="text-xs text-zinc-500 max-w-sm leading-relaxed">
            Campus Administrator authorization is required to access the Admin Console, review ownership claims, and inspect private registry data.
          </p>
          <div className="flex flex-col gap-2 w-full max-w-xs mt-2">
            <Link href="/profile">
              <Button variant="primary" fullWidth size="md">
                View My Profile
              </Button>
            </Link>
            <Link href="/">
              <Button variant="secondary" fullWidth size="md">
                Return to Dashboard
              </Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const pendingClaims = claims.filter((c) => c.status === "pending");
  const historyClaims = claims.filter((c) => c.status !== "pending");

  const unverifiedStudentsList = students.filter(
    (s) => s.enrollmentStatus === "unverified"
  );
  const verifiedStudentsList = students.filter(
    (s) => s.enrollmentStatus === "in_person_verified"
  );

  const filteredStudents = students.filter((student) => {
    if (studentFilter !== "all" && student.enrollmentStatus !== studentFilter) {
      return false;
    }
    if (studentSearchQuery.trim()) {
      const q = studentSearchQuery.toLowerCase();
      const matchName = student.name.toLowerCase().includes(q);
      const matchEmail = student.email.toLowerCase().includes(q);
      const matchRoll = (student.studentId || "").toLowerCase().includes(q);
      const matchDept = (student.department || "").toLowerCase().includes(q);
      if (!matchName && !matchEmail && !matchRoll && !matchDept) return false;
    }
    return true;
  });

  const filteredItems = items.filter((item) => {
    if (itemTypeFilter !== "all" && item.type !== itemTypeFilter) return false;
    if (itemStatusFilter !== "all" && item.status !== itemStatusFilter) return false;
    if (itemSearchQuery.trim()) {
      const q = itemSearchQuery.toLowerCase();
      const matchName = item.name.toLowerCase().includes(q);
      const matchLoc = item.location.toLowerCase().includes(q);
      const matchDesc = item.description.toLowerCase().includes(q);
      if (!matchName && !matchLoc && !matchDesc) return false;
    }
    return true;
  });

  return (
    <div className="flex flex-col min-h-screen bg-zinc-50/50">
      <TopAppBar
        title="Admin Console"
        variant="subpage"
        showBack
        backHref="/profile"
      />

      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 md:py-8 flex flex-col gap-5 sm:gap-6 flex-1 pb-28 sm:pb-16 md:pb-12">
        {/* Admin Header Banner */}
        <section className="bg-[#1A1A1A] text-white rounded-2xl p-5 sm:p-6 shadow-subtle flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Campus Security Oversight
            </span>
            <span className="text-xs sm:text-sm text-zinc-300 font-mono font-semibold">
              Admin 102
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            Lost &amp; Found Central Registry
          </h1>
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
            Review ownership evidence, inspect original item photos, evaluate verification markers, and confirm physical student ID checks.
          </p>
        </section>

        {/* Stats Grid */}
        <section
          aria-label="Admin Operational Overview"
          className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
        >
          {/* Card 1: Pending Claims */}
          <div className="bg-white rounded-2xl p-4 border border-zinc-200 shadow-subtle flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500">
                Pending Claims
              </span>
              <span className="w-6 h-6 rounded-lg bg-zinc-100 text-zinc-900 flex items-center justify-center">
                <Clock className="w-3.5 h-3.5" />
              </span>
            </div>
            <span className="text-xl font-bold text-zinc-900 mt-1">
              {stats?.pendingClaims ?? 0}
            </span>
            <span className="text-[11px] text-zinc-500 font-medium">
              Awaiting verification
            </span>
          </div>

          {/* Card 2: Student Enrollment ID Verification */}
          <div className="bg-white rounded-2xl p-4 border border-zinc-200 shadow-subtle flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500">
                ID Checks (Rm 102)
              </span>
              <span className="w-6 h-6 rounded-lg bg-zinc-100 text-zinc-900 flex items-center justify-center">
                <UserCheck className="w-3.5 h-3.5" />
              </span>
            </div>
            <span className="text-xl font-bold text-zinc-900 mt-1">
              {unverifiedStudentsList.length}
            </span>
            <span className="text-[11px] text-zinc-500 font-medium">
              {verifiedStudentsList.length} verified
            </span>
          </div>

          {/* Card 3: Active Inventory */}
          <div className="bg-white rounded-2xl p-4 border border-zinc-200 shadow-subtle flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500">
                Active Items
              </span>
              <span className="w-6 h-6 rounded-lg bg-zinc-100 text-zinc-900 flex items-center justify-center">
                <Package className="w-3.5 h-3.5" />
              </span>
            </div>
            <span className="text-xl font-bold text-zinc-900 mt-1">
              {stats?.activeItems ?? 0}
            </span>
            <span className="text-[11px] text-zinc-500 font-medium">
              {stats?.activeFound ?? 0} found · {stats?.activeLost ?? 0} lost
            </span>
          </div>

          {/* Card 4: Resolved Items */}
          <div className="bg-white rounded-2xl p-4 border border-zinc-200 shadow-subtle flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500">
                Resolved Items
              </span>
              <span className="w-6 h-6 rounded-lg bg-zinc-100 text-zinc-900 flex items-center justify-center">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </span>
            </div>
            <span className="text-xl font-bold text-zinc-900 mt-1">
              {stats?.resolvedItems ?? 0}
            </span>
            <span className="text-[11px] text-zinc-500 font-medium">
              Safely handed over
            </span>
          </div>
        </section>

        {/* Segmented Control */}
        <section
          role="tablist"
          aria-label="Admin Navigation Tabs"
          className="flex bg-zinc-100 p-1 rounded-xl gap-1 border border-zinc-200"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "claims"}
            onClick={() => setActiveTab("claims")}
            id="admin-tab-claims"
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1 ${
              activeTab === "claims"
                ? "bg-white text-zinc-900 shadow-subtle border border-zinc-200/60"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <span>Claims</span>
            {pendingClaims.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-zinc-900 text-white text-[10px] font-bold">
                {pendingClaims.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "items"}
            onClick={() => setActiveTab("items")}
            id="admin-tab-items"
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1 ${
              activeTab === "items"
                ? "bg-white text-zinc-900 shadow-subtle border border-zinc-200/60"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <span>Catalog</span>
            <span className="text-[10px] text-zinc-400">
              ({items.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "students"}
            onClick={() => setActiveTab("students")}
            id="admin-tab-students"
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1 ${
              activeTab === "students"
                ? "bg-white text-zinc-900 shadow-subtle border border-zinc-200/60"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <span>Students</span>
            {unverifiedStudentsList.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-zinc-200 text-zinc-800 text-[10px] font-bold">
                {unverifiedStudentsList.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "history"}
            onClick={() => setActiveTab("history")}
            id="admin-tab-history"
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1 ${
              activeTab === "history"
                ? "bg-white text-zinc-900 shadow-subtle border border-zinc-200/60"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <span>Decisions</span>
          </button>
        </section>

        {/* Content Tabs */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-zinc-400">
            <Loader2 className="w-5 h-5 animate-spin text-zinc-700" />
            <span className="text-xs">Loading campus registry data...</span>
          </div>
        ) : activeTab === "claims" ? (
          /* Tab: Pending Claims */
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-zinc-500 px-1">
              <span>{pendingClaims.length} claims awaiting review</span>
            </div>

            {pendingClaims.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-white border border-zinc-200 text-xs text-zinc-500">
                No claims pending review. All submissions up to date.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {pendingClaims.map((claim) => (
                  <Link
                    key={claim.id}
                    href={`/admin/claims/${claim.id}`}
                    className="p-4 rounded-2xl bg-white border border-zinc-200 shadow-subtle hover:border-zinc-300 transition-all flex flex-col gap-2.5 group"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryIcon category={claim.item.category} size="md" />
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-bold text-zinc-900 truncate group-hover:text-black">
                            {claim.item.name}
                          </span>
                          <span className="text-[11px] text-zinc-500">
                            Claimed by {claim.claimant.name} ({claim.claimant.email})
                          </span>
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-800 border border-zinc-200 flex-shrink-0">
                        Pending
                      </span>
                    </div>

                    <p className="text-xs text-zinc-600 line-clamp-2 leading-relaxed bg-zinc-50 p-2.5 rounded-xl border border-zinc-200/60">
                      {claim.descriptionProof}
                    </p>

                    <div className="flex items-center justify-between pt-1 border-t border-zinc-100 text-[11px] text-zinc-500">
                      <span>Submitted {new Date(claim.createdAt).toLocaleDateString()}</span>
                      <span className="font-semibold text-zinc-900 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                        Review Proof <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === "items" ? (
          /* Tab: Items */
          <div className="flex flex-col gap-3">
            <div className="relative">
              <input
                type="text"
                placeholder="Search catalog by name or location..."
                value={itemSearchQuery}
                onChange={(e) => setItemSearchQuery(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-zinc-300 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {(["all", "found", "lost"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setItemTypeFilter(t)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors ${
                    itemTypeFilter === t
                      ? "bg-zinc-900 text-white"
                      : "bg-white text-zinc-700 border border-zinc-200"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {filteredItems.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-white border border-zinc-200 text-xs text-zinc-500">
                No items match current filters.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {filteredItems.map((item) => (
                  <Link
                    key={item.id}
                    href={`/items/${item.id}`}
                    className="p-3.5 rounded-2xl bg-white border border-zinc-200 shadow-subtle hover:border-zinc-300 transition-all flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CategoryIcon category={item.category} size="md" />
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-zinc-900 truncate group-hover:text-black">
                          {item.name}
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          {item.type === "found" ? "Found" : "Lost"} · {item.location}
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 border border-zinc-200 flex-shrink-0 capitalize">
                      {item.status}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === "students" ? (
          /* Tab: Students */
          <div className="flex flex-col gap-3">
            {verifySuccessMsg && (
              <div className="p-2.5 rounded-xl bg-zinc-100 border border-zinc-300 text-xs text-zinc-900 flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4 text-zinc-900" />
                <span>{verifySuccessMsg}</span>
              </div>
            )}

            <div className="relative">
              <input
                type="text"
                placeholder="Search students by name, email, roll number..."
                value={studentSearchQuery}
                onChange={(e) => setStudentSearchQuery(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-zinc-300 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(["all", "unverified", "in_person_verified"] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setStudentFilter(filter)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    studentFilter === filter
                      ? "bg-zinc-900 text-white"
                      : "bg-white text-zinc-700 border border-zinc-200"
                  }`}
                >
                  {filter === "all"
                    ? "All"
                    : filter === "unverified"
                    ? "Pending ID Check"
                    : "Verified"}
                </button>
              ))}
            </div>

            {filteredStudents.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-white border border-zinc-200 text-xs text-zinc-500">
                No student records found.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredStudents.map((student) => (
                  <div
                    key={student.id}
                    className="p-3.5 rounded-2xl bg-white border border-zinc-200 shadow-subtle flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-zinc-900 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                          {student.avatarInitials}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-bold text-zinc-900 truncate">
                            {student.name}
                          </span>
                          <span className="text-[11px] text-zinc-500 truncate">
                            {student.email} · Roll: {student.studentId || "None"}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          student.enrollmentStatus === "in_person_verified"
                            ? "bg-zinc-100 text-zinc-900 border-zinc-300"
                            : "bg-zinc-100 text-zinc-600 border-zinc-200"
                        }`}
                      >
                        {student.enrollmentStatus === "in_person_verified"
                          ? "Verified"
                          : "Pending Check"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-zinc-100 text-[11px]">
                      <span className="text-zinc-500">
                        {student.department || "General"} · {student.year || "Student"}
                      </span>

                      {student.enrollmentStatus !== "in_person_verified" && (
                        <button
                          type="button"
                          onClick={() => handleVerifyStudent(student.id, student.name)}
                          disabled={verifyingUserId === student.id}
                          className="px-2.5 py-1 rounded-lg bg-zinc-900 text-white font-medium text-[11px] hover:bg-black transition-colors"
                        >
                          {verifyingUserId === student.id ? "Verifying..." : "Verify ID at Room 102"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Tab: Decision History */
          <div className="flex flex-col gap-2.5">
            {historyClaims.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-white border border-zinc-200 text-xs text-zinc-500">
                No past determinations recorded.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {historyClaims.map((claim) => (
                  <Link
                    key={claim.id}
                    href={`/admin/claims/${claim.id}`}
                    className="p-3.5 rounded-2xl bg-white border border-zinc-200 shadow-subtle hover:border-zinc-300 transition-all flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CategoryIcon category={claim.item.category} size="md" />
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-zinc-900 truncate group-hover:text-black">
                          {claim.item.name}
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          {claim.claimant.name} · {new Date(claim.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${
                        claim.status === "approved"
                          ? "bg-zinc-900 text-white border-zinc-900"
                          : "bg-zinc-100 text-zinc-600 border-zinc-200"
                      }`}
                    >
                      {claim.status}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center min-h-screen bg-zinc-50/50">
          <Loader2 className="w-6 h-6 animate-spin text-zinc-700" />
        </div>
      }
    >
      <AdminDashboardContent />
    </Suspense>
  );
}
