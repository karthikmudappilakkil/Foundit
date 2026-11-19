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
        className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-600 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-900 transition-colors"
        aria-label="Share item link"
        title="Share item link"
      >
        {copied ? (
          <Check className="w-4 h-4 text-zinc-900" />
        ) : (
          <Share2 className="w-4 h-4 text-zinc-700" />
        )}
      </button>
      {copied && (
        <div
          role="status"
          className="absolute right-0 top-10 whitespace-nowrap px-2 py-1 rounded-lg bg-zinc-900 text-white text-[11px] font-medium shadow-subtle animate-fadeIn z-50"
        >
          Link copied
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
      <footer className="fixed bottom-0 left-0 right-0 p-4 bg-white/95 backdrop-blur-md border-t border-zinc-200 z-30 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="max-w-4xl mx-auto w-full flex flex-col gap-2">
          {error && (
            <div className="p-2 rounded-xl bg-zinc-100 text-zinc-900 text-xs border border-zinc-300 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isResolved ? (
            <div className="flex items-center justify-center gap-2 p-3 rounded-xl bg-zinc-100 text-xs sm:text-sm text-zinc-800 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-zinc-900 flex-shrink-0" />
              <span>Item Resolved / Handed Over</span>
            </div>
          ) : isReporter && itemType === "found" ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-center p-2 rounded-xl bg-zinc-100 text-xs sm:text-sm text-zinc-700 font-semibold">
                Reporter: You logged finding this item.
              </div>
              <Button
                variant="primary"
                fullWidth
                size="md"
                onClick={() => setShowConfirmModal(true)}
              >
                Mark Handed Over / Resolved
              </Button>
            </div>
          ) : isReporter && itemType === "lost" ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-center p-2 rounded-xl bg-zinc-100 text-xs sm:text-sm text-zinc-700 font-semibold">
                Reporter: You reported losing this item.
              </div>
              <Button
                variant="primary"
                fullWidth
                size="md"
                onClick={() => setShowConfirmModal(true)}
              >
                Mark Recovered / Resolved
              </Button>
            </div>
          ) : isAdmin ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-center p-2 rounded-xl bg-zinc-100 text-xs sm:text-sm text-zinc-700 font-semibold">
                Campus Security Admin Console
              </div>
              <div className="flex items-center gap-2">
                <Link href="/admin" className="flex-1">
                  <Button variant="primary" fullWidth size="md">
                    Admin Dashboard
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
                <div className="flex items-center justify-center gap-2 p-2.5 rounded-xl bg-zinc-100 border border-zinc-200 text-xs sm:text-sm text-zinc-800 font-semibold">
                  <Clock className="w-4 h-4 text-zinc-700 flex-shrink-0" />
                  <span>Claim Submitted · Pending Verification</span>
                </div>
                <Link href="/activity?tab=claims" className="block w-full">
                  <Button variant="secondary" fullWidth size="md">
                    View My Claim
                  </Button>
                </Link>
              </div>
            ) : userClaimStatus === "approved" ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-center gap-2 p-2.5 rounded-xl bg-zinc-900 text-xs sm:text-sm text-white font-bold">
                  <CheckCircle2 className="w-4 h-4 text-white flex-shrink-0" />
                  <span>Claim Approved · Ready for Collection</span>
                </div>
                <Link href="/activity?tab=claims" className="block w-full">
                  <Button variant="primary" fullWidth size="md">
                    Collection Instructions
                  </Button>
                </Link>
              </div>
            ) : hasApprovedClaimByOther ? (
              <div className="flex items-center justify-center gap-2 p-3 rounded-xl bg-zinc-100 text-xs sm:text-sm text-zinc-700 font-semibold">
                <AlertCircle className="w-4 h-4 text-zinc-600 flex-shrink-0" />
                <span>Claim Unavailable · Under Collection</span>
              </div>
            ) : userClaimStatus === "rejected" ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-center gap-2 p-2 rounded-xl bg-zinc-100 border border-zinc-300 text-xs sm:text-sm text-zinc-800 font-semibold">
                  <AlertCircle className="w-4 h-4 text-zinc-700 flex-shrink-0" />
                  <span>Prior Claim Declined</span>
                </div>
                <Link href={`/items/${itemId}/claim`} className="block w-full">
                  <Button variant="primary" fullWidth size="lg">
                    Submit New Claim
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {!isEnrollmentVerified && (
                  <div className="flex items-center justify-center gap-1.5 text-xs text-zinc-700 bg-zinc-100 px-3 py-1.5 rounded-xl border border-zinc-200 font-medium">
                    <AlertCircle className="w-4 h-4 text-zinc-800 flex-shrink-0" />
                    <span>In-person student ID verification required for release</span>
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
              <div className="flex items-center justify-center p-2.5 rounded-xl bg-zinc-100 text-xs sm:text-sm text-zinc-600 font-medium">
                This report is for a lost item.
              </div>
              {canResolve && (
                <Button
                  variant="secondary"
                  fullWidth
                  size="md"
                  onClick={() => setShowConfirmModal(true)}
                >
                  Mark as Resolved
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fadeIn"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-subtle border border-zinc-200 flex flex-col gap-4">
            <div className="flex items-center gap-2 border-b border-zinc-100 pb-3">
              <CheckCircle2 className="w-5 h-5 text-zinc-900" />
              <h2 id="confirm-resolve-title" className="font-bold text-zinc-900 text-base">
                Confirm Resolution
              </h2>
            </div>

            <p className="text-xs text-zinc-600 leading-relaxed">
              Are you sure you want to resolve <strong>{itemName}</strong>? This records that the item has been recovered or handed over.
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
                    Updating...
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
