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
      if (statsRes.status === 401 || statsRes.status === 403) {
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
      // Refresh stats counters
      const statsRes = await fetch("/api/admin/stats");
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData.stats);
      }
    } catch (err: any) {
      alert(err?.message || "Network error while verifying enrollment");
    } finally {
      setVerifyingUserId(null);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  if (isForbidden) {
    return (
      <div className="flex flex-col min-h-screen bg-white">
        <TopAppBar title="Admin Console" variant="title" />
        <main className="px-5 py-12 flex flex-col items-center justify-center text-center gap-4 flex-1">
          <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Access Restricted
          </h1>
          <p className="text-sm text-slate-500 max-w-sm">
            Campus Administrator authorization is required to access the Admin Console, review ownership claims, and manage campus inventory.
          </p>
          <div className="flex flex-col gap-2 w-full max-w-xs mt-2">
            <Link href="/profile">
              <Button variant="primary" fullWidth size="md">
                Switch to Admin Persona in Profile
              </Button>
            </Link>
            <Link href="/">
              <Button variant="outline" fullWidth size="md">
                Back to Home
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
    <div className="flex flex-col min-h-screen bg-slate-50/50">
      <TopAppBar
        title="Admin Console"
        variant="subpage"
        showBack
        backHref="/profile"
      />

      <main className="px-4 py-4 flex flex-col gap-5 flex-1 pb-24">
        {/* Admin Header Banner */}
        <section className="bg-slate-900 text-white rounded-3xl p-5 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400">
                <ShieldAlert className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Campus Security Portal
              </span>
            </div>
            <span className="text-xs text-slate-400 font-medium">
              Academic Year 2026
            </span>
          </div>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              Lost &amp; Found Oversight
            </h1>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Review ownership proofs, compare secret verification data, inspect original photos, and approve or reject claims.
            </p>
          </div>
        </section>

        {/* Stats Grid */}
        <section
          aria-label="Admin Operational Overview"
          className="grid grid-cols-2 gap-3"
        >
          {/* Card 1: Pending Claims */}
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-subtle flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Pending Claims
              </span>
              <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </span>
            </div>
            <span className="text-2xl font-bold text-slate-900 mt-1">
              {stats?.pendingClaims ?? 0}
            </span>
            <span className="text-[11px] text-amber-600 font-medium">
              Requires administrative review
            </span>
          </div>

          {/* Card 2: Student Enrollment ID Verification */}
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-subtle flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                ID Check (Room 102)
              </span>
              <span className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center">
                <UserCheck className="w-4 h-4" />
              </span>
            </div>
            <span className="text-2xl font-bold text-slate-900 mt-1">
              {unverifiedStudentsList.length}
            </span>
            <span className="text-[11px] text-purple-600 font-medium">
              {verifiedStudentsList.length} verified · in-person check
            </span>
          </div>

          {/* Card 3: Active Inventory */}
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-subtle flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Active Items
              </span>
              <span className="w-7 h-7 rounded-lg bg-blue-100 text-foundit-blue flex items-center justify-center">
                <Package className="w-4 h-4" />
              </span>
            </div>
            <span className="text-2xl font-bold text-slate-900 mt-1">
              {stats?.activeItems ?? 0}
            </span>
            <span className="text-[11px] text-slate-500 font-medium">
              {stats?.activeFound ?? 0} found · {stats?.activeLost ?? 0} lost
            </span>
          </div>

          {/* Card 4: Resolved Items */}
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-subtle flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Resolved Items
              </span>
              <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </span>
            </div>
            <span className="text-2xl font-bold text-slate-900 mt-1">
              {stats?.resolvedItems ?? 0}
            </span>
            <span className="text-[11px] text-emerald-600 font-medium">
              Successfully reunited
            </span>
          </div>
        </section>

        {/* Segmented Control */}
        <section
          role="tablist"
          aria-label="Admin Navigation Tabs"
          className="flex bg-slate-200/80 p-1 rounded-xl shadow-inner gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "claims"}
            onClick={() => setActiveTab("claims")}
            id="admin-tab-claims"
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1 ${
              activeTab === "claims"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>Claims</span>
            {pendingClaims.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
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
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1 ${
              activeTab === "items"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>Items</span>
            <span className="text-[10px] text-slate-400">
              ({items.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "students"}
            onClick={() => setActiveTab("students")}
            id="admin-tab-students"
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1 ${
              activeTab === "students"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>Students</span>
            {unverifiedStudentsList.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-purple-600 text-white text-[10px] font-bold">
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
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1 ${
              activeTab === "history"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>Decisions</span>
            <span className="text-[10px] text-slate-400">
              ({historyClaims.length})
            </span>
          </button>
        </section>

        {/* Tab 1: Pending Claims Queue */}
        {activeTab === "claims" && (
          <section
            aria-labelledby="admin-tab-claims"
            className="flex flex-col gap-3"
          >
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin text-foundit-blue" />
                <span className="text-xs">Loading pending claims...</span>
              </div>
            ) : pendingClaims.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 px-6 text-center gap-3 bg-white rounded-2xl border border-slate-100">
                <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <span className="font-semibold text-slate-900 text-sm">
                  Queue is clear
                </span>
                <p className="text-xs text-slate-500 max-w-xs">
                  There are currently no unreviewed claims waiting for administrative evaluation.
                </p>
              </div>
            ) : (
              pendingClaims.map((claim) => (
                <div
                  key={claim.id}
                  className="p-4 bg-white rounded-2xl border border-slate-100 shadow-subtle flex flex-col gap-3 hover:border-slate-200 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center flex-shrink-0">
                        <CategoryIcon category={claim.item.category} size="md" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-bold text-slate-900 text-sm truncate">
                          {claim.item.name}
                        </span>
                        <span className="text-xs text-slate-500 truncate">
                          Found at {claim.item.location}
                        </span>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold flex-shrink-0">
                      Pending Review
                    </span>
                  </div>

                  {/* Claimant Info */}
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/70 border border-slate-100 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-full bg-foundit-blue text-white font-bold text-[10px] flex items-center justify-center flex-shrink-0">
                        {claim.claimant.avatarInitials}
                      </div>
                      <span className="font-semibold text-slate-800 truncate">
                        {claim.claimant.name}
                      </span>
                      <span className="text-slate-400 truncate hidden sm:inline">
                        ({claim.claimant.department})
                      </span>
                    </div>
                    {claim.hasEvidencePhoto && (
                      <span className="flex items-center gap-1 text-[11px] text-foundit-blue font-semibold flex-shrink-0">
                        <ImageIcon className="w-3.5 h-3.5" />
                        Evidence attached
                      </span>
                    )}
                  </div>

                  {/* Proof Excerpt */}
                  <div className="text-xs text-slate-600 line-clamp-2 italic bg-white p-2 rounded-lg border border-slate-100">
                    &ldquo;{claim.descriptionProof}&rdquo;
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <span className="text-[11px] text-slate-400">
                      Submitted on {new Date(claim.createdAt).toLocaleDateString()}
                    </span>
                    <Link href={`/admin/claims/${claim.id}`}>
                      <Button variant="primary" size="sm" className="gap-1 text-xs">
                        <span>Review Claim</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {/* Tab 2: Campus Inventory */}
        {activeTab === "items" && (
          <section
            aria-labelledby="admin-tab-items"
            className="flex flex-col gap-3"
          >
            {/* Filter Controls */}
            <div className="flex flex-col gap-2.5 bg-white p-3 rounded-2xl border border-slate-100 shadow-subtle">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search campus items by name, location..."
                  value={itemSearchQuery}
                  onChange={(e) => setItemSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-foundit-blue"
                />
              </div>

              <div className="flex items-center justify-between gap-2 overflow-x-auto text-xs">
                {/* Type pills */}
                <div className="flex items-center gap-1">
                  {(["all", "found", "lost"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setItemTypeFilter(t)}
                      className={`px-2.5 py-1 rounded-lg font-medium capitalize text-[11px] transition-colors ${
                        itemTypeFilter === t
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                {/* Status pills */}
                <div className="flex items-center gap-1">
                  {(["all", "active", "resolved"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setItemStatusFilter(s)}
                      className={`px-2.5 py-1 rounded-lg font-medium capitalize text-[11px] transition-colors ${
                        itemStatusFilter === s
                          ? "bg-foundit-blue text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Items List */}
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin text-foundit-blue" />
                <span className="text-xs">Loading items...</span>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 px-6 text-center gap-2 bg-white rounded-2xl border border-slate-100">
                <Package className="w-8 h-8 text-slate-300" />
                <span className="text-sm font-semibold text-slate-700">
                  No matching items
                </span>
                <span className="text-xs text-slate-400">
                  Try adjusting search or status filters
                </span>
              </div>
            ) : (
              filteredItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 bg-white rounded-2xl border border-slate-100 shadow-subtle flex items-center justify-between gap-3 hover:border-slate-200 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center flex-shrink-0">
                      <CategoryIcon category={item.category} size="md" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm truncate">
                          {item.name}
                        </span>
                        <StatusBadge
                          status={item.status === "resolved" ? "resolved" : item.type}
                          className="text-[9px] px-1.5 py-0.2"
                        />
                      </div>
                      <span className="text-xs text-slate-500 truncate">
                        {item.location} · {new Date(item.itemDate).toLocaleDateString()}
                      </span>
                      <span className="text-[11px] text-slate-400 truncate">
                        Reported by {item.reporter.name}
                      </span>
                    </div>
                  </div>

                  <Link href={`/items/${item.id}`} className="flex-shrink-0">
                    <Button variant="outline" size="sm" className="text-xs py-1 px-2.5">
                      View
                    </Button>
                  </Link>
                </div>
              ))
            )}
          </section>
        )}

        {/* Tab: Student Physical Enrollment Verification */}
        {activeTab === "students" && (
          <section
            role="tabpanel"
            id="admin-tabpanel-students"
            aria-labelledby="admin-tab-students"
            className="flex flex-col gap-3.5"
          >
            {/* Contextual verification instruction banner */}
            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-100 flex items-start gap-2.5">
              <UserCheck className="w-5 h-5 text-foundit-blue flex-shrink-0 mt-0.5" />
              <div className="flex flex-col gap-1 text-xs">
                <strong className="font-bold text-slate-900 text-xs">
                  Physical College ID Verification Procedure (Room 102)
                </strong>
                <p className="text-slate-600 leading-relaxed text-[11px]">
                  When a student presents their physical college ID card at the Lost &amp; Found Office (Room 102), verify that their physical card photo, name, roll number, and department match the submitted record below before approving privileges.
                </p>
              </div>
            </div>

            {verifySuccessMsg && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between">
                <span>{verifySuccessMsg}</span>
                <button
                  type="button"
                  onClick={() => setVerifySuccessMsg(null)}
                  className="text-emerald-700 hover:text-emerald-900 font-bold ml-2"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Search and Filters */}
            <div className="flex flex-col gap-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search students by name, roll no, email, or dept..."
                  value={studentSearchQuery}
                  onChange={(e) => setStudentSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-foundit-blue/20 focus:border-foundit-blue"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs scrollbar-none">
                <button
                  type="button"
                  onClick={() => setStudentFilter("all")}
                  className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors ${
                    studentFilter === "all"
                      ? "bg-slate-900 text-white"
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  All Students ({students.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStudentFilter("unverified")}
                  className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors ${
                    studentFilter === "unverified"
                      ? "bg-amber-600 text-white"
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Pending ID Check ({unverifiedStudentsList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStudentFilter("in_person_verified")}
                  className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors ${
                    studentFilter === "in_person_verified"
                      ? "bg-emerald-600 text-white"
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Verified ({verifiedStudentsList.length})
                </button>
              </div>
            </div>

            {/* Students List */}
            {filteredStudents.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 px-6 text-center gap-2 bg-white rounded-2xl border border-slate-100">
                <UserCheck className="w-8 h-8 text-slate-300" />
                <span className="text-sm font-semibold text-slate-700">
                  No matching student accounts
                </span>
                <span className="text-xs text-slate-400">
                  Try adjusting your search query or filter.
                </span>
              </div>
            ) : (
              filteredStudents.map((st) => (
                <div
                  key={st.id}
                  className="p-4 bg-white rounded-2xl border border-slate-100 shadow-subtle flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-foundit-blue text-white font-bold text-sm flex items-center justify-center flex-shrink-0 shadow-float">
                        {st.avatarInitials}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 text-sm truncate">
                            {st.name}
                          </span>
                          {st.authProvider === "google" && (
                            <span className="text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded font-medium">
                              Google
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-500 truncate">
                          {st.email}
                        </span>
                        <span className="text-xs text-slate-400 mt-0.5">
                          {st.department} · {st.year}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex-shrink-0 ${
                        st.enrollmentStatus === "in_person_verified"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {st.enrollmentStatus === "in_person_verified"
                        ? "✓ Verified"
                        : "Pending Check"}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    <div className="flex flex-col">
                      <span className="font-mono text-slate-700 font-medium">
                        Roll No: {st.studentId || "Not set by student"}
                      </span>
                      {st.verifiedAt && (
                        <span className="text-[10px] text-slate-400 mt-0.5">
                          Verified: {new Date(st.verifiedAt).toLocaleDateString()}
                          {st.verifiedBy ? ` by ${st.verifiedBy.name}` : ""}
                        </span>
                      )}
                    </div>

                    {st.enrollmentStatus !== "in_person_verified" ? (
                      <button
                        type="button"
                        onClick={() => handleVerifyStudent(st.id, st.name)}
                        disabled={verifyingUserId === st.id}
                        className="px-3 py-1.5 rounded-lg bg-foundit-blue text-white text-xs font-semibold hover:bg-blue-600 active:scale-95 transition-all disabled:opacity-50 flex items-center gap-1.5"
                      >
                        {verifyingUserId === st.id ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Verifying...</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Verify Physical ID (Room 102)</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="text-emerald-700 text-xs font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Privileges Active</span>
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {/* Tab: Decision Audit Log */}
        {activeTab === "history" && (
          <section
            aria-labelledby="admin-tab-history"
            className="flex flex-col gap-3"
          >
            {historyClaims.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 px-6 text-center gap-2 bg-white rounded-2xl border border-slate-100">
                <FileCheck className="w-8 h-8 text-slate-300" />
                <span className="text-sm font-semibold text-slate-700">
                  No decision history
                </span>
                <span className="text-xs text-slate-400">
                  Reviewed claims and audit trails will appear here.
                </span>
              </div>
            ) : (
              historyClaims.map((claim) => (
                <div
                  key={claim.id}
                  className="p-4 bg-white rounded-2xl border border-slate-100 shadow-subtle flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center flex-shrink-0">
                        <CategoryIcon category={claim.item.category} size="sm" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-bold text-slate-900 text-sm truncate">
                          {claim.item.name}
                        </span>
                        <span className="text-xs text-slate-500 truncate">
                          Claimed by {claim.claimant.name}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex-shrink-0 ${
                        claim.status === "approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {claim.status === "approved" ? "Approved" : "Rejected"}
                    </span>
                  </div>

                  {claim.adminNotes && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900 block mb-0.5">
                        Admin Note:
                      </span>
                      {claim.adminNotes}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                    <span>
                      Reviewed by {claim.reviewer?.name || "Administrator"}
                    </span>
                    <span>
                      {claim.reviewedAt
                        ? new Date(claim.reviewedAt).toLocaleDateString()
                        : "Processed"}
                    </span>
                  </div>
                </div>
              ))
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen">
          <Loader2 className="w-8 h-8 animate-spin text-foundit-blue" />
        </div>
      }
    >
      <AdminDashboardContent />
    </Suspense>
  );
}
