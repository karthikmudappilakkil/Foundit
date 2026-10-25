"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Share2, Check, Loader2, CheckCircle2, AlertCircle, Clock } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface ItemDetailClientProps {
  itemId: string;
  itemName: string;
  itemType: "lost" | "found";
  itemStatus: "active" | "resolved";
  isReporter: boolean;
  isAdmin: boolean;
  userClaimStatus?: "pending" | "approved" | "rejected" | null;
  userClaimId?: string | null;
  hasApprovedClaimByOther?: boolean;
  isEnrollmentVerified?: boolean;
}

export function ItemShareButton({ itemName }: { itemName: string }) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: `Foundit: ${itemName}`,
          text: `Check out this ${itemName} on Foundit Campus Lost & Found`,
          url: window.location.href,
        });
        return;
      }
    } catch {
      // Ignore user abort or fallback
    }

    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        id="item-share-btn"
        onClick={handleShare}
        className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foundit-blue transition-colors"
        aria-label="Share item link"
        title="Share item link"
      >
        {copied ? (
          <Check className="w-5 h-5 text-emerald-600" />
        ) : (
          <Share2 className="w-5 h-5 text-slate-700" />
        )}
      </button>
      {copied && (
        <div
          role="status"
          className="absolute right-0 top-10 whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium shadow-float animate-fadeIn z-50"
        >
          Link copied!
        </div>
      )}
    </div>
  );
}

export function ItemDetailFooter({
  itemId,
  itemName,
  itemType,
  itemStatus,
  isReporter,
  isAdmin,
  userClaimStatus = null,
  userClaimId = null,
  hasApprovedClaimByOther = false,
  isEnrollmentVerified = true,
}: ItemDetailClientProps) {
  const router = useRouter();
  const [isResolving, setIsResolving] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleResolve = async () => {
    setIsResolving(true);
    setError(null);
    try {
      const res = await fetch(`/api/items/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "resolved" }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to update item");
      }
      setShowConfirmModal(false);
      router.refresh();
    } catch (err: any) {
      setError(err.message || "Failed to resolve item");
    } finally {
      setIsResolving(false);
    }
  };

  const isResolved = itemStatus === "resolved";
  const canResolve = (isReporter || isAdmin) && !isResolved;

  return (
    <>
      <footer className="fixed bottom-0 left-0 right-0 max-w-mobile mx-auto p-4 bg-white/95 backdrop-blur-md border-t border-slate-200/80 z-30">
        <div className="flex flex-col gap-2">
          {error && (
            <div className="p-2 rounded-xl bg-rose-50 text-rose-700 text-xs border border-rose-200 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isResolved ? (
            <div className="flex items-center justify-center gap-2 p-3 rounded-2xl bg-slate-100 text-xs text-slate-600 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>Item Resolved / Recovered</span>
            </div>
          ) : isReporter && itemType === "found" ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-center p-2 rounded-xl bg-blue-50 text-[11px] text-foundit-blue font-medium">
                Your Report: You reported finding this item.
              </div>
              <Button
                variant="primary"
                fullWidth
                size="md"
                onClick={() => setShowConfirmModal(true)}
              >
                Mark as Handed Over / Resolved
              </Button>
            </div>
          ) : isReporter && itemType === "lost" ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-center p-2 rounded-xl bg-amber-50 text-[11px] text-amber-800 font-medium">
                Your Report: You reported losing this item.
              </div>
              <Button
                variant="primary"
                fullWidth
                size="md"
                onClick={() => setShowConfirmModal(true)}
              >
                Mark as Recovered / Resolved
              </Button>
            </div>
          ) : isAdmin ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-center p-2 rounded-xl bg-slate-100 text-[11px] text-slate-600 font-medium">
                Campus Administrator Mode
              </div>
              <div className="flex items-center gap-2">
                <Link href="/admin" className="flex-1">
                  <Button variant="primary" fullWidth size="md">
                    Admin Console
                  </Button>
                </Link>
                {canResolve && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setShowConfirmModal(true)}
                  >
                    Resolve
                  </Button>
                )}
              </div>
            </div>
          ) : itemType === "found" ? (
            userClaimStatus === "pending" ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-center gap-2 p-3 rounded-2xl bg-amber-50 border border-amber-200/70 text-xs text-amber-900 font-medium">
                  <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>Claim Submitted / Pending Review</span>
                </div>
                <Link href="/activity?tab=claims" className="block w-full">
                  <Button variant="secondary" fullWidth size="md">
                    View My Claim in Activity
                  </Button>
                </Link>
              </div>
            ) : userClaimStatus === "approved" ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-center gap-2 p-3 rounded-2xl bg-emerald-50 border border-emerald-200/70 text-xs text-emerald-900 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>Approved / Awaiting Collection</span>
                </div>
                <Link href="/activity?tab=claims" className="block w-full">
                  <Button variant="primary" fullWidth size="md">
                    View Collection Details
                  </Button>
                </Link>
              </div>
            ) : hasApprovedClaimByOther ? (
              <div className="flex items-center justify-center gap-2 p-3 rounded-2xl bg-slate-100 text-xs text-slate-600 font-medium">
                <AlertCircle className="w-4 h-4 text-slate-500 flex-shrink-0" />
                <span>Claim Unavailable / Awaiting Collection</span>
              </div>
            ) : userClaimStatus === "rejected" ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-center gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                  <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  <span>Previous Claim Rejected</span>
                </div>
                <Link href={`/items/${itemId}/claim`} className="block w-full">
                  <Button variant="primary" fullWidth size="lg">
                    Submit New Claim
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {!isEnrollmentVerified && (
                  <div className="flex items-center justify-center gap-1.5 text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1 rounded-xl border border-amber-200/80">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                    <span>Physical ID verification at Room 102 required to claim</span>
                  </div>
                )}
                <Link href={`/items/${itemId}/claim`} className="block w-full">
                  <Button variant="primary" fullWidth size="lg">
                    Claim Item
                  </Button>
                </Link>
              </div>
            )
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-center p-3 rounded-2xl bg-slate-100 text-xs text-slate-500 font-medium">
                This report is for a lost item.
              </div>
              {canResolve && (
                <Button
                  variant="secondary"
                  fullWidth
                  size="md"
                  onClick={() => setShowConfirmModal(true)}
                >
                  Admin: Mark as Resolved
                </Button>
              )}
            </div>
          )}
        </div>
      </footer>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-resolve-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-float border border-slate-100 flex flex-col gap-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <h2 id="confirm-resolve-title" className="font-bold text-slate-900 text-base">
                Mark as Resolved?
              </h2>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to resolve <strong>{itemName}</strong>? This indicates that the item has been recovered or safely handed in.
            </p>

            <div className="flex items-center gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                fullWidth
                onClick={() => setShowConfirmModal(false)}
                disabled={isResolving}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                fullWidth
                onClick={handleResolve}
                disabled={isResolving}
              >
                {isResolving ? (
                  <span className="flex items-center gap-1.5 justify-center">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Resolving...
                  </span>
                ) : (
                  "Confirm Resolution"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
