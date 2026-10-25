"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { Stepper } from "@/components/ui/Stepper";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { CategoryIcon } from "@/components/icons/CategoryIcon";
import {
  Calendar,
  MapPin,
  Shield,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Lock,
} from "lucide-react";

const categoryOptions = [
  { value: "electronics", label: "Electronics / Tech" },
  { value: "keys", label: "Keys" },
  { value: "id_cards", label: "ID Cards" },
  { value: "wallets", label: "Wallets & Purses" },
  { value: "water_bottles", label: "Water Bottles" },
  { value: "books", label: "Books & Notebooks" },
  { value: "accessories", label: "Accessories" },
  { value: "other", label: "Other" },
];

export default function ReportLostPage() {
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedItem, setSubmittedItem] = useState<any | null>(null);
  const [profileIncomplete, setProfileIncomplete] = useState(false);
  const [enrollmentUnverified, setEnrollmentUnverified] = useState(false);

  useEffect(() => {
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
              setEnrollmentUnverified(true);
            }
          }
        }
      } catch {}
    }
    checkUser();
  }, []);

  const [formData, setFormData] = useState({
    name: "",
    category: "electronics",
    description: "",
    itemDate: new Date().toISOString().slice(0, 16),
    location: "",
    contactPreference: "College Email",
    secretVerificationData: "",
  });

  const handleNextFromStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!formData.name.trim()) {
      setErrorMessage("Please enter the item name");
      return;
    }
    if (!formData.category) {
      setErrorMessage("Please select a category");
      return;
    }
    if (formData.description.trim().length < 5) {
      setErrorMessage("Please provide a description of at least 5 characters");
      return;
    }
    if (!formData.location.trim()) {
      setErrorMessage("Please specify where you lost the item");
      return;
    }

    setCurrentStep(2);
  };

  const handleNextFromStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentStep(3);
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/reports/lost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name.trim(),
          category: formData.category,
          description: formData.description.trim(),
          location: formData.location.trim(),
          itemDate: formData.itemDate,
          contactPreference: formData.contactPreference,
          secretVerificationData: formData.secretVerificationData.trim() || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to submit report");
      }

      setSubmittedItem(data.item);
    } catch (err: any) {
      setErrorMessage(err?.message || "An unexpected error occurred");
      setIsSubmitting(false);
    }
  };

  // Success view after report creation
  if (submittedItem) {
    return (
      <div className="flex flex-col min-h-screen bg-white">
        <TopAppBar title="Report Submitted" variant="subpage" showBack backHref="/" />

        <main className="p-6 flex flex-col items-center text-center justify-between flex-1 gap-6">
          <div className="flex flex-col items-center mt-8">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Lost Report Active
            </h1>

            <p className="text-xs text-slate-500 mt-2 max-w-xs leading-relaxed">
              Your report for <strong>{submittedItem.name}</strong> is now live in the campus directory. You will be notified immediately when a matching item is found.
            </p>

            <div className="w-full mt-6 p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center gap-3.5 text-left">
              <CategoryIcon category={submittedItem.category} size="md" />
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-semibold text-slate-900 truncate">
                  {submittedItem.name}
                </span>
                <span className="text-xs text-slate-500">
                  Lost · {submittedItem.location}
                </span>
              </div>
            </div>
          </div>

          <div className="w-full flex flex-col gap-2.5 pb-6">
            <Link href={`/items/${submittedItem.id}`} className="w-full">
              <Button variant="primary" fullWidth size="lg">
                View Item Details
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
        title="Report Lost Item"
        showBack
        backHref="/"
        variant="subpage"
        onBack={() => {
          if (currentStep > 1) {
            setCurrentStep(currentStep - 1);
          } else {
            window.location.href = "/";
          }
        }}
      />

      <main className="px-5 py-3 flex flex-col gap-5 flex-1">
        {/* Stepper matching Screen 6 */}
        <Stepper
          currentStep={currentStep}
          totalSteps={3}
          stepLabels={["Item Details", "Identification", "Review"]}
        />

        {profileIncomplete && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <strong className="font-semibold text-amber-900">
                Student Profile Incomplete
              </strong>
              <span className="text-[11px] text-amber-700">
                Please complete your department and college roll number before submitting reports.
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

        {enrollmentUnverified && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <strong className="font-semibold text-amber-950">
                Physical College ID Verification Required
              </strong>
              <span className="text-[11px] text-amber-800">
                To report lost items, visit the Lost &amp; Found Office (Room 102) with your physical student ID card to verify your enrollment.
              </span>
            </div>
            <Link
              href="/profile"
              className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-medium text-[11px] whitespace-nowrap transition-colors"
            >
              View Office
            </Link>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* ─── Step 1: Item Details ─── */}
        {currentStep === 1 && (
          <form onSubmit={handleNextFromStep1} className="flex flex-col gap-4">
            <div className="flex items-center justify-between pb-1 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">1. Item Details</h2>
              <span className="text-[11px] text-slate-400">Step 1 of 3</span>
            </div>

            <Input
              label="Item Name *"
              placeholder="e.g. iPhone 13, Black Leather Wallet"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />

            <Select
              label="Category *"
              options={categoryOptions}
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              required
            />

            <Textarea
              label="Description *"
              placeholder="Provide color, brand, condition, and any distinguishing markings..."
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              required
            />

            <Input
              label="When did you lose it? *"
              type="datetime-local"
              leftIcon={<Calendar className="w-4 h-4 text-slate-400" />}
              value={formData.itemDate}
              onChange={(e) => setFormData({ ...formData, itemDate: e.target.value })}
              required
            />

            <Input
              label="Where did you lose it? *"
              placeholder="e.g. Library 2nd Floor, Main Building, Sports Complex"
              leftIcon={<MapPin className="w-4 h-4 text-slate-400" />}
              value={formData.location}
              onChange={(e) => setFormData({ ...formData, location: e.target.value })}
              required
            />

            <div className="pt-4">
              <Button type="submit" variant="primary" fullWidth size="lg">
                <span>Continue to Step 2</span>
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </form>
        )}

        {/* ─── Step 2: Contact & Identification ─── */}
        {currentStep === 2 && (
          <form onSubmit={handleNextFromStep2} className="flex flex-col gap-4">
            <div className="flex items-center justify-between pb-1 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">
                2. Contact & Identification
              </h2>
              <span className="text-[11px] text-slate-400">Step 2 of 3</span>
            </div>

            <Select
              label="Contact Preference"
              options={[
                { value: "College Email", label: "College Email (Default)" },
                { value: "Campus Safety Desk", label: "In-Person at Campus Safety Desk" },
              ]}
              value={formData.contactPreference}
              onChange={(e) =>
                setFormData({ ...formData, contactPreference: e.target.value })
              }
            />

            <Textarea
              label="Secret Distinguishing Marks / Serial Number (Optional)"
              placeholder="e.g. Serial ending in 9821, engraving on inside, phone wallpaper..."
              rows={3}
              value={formData.secretVerificationData}
              onChange={(e) =>
                setFormData({ ...formData, secretVerificationData: e.target.value })
              }
            />

            {/* Privacy Invariant Banner */}
            <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-100 text-[11px] text-blue-900/80 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-foundit-blue flex-shrink-0 mt-0.5" />
              <span>
                <strong>Confidential Proof:</strong> Distinguishing marks and verification data are stored privately on campus servers with <code>select: false</code> and are never visible to other students in the directory.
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
                <span>Review Details</span>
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

            {/* Preview Card */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <CategoryIcon category={formData.category} size="lg" />
                <div className="flex flex-col min-w-0">
                  <span className="text-base font-bold text-slate-900 truncate">
                    {formData.name}
                  </span>
                  <span className="text-xs text-slate-500 capitalize">
                    {formData.category.replace(/_/g, " ")} · Lost
                  </span>
                </div>
              </div>

              <div className="text-xs text-slate-600 leading-relaxed border-t border-slate-200/60 pt-2.5">
                <p>
                  <strong>Location:</strong> {formData.location}
                </p>
                <p className="mt-1">
                  <strong>Description:</strong> {formData.description}
                </p>
                {formData.secretVerificationData && (
                  <p className="mt-1 text-slate-500 italic">
                    <strong>Private verification marker:</strong> Recorded (Confidential)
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
                disabled={isSubmitting || profileIncomplete || enrollmentUnverified}
                onClick={handleSubmit}
              >
                Submit Lost Report
              </Button>
            </div>
            {enrollmentUnverified && (
              <p className="text-[11px] text-amber-700 text-center mt-2">
                Physical college ID verification required at Room 102 before submitting reports.
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
