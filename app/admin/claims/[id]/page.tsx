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
      if (res.status === 401) {
        window.location.href = `/login?returnUrl=${encodeURIComponent(`/admin/claims/${params.id}`)}`;
        return;
      }
      if (res.status === 403) {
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
          ? "Claim approved. Item marked as resolved."
          : "Claim marked as rejected."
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
      <div className="flex flex-col min-h-screen bg-zinc-50/50">
        <TopAppBar title="Review Claim" variant="title" />
        <main className="px-5 py-12 flex flex-col items-center justify-center text-center gap-4 flex-1">
          <div className="w-14 h-14 rounded-2xl bg-zinc-100 text-zinc-900 border border-zinc-200 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-bold text-zinc-900">
            Administrator Access Required
          </h1>
          <p className="text-xs text-zinc-500 max-w-sm leading-relaxed">
            Campus Administrator authorization is required to access claim review data and secret ownership verification fields.
          </p>
          <Link href="/profile" className="mt-2">
            <Button variant="primary" size="md">
              View Profile
            </Button>
          </Link>
        </main>
      </div>
    );
  }

  if (notFoundError) {
    return (
      <div className="flex flex-col min-h-screen bg-zinc-50/50">
        <TopAppBar title="Claim Not Found" variant="subpage" showBack backHref="/admin" />
        <main className="px-5 py-12 flex flex-col items-center justify-center text-center gap-4 flex-1">
          <h1 className="text-base font-bold text-zinc-900">Claim Not Found</h1>
          <p className="text-xs text-zinc-500">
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
    <div className="flex flex-col min-h-screen bg-zinc-50/50">
      <TopAppBar
        title="Claim Review"
        variant="subpage"
        showBack
        backHref="/admin"
      />

      <main className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-5 md:py-8 flex flex-col gap-5 sm:gap-6 flex-1 pb-32">
        {isLoading || !data ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3 text-zinc-400">
            <Loader2 className="w-5 h-5 animate-spin text-zinc-700" />
            <span className="text-xs">Loading claim &amp; item verification data...</span>
          </div>
        ) : (
          <>
            {/* Success or Error Banner */}
            {decisionSuccess && (
              <div className="p-3.5 rounded-2xl bg-zinc-100 border border-zinc-300 text-zinc-900 flex items-start gap-2.5 animate-fadeIn">
                <CheckCircle2 className="w-4 h-4 text-zinc-900 flex-shrink-0 mt-0.5" />
                <div className="flex flex-col text-xs leading-relaxed">
                  <span className="font-bold text-xs">Determination Applied</span>
                  <span>{decisionSuccess}</span>
                </div>
              </div>
            )}

            {decisionError && (
              <div className="p-3.5 rounded-2xl bg-zinc-100 border border-zinc-300 text-zinc-900 flex items-start gap-2.5 animate-fadeIn">
                <XCircle className="w-4 h-4 text-zinc-700 flex-shrink-0 mt-0.5" />
                <div className="flex flex-col text-xs leading-relaxed">
                  <span className="font-bold text-xs">Action Blocked</span>
                  <span>{decisionError}</span>
                </div>
              </div>
            )}

            {/* Status Header Pill */}
            <div className="flex items-center justify-between bg-white p-3.5 rounded-2xl border border-zinc-200 shadow-subtle">
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-500 font-medium">
                  Claim Status:
                </span>
                <span
                  className="text-xs px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider bg-zinc-100 text-zinc-900 border border-zinc-200"
                >
                  {data.claim.status}
                </span>
              </div>
              <span className="text-xs text-zinc-400 font-medium">
                Submitted {new Date(data.claim.createdAt).toLocaleDateString()}
              </span>
            </div>

            {/* Competing Claims Banner */}
            {data.competingClaimsCount > 0 && data.claim.status === "pending" && (
              <div className="p-4 rounded-2xl bg-zinc-100 border border-zinc-200 text-zinc-900 flex flex-col gap-2 shadow-subtle">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-zinc-700 flex-shrink-0" />
                    <span className="text-xs font-bold">
                      {data.competingClaimsCount} Competing Claim(s)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCompetingDetails(!showCompetingDetails)}
                    className="text-xs font-semibold text-zinc-900 underline flex items-center gap-1"
                  >
                    <span>{showCompetingDetails ? "Hide" : "Inspect"}</span>
                    {showCompetingDetails ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-zinc-600 leading-relaxed">
                  Multiple students have filed claims on this item. Approving this claim will resolve the item and reject competing claims.
                </p>

                {showCompetingDetails && (
                  <div className="mt-2 flex flex-col gap-2 pt-2 border-t border-zinc-200">
                    {data.competingClaims.map((cc) => (
                      <div
                        key={cc.id}
                        className="p-2.5 rounded-xl bg-white border border-zinc-200 text-xs flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between font-semibold text-zinc-900">
                          <span>{cc.claimantName}</span>
                          <span className="text-[10px] text-zinc-500 font-normal">
                            {new Date(cc.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <span className="text-zinc-600 italic line-clamp-1">
                          &ldquo;{cc.descriptionProof}&rdquo;
                        </span>
                        <Link
                          href={`/admin/claims/${cc.id}`}
                          className="text-[11px] font-semibold text-zinc-900 underline mt-1"
                        >
                          Switch to review this claim &rarr;
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Section 1: Campus Item Record */}
            <section className="bg-white rounded-2xl p-4 border border-zinc-200 shadow-subtle flex flex-col gap-3.5">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-zinc-900 text-white flex items-center justify-center font-bold text-[10px]">
                    1
                  </span>
                  <h2 className="text-xs font-bold text-zinc-900 uppercase tracking-wider">
                    Found Item Catalog Entry
                  </h2>
                </div>
                <StatusBadge
                  status={data.item.status === "resolved" ? "resolved" : "found"}
                  className="text-[10px] px-2 py-0.5"
                />
              </div>

              {/* Item Summary Row */}
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-zinc-100 border border-zinc-200 flex items-center justify-center flex-shrink-0">
                  <CategoryIcon category={data.item.category} size="md" />
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-sm font-bold text-zinc-900">
                    {data.item.name}
                  </span>
                  <span className="text-xs text-zinc-500 mt-0.5">
                    Found at {data.item.location}
                  </span>
                  <span className="text-[11px] text-zinc-400 mt-0.5">
                    Turned in on {new Date(data.item.itemDate).toLocaleDateString()} by {data.item.reportedBy.name}
                  </span>
                </div>
              </div>

              {/* Public Description */}
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-700 leading-relaxed">
                <span className="font-semibold text-zinc-900 block mb-1">
                  Public Listing Description:
                </span>
                {data.item.description}
              </div>

              {/* Original Item Photo (Admin Privilege) */}
              {data.item.hasOriginalPhoto && (
                <div className="flex flex-col gap-2 pt-2 border-t border-zinc-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-800 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-zinc-700" />
                      Original Item Photo (Admin Access Only)
                    </span>
                    <span className="text-[10px] bg-zinc-100 text-zinc-800 px-2 py-0.5 rounded-full font-bold border border-zinc-200">
                      R2 Confidential
                    </span>
                  </div>
                  <div className="w-full rounded-xl overflow-hidden border border-zinc-200 bg-zinc-50 max-h-64 flex items-center justify-center p-2">
                    <img
                      src={`/api/media/items/${data.item.id}/photo`}
                      alt={`Original photo of ${data.item.name}`}
                      className="w-full h-auto max-h-60 object-contain rounded-lg"
                    />
                  </div>
                </div>
              )}

              {/* Confidential Verification Data (Admin Privilege) */}
              <div className="p-3.5 rounded-xl bg-zinc-100 border border-zinc-200 text-xs flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-zinc-900 font-bold">
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-zinc-700" />
                    Turn-In Secret Verification Markers
                  </span>
                  <span className="text-[10px] bg-zinc-200 px-2 py-0.5 rounded-full uppercase">
                    Admin Eyes Only
                  </span>
                </div>
                <p className="text-zinc-800 font-mono text-[11px] bg-white p-2.5 rounded-xl border border-zinc-200">
                  {data.item.secretVerificationData ||
                    "No secret verification answers were recorded at report time."}
                </p>
              </div>
            </section>

            {/* Section 2: Claimant Submission & Ownership Proof */}
            <section className="bg-white rounded-2xl p-4 border border-zinc-200 shadow-subtle flex flex-col gap-3.5">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-zinc-900 text-white flex items-center justify-center font-bold text-[10px]">
                    2
                  </span>
                  <h2 className="text-xs font-bold text-zinc-900 uppercase tracking-wider">
                    Claimant Evidence
                  </h2>
                </div>
                <div>
                  {data.claimant.enrollmentStatus === "in_person_verified" ? (
                    <span className="text-[11px] font-semibold text-zinc-900 bg-zinc-100 px-2.5 py-0.5 rounded-full border border-zinc-200">
                      ✓ Physical ID Verified
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-zinc-700 bg-zinc-100 px-2.5 py-0.5 rounded-full border border-zinc-200">
                      ⚠ ID Check Pending
                    </span>
                  )}
                </div>
              </div>

              {/* Claimant Profile Card */}
              <div className="flex flex-col gap-2.5 p-3.5 rounded-xl bg-zinc-50 border border-zinc-200">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-zinc-900 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                    {data.claimant.avatarInitials}
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="font-bold text-zinc-900 text-xs truncate">
                      {data.claimant.name}
                    </span>
                    <span className="text-[11px] text-zinc-500 truncate">
                      {data.claimant.email}
                    </span>
                    <span className="text-[10px] text-zinc-400 truncate mt-0.5">
                      {data.claimant.department} · {data.claimant.year}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-zinc-200 flex items-center justify-between text-xs">
                  <span className="font-mono text-zinc-600 text-[11px]">
                    Roll No: {data.claimant.studentId || "Not set"}
                  </span>
                  {data.claimant.enrollmentStatus === "in_person_verified" ? (
                    <span className="text-[11px] text-zinc-700 font-medium">
                      Physical ID Verified (Room 102)
                    </span>
                  ) : (
                    <button
                      type="button"
                      id="verify-enrollment-btn"
                      onClick={handleVerifyEnrollment}
                      disabled={isVerifyingEnrollment}
                      className="px-2.5 py-1 rounded-lg bg-zinc-900 text-white text-[11px] font-semibold hover:bg-black transition-colors disabled:opacity-50"
                    >
                      {isVerifyingEnrollment ? "Verifying..." : "Verify ID at Room 102"}
                    </button>
                  )}
                </div>
              </div>

              {/* Loss Date / Location Claimed */}
              {data.claim.lossDateLocation && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs">
                  <MapPin className="w-4 h-4 text-zinc-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-zinc-900 block">
                      Claimed Loss Date &amp; Location:
                    </span>
                    <span className="text-zinc-600 mt-0.5 block">
                      {data.claim.lossDateLocation}
                    </span>
                  </div>
                </div>
              )}

              {/* Claimant's Detailed Description Proof */}
              <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs flex flex-col gap-1.5">
                <span className="font-bold text-zinc-900 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-zinc-700" />
                  Claimant Statement:
                </span>
                <p className="text-zinc-800 leading-relaxed bg-white p-3 rounded-xl border border-zinc-200 whitespace-pre-wrap">
                  {data.claim.descriptionProof}
                </p>
              </div>

              {/* Pre-Loss Evidence Photo */}
              {data.claim.hasEvidencePhoto ? (
                <div className="flex flex-col gap-2 pt-2 border-t border-zinc-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-800 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-zinc-700" />
                      Claimant Pre-Loss Photo Proof
                    </span>
                    <span className="text-[10px] bg-zinc-100 text-zinc-800 px-2 py-0.5 rounded-full font-bold border border-zinc-200">
                      Private Evidence
                    </span>
                  </div>
                  <div className="w-full rounded-xl overflow-hidden border border-zinc-200 bg-zinc-50 max-h-64 flex items-center justify-center p-2">
                    <img
                      src={`/api/media/claims/${data.claim.id}/evidence`}
                      alt="Claimant pre-loss evidence photo"
                      className="w-full h-auto max-h-60 object-contain rounded-lg"
                    />
                  </div>
                </div>
              ) : (
                <div className="text-xs text-zinc-400 italic p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                  No pre-loss photo evidence was submitted.
                </div>
              )}
            </section>

            {/* Section 3: Decision & Audit Controls */}
            <section className="bg-white rounded-2xl p-4 border border-zinc-200 shadow-subtle flex flex-col gap-3.5">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-zinc-900 text-white flex items-center justify-center font-bold text-[10px]">
                    3
                  </span>
                  <h2 className="text-xs font-bold text-zinc-900 uppercase tracking-wider">
                    Administrative Decision
                  </h2>
                </div>
                <span className="text-xs text-zinc-400 font-medium">
                  {data.claim.status === "pending"
                    ? "Pending Action"
                    : "Archived"}
                </span>
              </div>

              {data.claim.status === "pending" ? (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="adminNotes"
                      className="text-xs font-semibold text-zinc-800"
                    >
                      Administrative Review Notes (Logged for audit)
                    </label>
                    <textarea
                      id="adminNotes"
                      rows={3}
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      placeholder="e.g. Serial number and physical markings verified at Room 102."
                      className="w-full text-xs p-3 rounded-xl border border-zinc-300 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <Button
                      variant="secondary"
                      fullWidth
                      size="md"
                      onClick={() => setPendingAction("reject")}
                      disabled={isSubmitting}
                    >
                      Reject Claim
                    </Button>
                    <Button
                      variant="primary"
                      fullWidth
                      size="md"
                      onClick={() => setPendingAction("approve")}
                      disabled={isSubmitting}
                    >
                      Approve &amp; Resolve Item
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3 p-3.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-900">
                      Determination:
                    </span>
                    <span
                      className="text-xs px-2.5 py-0.5 rounded-full font-bold uppercase bg-zinc-200 text-zinc-900"
                    >
                      {data.claim.status}
                    </span>
                  </div>

                  {data.claim.adminNotes && (
                    <div className="text-xs text-zinc-700 bg-white p-3 rounded-xl border border-zinc-200">
                      <span className="font-semibold block text-zinc-900 mb-1">
                        Recorded Notes:
                      </span>
                      {data.claim.adminNotes}
                    </div>
                  )}

                  <div className="text-[11px] text-zinc-400 flex items-center justify-between pt-2 border-t border-zinc-200">
                    <span>
                      Reviewed by {data.reviewer?.name || "Administrator"}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
        >
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-subtle border border-zinc-200 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-zinc-100 text-zinc-900 border border-zinc-200"
              >
                {pendingAction === "approve" ? (
                  <CheckCircle2 className="w-5 h-5 text-zinc-900" />
                ) : (
                  <XCircle className="w-5 h-5 text-zinc-700" />
                )}
              </div>
              <div>
                <h3 id="modal-title" className="font-bold text-zinc-900 text-sm">
                  {pendingAction === "approve"
                    ? "Confirm Claim Approval"
                    : "Confirm Claim Rejection"}
                </h3>
                <span className="text-[11px] text-zinc-500">
                  Recorded in immutable audit trail.
                </span>
              </div>
            </div>

            <p className="text-xs text-zinc-600 leading-relaxed">
              {pendingAction === "approve"
                ? `You are approving ${data?.claimant.name}'s claim for '${data?.item.name}'. This will transition the item to RESOLVED.`
                : `You are rejecting ${data?.claimant.name}'s claim. The item will remain ACTIVE.`}
            </p>

            <div className="flex items-center gap-2 pt-2">
              <Button
                variant="secondary"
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
