"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { Stepper } from "@/components/ui/Stepper";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { CategoryIcon } from "@/components/icons/CategoryIcon";
import {
  Upload,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Shield,
  FileImage,
  Lock,
  Loader2,
} from "lucide-react";
import { SerializedItem } from "@/lib/data/items";

export default function SubmitClaimPage() {
  const params = useParams();
  const router = useRouter();
  const itemId = params.id as string;

  const [item, setItem] = useState<SerializedItem | null>(null);
  const [isLoadingItem, setIsLoadingItem] = useState(true);
  const [itemError, setItemError] = useState<string | null>(null);
  const [claimBlocked, setClaimBlocked] = useState<{
    reason: "pending" | "approved" | "approved_by_other" | "reporter" | "resolved" | "admin" | "not_found_type" | "enrollment_unverified";
    message: string;
  } | null>(null);

  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedClaim, setSubmittedClaim] = useState<any | null>(null);
  const [profileIncomplete, setProfileIncomplete] = useState(false);

  const [descriptionProof, setDescriptionProof] = useState("");
  const [lossDateLocation, setLossDateLocation] = useState("");
  const [identifyingMarkers, setIdentifyingMarkers] = useState("");
  const [evidencePhoto, setEvidencePhoto] = useState<File | null>(null);

  // Fetch the item details and user status
  useEffect(() => {
    async function loadItem() {
      try {
        const res = await fetch(`/api/items/${itemId}`);
        if (!res.ok) {
          throw new Error("Item not found or unavailable for claim");
        }
        const data = await res.json();
        setItem(data.item);

        if (data.item?.type !== "found") {
          setClaimBlocked({
            reason: "not_found_type",
            message: "Only found items can be claimed as lost property.",
          });
        } else if (data.item?.status === "resolved") {
          setClaimBlocked({
            reason: "resolved",
            message: "This item has already been reclaimed and marked as resolved.",
          });
        } else if (data.claimState) {
          if (data.claimState.isAdmin) {
            setClaimBlocked({
              reason: "admin",
              message: "Campus administrators cannot submit ownership claims on catalog items.",
            });
          } else if (data.claimState.isReporter) {
            setClaimBlocked({
              reason: "reporter",
              message: "You reported finding this item and cannot submit an ownership claim on it.",
            });
          } else if (data.claimState.userClaimStatus === "pending") {
            setClaimBlocked({
              reason: "pending",
              message: "You already have an active claim pending admin review for this item.",
            });
          } else if (data.claimState.userClaimStatus === "approved") {
            setClaimBlocked({
              reason: "approved",
              message: "Your ownership claim for this item has already been approved and is awaiting collection.",
            });
          } else if (data.claimState.hasApprovedClaimByOther) {
            setClaimBlocked({
              reason: "approved_by_other",
              message: "This item already has an approved claim awaiting collection by another student.",
            });
          }
        }
      } catch (err: any) {
        setItemError(err.message || "Failed to load item");
      } finally {
        setIsLoadingItem(false);
      }
    }

    async function checkUser() {
      try {
        const res = await fetch("/api/auth/me");
        if (res.ok) {
          const data = await res.json();
          if (data.user?.role === "student") {
            if (!data.user?.isProfileComplete) {
              setProfileIncomplete(true);
            }
            if (data.user?.enrollmentStatus !== "in_person_verified") {
              setClaimBlocked({
                reason: "enrollment_unverified",
                message:
                  "Physical College ID Verification Required: To submit ownership claims, please visit the Lost & Found Office (Room 102) with your physical student ID card to verify your enrollment.",
              });
            }
          }
        }
      } catch {}
    }

    if (itemId) {
      loadItem();
    }
    checkUser();
  }, [itemId]);

  const handleNextFromStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (descriptionProof.trim().length < 10) {
      setErrorMessage(
        "Please provide at least 10 characters describing your item in detail"
      );
      return;
    }

    setCurrentStep(2);
  };

  const handleNextFromStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentStep(3);
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setErrorMessage("Evidence photo exceeds maximum allowed limit of 5 MB");
        return;
      }
      setEvidencePhoto(file);
      setErrorMessage(null);
    }
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const fullProofDescription = identifyingMarkers.trim()
        ? `${descriptionProof.trim()}\n\n[Verification Markers]: ${identifyingMarkers.trim()}`
        : descriptionProof.trim();

      const formPayload = new FormData();
      formPayload.append("itemId", itemId);
      formPayload.append("descriptionProof", fullProofDescription);
      if (lossDateLocation.trim()) {
        formPayload.append("lossDateLocation", lossDateLocation.trim());
      }
      if (evidencePhoto) {
        formPayload.append("evidencePhoto", evidencePhoto);
      }

      const res = await fetch("/api/claims", {
        method: "POST",
        body: formPayload,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to submit ownership claim");
      }

      setSubmittedClaim(data);
    } catch (err: any) {
      setErrorMessage(err.message || "An unexpected error occurred");
      setIsSubmitting(false);
    }
  };

  if (isLoadingItem) {
    return (
      <div className="flex flex-col min-h-screen bg-white">
        <TopAppBar title="Submit Ownership Claim" variant="subpage" showBack backHref="/browse" />
        <div className="flex flex-col items-center justify-center flex-1 py-16 gap-3 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-foundit-blue" />
          <span className="text-xs">Loading item verification data...</span>
        </div>
      </div>
    );
  }

  if (itemError || !item) {
    return (
      <div className="flex flex-col min-h-screen bg-white">
        <TopAppBar title="Item Not Found" variant="subpage" showBack backHref="/browse" />
        <div className="p-6 flex flex-col items-center justify-center flex-1 text-center gap-4">
          <AlertCircle className="w-10 h-10 text-rose-500" />
          <h2 className="text-lg font-bold text-slate-900">Unavailable for Claim</h2>
          <p className="text-xs text-slate-500 max-w-xs">{itemError || "This item could not be retrieved."}</p>
          <Link href="/browse">
            <Button variant="primary">Back to Browse</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (claimBlocked) {
    return (
      <div className="flex flex-col min-h-screen bg-white">
        <TopAppBar title="Ownership Claim" variant="subpage" showBack backHref={`/items/${itemId}`} />
        <main className="p-6 flex flex-col items-center text-center justify-center flex-1 gap-5">
          <div className="w-16 h-16 rounded-full bg-amber-50 flex items-center justify-center text-amber-600">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Claim Unavailable
          </h2>
          <p className="text-xs text-slate-600 max-w-xs leading-relaxed">
            {claimBlocked.message}
          </p>
          <div className="flex flex-col gap-2.5 w-full max-w-xs pt-4">
            {claimBlocked.reason === "pending" || claimBlocked.reason === "approved" ? (
              <Link href="/activity?tab=claims" className="w-full">
                <Button variant="primary" fullWidth size="md">
                  View My Claims in Activity
                </Button>
              </Link>
            ) : null}
            {claimBlocked.reason === "enrollment_unverified" ? (
              <Link href="/profile" className="w-full">
                <Button variant="primary" fullWidth size="md">
                  View Room 102 Verification Instructions
                </Button>
              </Link>
            ) : null}
            <Link href={`/items/${itemId}`} className="w-full">
              <Button variant="secondary" fullWidth size="md">
                Back to Item Details
              </Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  // Success view
  if (submittedClaim) {
    return (
      <div className="flex flex-col min-h-screen bg-white">
        <TopAppBar title="Claim Submitted" variant="subpage" showBack backHref={`/items/${item.id}`} />

        <main className="p-6 flex flex-col items-center text-center justify-between flex-1 gap-6">
          <div className="flex flex-col items-center mt-8">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Claim Pending Review
            </h1>

            <p className="text-xs text-slate-500 mt-2 max-w-xs leading-relaxed">
              Your ownership claim for <strong>{item.name}</strong> has been registered with campus safety administrators.
            </p>

            <div className="w-full mt-6 p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center gap-3.5 text-left">
              <CategoryIcon category={item.category} size="md" />
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-semibold text-slate-900 truncate">
                  {item.name}
                </span>
                <span className="text-xs text-slate-500">
                  Status: <strong className="text-amber-600 font-semibold">Pending Verification</strong>
                </span>
              </div>
            </div>

            <div className="w-full mt-3 p-3.5 rounded-2xl bg-blue-50/70 border border-blue-100 text-[11px] text-blue-900/80 text-left flex items-start gap-2">
              <Shield className="w-4 h-4 text-foundit-blue flex-shrink-0 mt-0.5" />
              <span>
                Campus administrators will cross-reference your answers with the item. You will be notified once a determination is made.
              </span>
            </div>
          </div>

          <div className="w-full flex flex-col gap-2.5 pb-6">
            <Link href="/activity" className="w-full">
              <Button variant="primary" fullWidth size="lg">
                View My Claims
              </Button>
            </Link>

            <Link href="/" className="w-full">
              <Button variant="secondary" fullWidth size="md">
                Return to Home
              </Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <TopAppBar
        title="Submit Ownership Claim"
        showBack
        backHref={`/items/${item.id}`}
        variant="subpage"
        onBack={() => {
          if (currentStep > 1) {
            setCurrentStep(currentStep - 1);
          } else {
            router.push(`/items/${item.id}`);
          }
        }}
      />

      <main className="px-5 py-3 flex flex-col gap-5 flex-1">
        {/* Stepper matching Screen 5 */}
        <Stepper
          currentStep={currentStep}
          totalSteps={3}
          stepLabels={["Claim Details", "Verification", "Review"]}
        />

        {profileIncomplete && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <strong className="font-semibold text-amber-900">
                Student Profile Incomplete
              </strong>
              <span className="text-[11px] text-amber-700">
                Please complete your department and college roll number before submitting ownership claims.
              </span>
            </div>
            <Link
              href="/profile?onboarding=true"
              className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-medium text-[11px] whitespace-nowrap transition-colors"
            >
              Update Profile
            </Link>
          </div>
        )}

        {/* Target item indicator banner */}
        <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100">
          <CategoryIcon category={item.category} size="sm" />
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-bold text-slate-900 truncate">
              Claiming: {item.name}
            </span>
            <span className="text-[11px] text-slate-400">
              Found at {item.location}
            </span>
          </div>
        </div>

        {errorMessage && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* ─── Step 1: Your Claim Details matching Screen 5 ─── */}
        {currentStep === 1 && (
          <form onSubmit={handleNextFromStep1} className="flex flex-col gap-4">
            <div className="flex items-center justify-between pb-1 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">
                1. Your Claim Details
              </h2>
              <span className="text-[11px] text-slate-400">Step 1 of 3</span>
            </div>

            <Textarea
              label="Describe your item *"
              placeholder="Provide specific details about the item. (e.g. model, color, stickers, accessories, etc.)"
              rows={4}
              value={descriptionProof}
              onChange={(e) => setDescriptionProof(e.target.value)}
              required
            />

            <Input
              label="Where and when did you lose it? (Optional)"
              placeholder="Tell us when and where you think you lost it."
              value={lossDateLocation}
              onChange={(e) => setLossDateLocation(e.target.value)}
            />

            {/* Optional Pre-loss Photo Upload matching Screen 5 */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-800">
                Upload a previous photo (optional)
              </label>

              <label className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/70 hover:bg-slate-100/50 cursor-pointer transition-colors text-center">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
                {evidencePhoto ? (
                  <div className="flex items-center gap-2 text-foundit-blue text-xs font-semibold">
                    <FileImage className="w-5 h-5 text-foundit-blue" />
                    <span>{evidencePhoto.name}</span>
                    <span className="text-slate-400 text-[10px]">
                      ({(evidencePhoto.size / 1024).toFixed(0)} KB)
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="w-10 h-10 rounded-full bg-blue-50 text-foundit-blue flex items-center justify-center mb-2">
                      <Upload className="w-5 h-5" />
                    </div>
                    <span className="text-xs text-slate-500 mb-1 leading-snug max-w-xs">
                      Add a photo from before it was lost <br />
                      <strong className="text-slate-700">(only visible to administrators)</strong>
                    </span>
                    <span className="text-xs font-semibold text-foundit-blue hover:underline mt-1">
                      Choose Photo
                    </span>
                  </>
                )}
              </label>
            </div>

            <div className="pt-4">
              <Button type="submit" variant="primary" fullWidth size="lg">
                <span>Next</span>
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </form>
        )}

        {/* ─── Step 2: Verification Questions ─── */}
        {currentStep === 2 && (
          <form onSubmit={handleNextFromStep2} className="flex flex-col gap-4">
            <div className="flex items-center justify-between pb-1 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">
                2. Ownership Verification Proof
              </h2>
              <span className="text-[11px] text-slate-400">Step 2 of 3</span>
            </div>

            <Textarea
              label="Distinguishing Markers / Contents / Serial Number"
              placeholder="e.g. Scratches, brand of case, specific cards inside wallet, lock screen hint..."
              rows={3}
              value={identifyingMarkers}
              onChange={(e) => setIdentifyingMarkers(e.target.value)}
            />

            <div className="p-3.5 rounded-2xl bg-slate-100 border border-slate-200/80 text-[11px] text-slate-600 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-slate-700 flex-shrink-0 mt-0.5" />
              <span>
                <strong>Confidential Verification:</strong> Answers are checked on the server and are strictly never sent to the browser or made public.
              </span>
            </div>

            <div className="flex gap-2.5 pt-4">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => setCurrentStep(1)}
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                <span>Back</span>
              </Button>

              <Button type="submit" variant="primary" fullWidth size="lg">
                <span>Review Claim</span>
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </form>
        )}

        {/* ─── Step 3: Review & Submit ─── */}
        {currentStep === 3 && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between pb-1 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">3. Review & Submit</h2>
              <span className="text-[11px] text-slate-400">Step 3 of 3</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <CategoryIcon category={item.category} size="lg" />
                <div className="flex flex-col min-w-0">
                  <span className="text-base font-bold text-slate-900 truncate">
                    {item.name}
                  </span>
                  <span className="text-xs text-slate-500 capitalize">
                    {item.category.replace(/_/g, " ")} · Found Item
                  </span>
                </div>
              </div>

              <div className="text-xs text-slate-600 leading-relaxed border-t border-slate-200/60 pt-2.5">
                <p>
                  <strong>Claimant Statement:</strong> {descriptionProof}
                </p>
                {lossDateLocation && (
                  <p className="mt-1">
                    <strong>Estimated Loss Location/Time:</strong> {lossDateLocation}
                  </p>
                )}
                {evidencePhoto && (
                  <p className="mt-1 text-emerald-700 font-medium">
                    ✓ Pre-loss photo evidence attached (Private Admin Access)
                  </p>
                )}
              </div>
            </div>

            <div className="flex gap-2.5 pt-4">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => setCurrentStep(2)}
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                <span>Back</span>
              </Button>

              <Button
                type="button"
                variant="primary"
                fullWidth
                size="lg"
                isLoading={isSubmitting}
                onClick={handleSubmit}
              >
                Submit Ownership Claim
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
