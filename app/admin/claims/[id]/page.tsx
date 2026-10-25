/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { CategoryIcon } from "@/components/icons/CategoryIcon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import {
  ShieldAlert,
  Calendar,
  MapPin,
  Tag,
  User,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  FileText,
  KeyRound,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  Info,
  Clock,
  Sparkles,
} from "lucide-react";

interface ClaimDetailResponse {
  claim: {
    id: string;
    status: "pending" | "approved" | "rejected";
    descriptionProof: string;
    lossDateLocation: string;
    hasEvidencePhoto: boolean;
    createdAt: string;
    reviewedAt: string | null;
    adminNotes: string;
  };
  claimant: {
    id: string;
    name: string;
    email: string;
    department: string;
    year: string;
    studentId?: string;
    enrollmentStatus?: "unverified" | "in_person_verified";
    avatarInitials: string;
  };
  reviewer: {
    name: string;
    email: string;
    avatarInitials: string;
  } | null;
  item: {
    id: string;
    name: string;
    category: any;
    location: string;
    description: string;
    itemDate: string;
    type: "lost" | "found";
    status: "active" | "resolved";
    hasOriginalPhoto: boolean;
    secretVerificationData: string | null;
    reportedBy: {
      name: string;
      email: string;
    };
  };
  competingClaimsCount: number;
  competingClaims: Array<{
    id: string;
    claimantName: string;
    claimantEmail: string;
    avatarInitials: string;
    descriptionProof: string;
    createdAt: string;
  }>;
}

export default function AdminClaimReviewPage({
  params,
}: {
  params: { id: string };
}) {
  const router = useRouter();
  const [data, setData] = useState<ClaimDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isForbidden, setIsForbidden] = useState(false);
  const [notFoundError, setNotFoundError] = useState(false);

  // Decision state
  const [adminNotes, setAdminNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionSuccess, setDecisionSuccess] = useState<string | null>(null);

  // Confirm modal state
  const [pendingAction, setPendingAction] = useState<"approve" | "reject" | null>(
    null
  );
  const [showCompetingDetails, setShowCompetingDetails] = useState(false);

  const fetchClaimDetails = useCallback(async () => {
    setIsLoading(true);
    setDecisionError(null);
    try {
      const res = await fetch(`/api/admin/claims/${params.id}`);
      if (res.status === 401 || res.status === 403) {
        setIsForbidden(true);
        setIsLoading(false);
        return;
      }
      if (res.status === 404) {
        setNotFoundError(true);
        setIsLoading(false);
        return;
      }
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (json.claim.adminNotes) {
          setAdminNotes(json.claim.adminNotes);
        }
      } else {
        const json = await res.json().catch(() => ({}));
        setDecisionError(json.error || "Failed to load claim details");
      }
    } catch (err: any) {
      setDecisionError(err?.message || "Network error loading claim");
    } finally {
      setIsLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    fetchClaimDetails();
  }, [fetchClaimDetails]);

  const handleDecisionSubmit = async () => {
    if (!pendingAction) return;

    setIsSubmitting(true);
    setDecisionError(null);
    setDecisionSuccess(null);

    try {
      const res = await fetch(`/api/admin/claims/${params.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: pendingAction,
          adminNotes: adminNotes.trim(),
        }),
      });

      const result = await res.json();

      if (!res.ok) {
        setDecisionError(
          result.error ||
            (res.status === 409
              ? "Conflict: This claim or item was already updated by another administrator."
              : "Failed to process decision.")
        );
        setPendingAction(null);
        await fetchClaimDetails();
        return;
      }

      setDecisionSuccess(
        pendingAction === "approve"
          ? "Claim successfully approved! Item marked as resolved and notifications dispatched."
          : "Claim marked as rejected. Notification dispatched to claimant."
      );
      setPendingAction(null);
      await fetchClaimDetails();
    } catch (err: any) {
      setDecisionError(err?.message || "Network error during decision");
      setPendingAction(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const [isVerifyingEnrollment, setIsVerifyingEnrollment] = useState(false);

  const handleVerifyEnrollment = async () => {
    if (!data?.claimant?.id) return;
    setIsVerifyingEnrollment(true);
    try {
      const res = await fetch(`/api/admin/users/${data.claimant.id}/verify-enrollment`, {
        method: "POST",
      });
      if (res.ok) {
        await fetchClaimDetails();
      }
    } catch (err) {
      console.error("Failed to verify enrollment:", err);
    } finally {
      setIsVerifyingEnrollment(false);
    }
  };

  if (isForbidden) {
    return (
      <div className="flex flex-col min-h-screen bg-white">
        <TopAppBar title="Review Claim" variant="title" />
        <main className="px-5 py-12 flex flex-col items-center justify-center text-center gap-4 flex-1">
          <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Access Restricted
          </h1>
          <p className="text-sm text-slate-500 max-w-sm">
            Campus Administrator authorization is required to access claim review data and secret ownership verification fields.
          </p>
          <Link href="/profile" className="mt-2">
            <Button variant="primary" size="md">
              Switch to Admin in Profile
            </Button>
          </Link>
        </main>
      </div>
    );
  }

  if (notFoundError) {
    return (
      <div className="flex flex-col min-h-screen bg-white">
        <TopAppBar title="Claim Not Found" variant="subpage" showBack backHref="/admin" />
        <main className="px-5 py-12 flex flex-col items-center justify-center text-center gap-4 flex-1">
          <h1 className="text-xl font-bold text-slate-900">Claim Not Found</h1>
          <p className="text-sm text-slate-500">
            The requested claim ID does not exist or has been removed.
          </p>
          <Link href="/admin">
            <Button variant="primary" size="md">
              Back to Admin Console
            </Button>
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-50/60">
      <TopAppBar
        title="Review Ownership Claim"
        variant="subpage"
        showBack
        backHref="/admin"
      />

      <main className="px-4 py-4 flex flex-col gap-5 flex-1 pb-24 max-w-2xl mx-auto w-full">
        {isLoading || !data ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-foundit-blue" />
            <span className="text-sm">Loading claim &amp; item verification data...</span>
          </div>
        ) : (
          <>
            {/* Success or Error Banner */}
            {decisionSuccess && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-3 shadow-sm animate-fade-in">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div className="flex flex-col text-xs leading-relaxed">
                  <span className="font-bold text-sm">Decision Applied</span>
                  <span>{decisionSuccess}</span>
                </div>
              </div>
            )}

            {decisionError && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-3 shadow-sm animate-fade-in">
                <XCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
                <div className="flex flex-col text-xs leading-relaxed">
                  <span className="font-bold text-sm">Action Blocked</span>
                  <span>{decisionError}</span>
                </div>
              </div>
            )}

            {/* Status Header Pill */}
            <div className="flex items-center justify-between bg-white p-3.5 rounded-2xl border border-slate-100 shadow-subtle">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">
                  Claim Status:
                </span>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                    data.claim.status === "pending"
                      ? "bg-amber-100 text-amber-800"
                      : data.claim.status === "approved"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {data.claim.status}
                </span>
              </div>
              <span className="text-xs text-slate-400 font-medium">
                Submitted {new Date(data.claim.createdAt).toLocaleDateString()}
              </span>
            </div>

            {/* Competing Claims Banner */}
            {data.competingClaimsCount > 0 && data.claim.status === "pending" && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 flex flex-col gap-2 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
                    <span className="text-xs font-bold">
                      {data.competingClaimsCount} Competing Claim(s) Detected
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCompetingDetails(!showCompetingDetails)}
                    className="text-xs font-semibold text-amber-800 underline flex items-center gap-1"
                  >
                    <span>{showCompetingDetails ? "Hide" : "Inspect"}</span>
                    {showCompetingDetails ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  Multiple students have claimed this item. Approving this claim will atomically mark the item resolved and automatically reject the other pending claims.
                </p>

                {showCompetingDetails && (
                  <div className="mt-2 flex flex-col gap-2 pt-2 border-t border-amber-200/80">
                    {data.competingClaims.map((cc) => (
                      <div
                        key={cc.id}
                        className="p-2.5 rounded-xl bg-white/80 border border-amber-200 text-xs flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between font-semibold text-slate-900">
                          <span>{cc.claimantName}</span>
                          <span className="text-[10px] text-slate-500 font-normal">
                            {new Date(cc.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <span className="text-slate-600 italic line-clamp-1">
                          &ldquo;{cc.descriptionProof}&rdquo;
                        </span>
                        <Link
                          href={`/admin/claims/${cc.id}`}
                          className="text-[11px] font-semibold text-foundit-blue hover:underline mt-1"
                        >
                          Switch to review this competing claim &rarr;
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Section 1: Campus Item Record */}
            <section className="bg-white rounded-3xl p-5 border border-slate-100 shadow-subtle flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-blue-50 text-foundit-blue flex items-center justify-center font-bold text-xs">
                    1
                  </span>
                  <h2 className="text-sm font-bold text-slate-900">
                    Found Item Record
                  </h2>
                </div>
                <StatusBadge
                  status={data.item.status === "resolved" ? "resolved" : "found"}
                  className="text-[10px] px-2 py-0.5"
                />
              </div>

              {/* Item Summary Row */}
              <div className="flex items-start gap-4">
                <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center flex-shrink-0">
                  <CategoryIcon category={data.item.category} size="lg" />
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-base font-bold text-slate-900">
                    {data.item.name}
                  </span>
                  <span className="text-xs text-slate-500 mt-0.5">
                    Found at {data.item.location}
                  </span>
                  <span className="text-xs text-slate-400 mt-0.5">
                    Turned in on {new Date(data.item.itemDate).toLocaleDateString()} by {data.item.reportedBy.name}
                  </span>
                </div>
              </div>

              {/* Public Description */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs text-slate-700 leading-relaxed">
                <span className="font-semibold text-slate-900 block mb-1">
                  Public Listing Description:
                </span>
                {data.item.description}
              </div>

              {/* Original Item Photo (Admin Privilege) */}
              {data.item.hasOriginalPhoto && (
                <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-foundit-blue" />
                      Original Found Item Photo (Confidential Admin View)
                    </span>
                    <span className="text-[10px] bg-blue-50 text-foundit-blue px-2 py-0.5 rounded-full font-bold">
                      Admin Access
                    </span>
                  </div>
                  <div className="w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-900/5 max-h-64 flex items-center justify-center">
                    {/* Protected Endpoint: /api/media/items/[id]/photo */}
                    <img
                      src={`/api/media/items/${data.item.id}/photo`}
                      alt={`Original photo of ${data.item.name}`}
                      className="w-full h-auto max-h-64 object-contain"
                    />
                  </div>
                </div>
              )}

              {/* Confidential Verification Data (Admin Privilege) */}
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 text-xs flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-amber-900 font-bold">
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-amber-700" />
                    Reporter&apos;s Secret Verification Data
                  </span>
                  <span className="text-[10px] bg-amber-200/60 px-2 py-0.5 rounded-full uppercase">
                    Admin Eyes Only
                  </span>
                </div>
                <p className="text-slate-800 font-mono text-[11px] bg-white/80 p-2.5 rounded-xl border border-amber-200">
                  {data.item.secretVerificationData ||
                    "No secret verification answers were recorded at report time."}
                </p>
                <span className="text-[10px] text-amber-800">
                  Verify if the claimant&apos;s submitted proof below accurately matches these secret characteristics.
                </span>
              </div>
            </section>

            {/* Section 2: Claimant Submission & Ownership Proof */}
            <section className="bg-white rounded-3xl p-5 border border-slate-100 shadow-subtle flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-blue-50 text-foundit-blue flex items-center justify-center font-bold text-xs">
                    2
                  </span>
                  <h2 className="text-sm font-bold text-slate-900">
                    Claimant &amp; Ownership Proof
                  </h2>
                </div>
                <div>
                  {data.claimant.enrollmentStatus === "in_person_verified" ? (
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                      ✓ Physical ID Verified
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
                      ⚠ ID Check Pending
                    </span>
                  )}
                </div>
              </div>

              {/* Claimant Profile Card */}
              <div className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-foundit-blue text-white font-bold text-base flex items-center justify-center flex-shrink-0 shadow-float">
                    {data.claimant.avatarInitials}
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="font-bold text-slate-900 text-sm truncate">
                      {data.claimant.name}
                    </span>
                    <span className="text-xs text-slate-500 truncate">
                      {data.claimant.email}
                    </span>
                    <span className="text-xs text-slate-400 truncate mt-0.5">
                      {data.claimant.department} · {data.claimant.year}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-600">
                    Roll No: {data.claimant.studentId || "Not provided"}
                  </span>
                  {data.claimant.enrollmentStatus === "in_person_verified" ? (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>Physical ID Verified (Room 102)</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      id="verify-enrollment-btn"
                      onClick={handleVerifyEnrollment}
                      disabled={isVerifyingEnrollment}
                      className="px-2.5 py-1 rounded-lg bg-foundit-blue text-white text-[11px] font-semibold hover:bg-blue-600 active:scale-95 transition-all disabled:opacity-50"
                    >
                      {isVerifyingEnrollment ? "Verifying..." : "Verify Physical ID (Room 102)"}
                    </button>
                  )}
                </div>
              </div>

              {/* Loss Date / Location Claimed */}
              {data.claim.lossDateLocation && (
                <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                  <MapPin className="w-4 h-4 text-slate-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-900 block">
                      Claimed Loss Date &amp; Location:
                    </span>
                    <span className="text-slate-600 mt-0.5 block">
                      {data.claim.lossDateLocation}
                    </span>
                  </div>
                </div>
              )}

              {/* Claimant's Detailed Description Proof */}
              <div className="p-3.5 rounded-2xl bg-blue-50/50 border border-blue-100 text-xs flex flex-col gap-1.5">
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-foundit-blue" />
                  Claimant&apos;s Ownership Explanation:
                </span>
                <p className="text-slate-800 leading-relaxed bg-white p-3 rounded-xl border border-blue-100/70 whitespace-pre-wrap">
                  {data.claim.descriptionProof}
                </p>
              </div>

              {/* Pre-Loss Evidence Photo */}
              {data.claim.hasEvidencePhoto ? (
                <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-foundit-blue" />
                      Claimant&apos;s Pre-Loss Evidence Photo
                    </span>
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-bold">
                      Pre-Loss Photo
                    </span>
                  </div>
                  <div className="w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-900/5 max-h-64 flex items-center justify-center">
                    {/* Protected Endpoint: /api/media/claims/[id]/evidence */}
                    <img
                      src={`/api/media/claims/${data.claim.id}/evidence`}
                      alt="Claimant pre-loss evidence photo"
                      className="w-full h-auto max-h-64 object-contain"
                    />
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-400 italic p-3 rounded-xl bg-slate-50 border border-slate-100">
                  No pre-loss photo evidence was submitted with this claim.
                </div>
              )}
            </section>

            {/* Section 3: Decision & Audit Controls */}
            <section className="bg-white rounded-3xl p-5 border border-slate-100 shadow-subtle flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-blue-50 text-foundit-blue flex items-center justify-center font-bold text-xs">
                    3
                  </span>
                  <h2 className="text-sm font-bold text-slate-900">
                    Administrative Decision
                  </h2>
                </div>
                <span className="text-xs text-slate-400 font-medium">
                  {data.claim.status === "pending"
                    ? "Awaiting Action"
                    : "Archived"}
                </span>
              </div>

              {data.claim.status === "pending" ? (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="adminNotes"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Administrative Review Notes (Sent in notification &amp; recorded for audit)
                    </label>
                    <textarea
                      id="adminNotes"
                      rows={3}
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      placeholder="e.g. Serial number and sticker placement confirmed. Student verified with university ID card."
                      className="w-full text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-foundit-blue"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <Button
                      variant="outline"
                      fullWidth
                      size="md"
                      onClick={() => setPendingAction("reject")}
                      disabled={isSubmitting}
                      className="text-rose-600 hover:bg-rose-50 border-rose-200"
                    >
                      Reject Claim
                    </Button>
                    <Button
                      variant="primary"
                      fullWidth
                      size="md"
                      onClick={() => setPendingAction("approve")}
                      disabled={isSubmitting}
                      className="bg-emerald-600 hover:bg-emerald-700 border-emerald-600"
                    >
                      Approve &amp; Resolve Item
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      Decision Applied:
                    </span>
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-bold uppercase ${
                        data.claim.status === "approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {data.claim.status}
                    </span>
                  </div>

                  {data.claim.adminNotes && (
                    <div className="text-xs text-slate-700 bg-white p-3 rounded-xl border border-slate-200/70">
                      <span className="font-semibold block text-slate-900 mb-1">
                        Recorded Admin Notes:
                      </span>
                      {data.claim.adminNotes}
                    </div>
                  )}

                  <div className="text-[11px] text-slate-400 flex items-center justify-between pt-2 border-t border-slate-200">
                    <span>
                      Reviewed by {data.reviewer?.name || "Campus Administrator"}
                    </span>
                    <span>
                      {data.claim.reviewedAt
                        ? new Date(data.claim.reviewedAt).toLocaleString()
                        : "Processed"}
                    </span>
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Confirmation Modal */}
      {pendingAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
        >
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 ${
                  pendingAction === "approve"
                    ? "bg-emerald-100 text-emerald-600"
                    : "bg-rose-100 text-rose-600"
                }`}
              >
                {pendingAction === "approve" ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : (
                  <XCircle className="w-6 h-6" />
                )}
              </div>
              <div>
                <h3 id="modal-title" className="font-bold text-slate-900 text-base">
                  {pendingAction === "approve"
                    ? "Confirm Claim Approval"
                    : "Confirm Claim Rejection"}
                </h3>
                <span className="text-xs text-slate-500">
                  This action is recorded in the permanent audit trail.
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {pendingAction === "approve"
                ? `You are about to approve ${data?.claimant.name}'s claim for '${data?.item.name}'. This will atomically transition the item to RESOLVED and automatically reject all other pending claims.`
                : `You are about to reject ${data?.claimant.name}'s claim. The item will remain ACTIVE and open for other claimants.`}
            </p>

            <div className="flex items-center gap-2 pt-2">
              <Button
                variant="outline"
                size="md"
                fullWidth
                onClick={() => setPendingAction(null)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                fullWidth
                onClick={handleDecisionSubmit}
                disabled={isSubmitting}
                className={
                  pendingAction === "approve"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                ) : (
                  "Confirm"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
