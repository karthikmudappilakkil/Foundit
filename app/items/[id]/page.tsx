import React from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TopAppBar } from "@/components/navigation/TopAppBar";
import { CategoryIcon } from "@/components/icons/CategoryIcon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getItemById } from "@/lib/data/items";
import { getCurrentUser } from "@/lib/auth/demo-auth";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Claim } from "@/models/Claim";
import { formatItemDateTime } from "@/lib/utils/format";
import { ItemShareButton, ItemDetailFooter } from "@/components/ui/ItemDetailClient";
import {
  Calendar,
  MapPin,
  Tag,
  FileText,
  ShieldCheck,
} from "lucide-react";

interface ItemDetailsPageProps {
  params: {
    id: string;
  };
}

export const revalidate = 0;

export default async function ItemDetailsPage({ params }: ItemDetailsPageProps) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect(`/login?returnUrl=${encodeURIComponent(`/items/${params.id}`)}`);
  }

  const item = await getItemById(params.id);
  if (!item) {
    notFound();
  }

  let userClaimStatus: "pending" | "approved" | "rejected" | null = null;
  let userClaimId: string | null = null;
  let hasApprovedClaimByOther = false;

  await connectToDatabase();
  const [userClaim, approvedClaim] = await Promise.all([
    Claim.findOne({ itemId: item.id, claimantId: currentUser.id })
      .sort({ createdAt: -1 })
      .lean(),
    Claim.findOne({ itemId: item.id, status: "approved" }).lean(),
  ]);

  if (userClaim) {
    userClaimStatus = userClaim.status as any;
    userClaimId = userClaim._id.toString();
  }

  if (approvedClaim && approvedClaim.claimantId.toString() !== currentUser.id) {
    hasApprovedClaimByOther = true;
  }

  const isReporter = !!(item.reportedById && currentUser.id === item.reportedById);
  const isAdmin = currentUser.role === "admin";
  const isEnrollmentVerified = isAdmin || currentUser.enrollmentStatus === "in_person_verified";
  const isFoundItem = item.type === "found";
  const formattedDate = formatItemDateTime(item.itemDate);

  return (
    <div className="flex flex-col min-h-screen bg-zinc-50/50">
      {/* Top App Bar with back navigation */}
      <TopAppBar
        variant="subpage"
        showBack
        backHref="/browse"
        actions={<ItemShareButton itemName={item.name} />}
      />

      <main className="max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 md:py-8 flex flex-col md:grid md:grid-cols-12 gap-6 flex-1 pb-32 md:pb-36">
        {/* Left Column: Media & Title */}
        <div className="md:col-span-5 flex flex-col gap-4">
          {/* Large Neutral Placeholder Media Container */}
          {/* MANDATORY PRIVACY: Strictly renders neutral category silhouette, NEVER original item photos to students */}
          <section
            className="w-full flex items-center justify-center py-10 md:py-16 bg-white rounded-2xl border border-zinc-200 shadow-subtle"
            aria-label="Item category illustration"
          >
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-zinc-100 flex items-center justify-center border border-zinc-200">
              <CategoryIcon category={item.category} size="xl" />
            </div>
          </section>

          {/* Item Title and Status Badge */}
          <section className="flex items-start justify-between gap-3 pt-1">
            <div className="flex flex-col gap-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900">
                {item.name}
              </h1>
              <span className="text-xs sm:text-sm text-zinc-600 font-medium">
                Registered ID: {item.id.slice(-8).toUpperCase()}
              </span>
            </div>
            <StatusBadge
              status={item.type === "found" ? "found" : "lost"}
              size="md"
            />
          </section>

          {/* Student Privacy Notice */}
          <section className="hidden md:flex items-start gap-2.5 p-4 rounded-2xl bg-zinc-100/90 border border-zinc-200 text-xs sm:text-sm text-zinc-700 shadow-subtle">
            <ShieldCheck className="w-5 h-5 text-zinc-800 flex-shrink-0 mt-0.5" />
            <span className="leading-relaxed">
              Institutional Privacy: Serial numbers and original photo uploads are restricted to Campus Security Administrators to safeguard against fraud.
            </span>
          </section>
        </div>

        {/* Right Column: Metadata Details */}
        <div className="md:col-span-7 flex flex-col gap-4">
          {/* Item Metadata List in Clean Institutional Card */}
          <section className="bg-white rounded-2xl border border-zinc-200 p-4 sm:p-5 divide-y divide-zinc-100 shadow-subtle">
            {/* Date Row */}
            <div className="flex items-start gap-3.5 py-3.5 first:pt-0">
              <div className="w-9 h-9 rounded-xl bg-zinc-100 flex items-center justify-center text-zinc-700 flex-shrink-0 mt-0.5 shadow-subtle">
                <Calendar className="w-4.5 h-4.5" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-zinc-500 font-bold uppercase tracking-wider">
                  {isFoundItem ? "Date Logged" : "Date Lost"}
                </span>
                <span className="text-sm sm:text-base font-bold text-zinc-900 mt-0.5">
                  {formattedDate}
                </span>
              </div>
            </div>

            {/* Location Row */}
            <div className="flex items-start gap-3.5 py-3.5">
              <div className="w-9 h-9 rounded-xl bg-zinc-100 flex items-center justify-center text-zinc-700 flex-shrink-0 mt-0.5 shadow-subtle">
                <MapPin className="w-4.5 h-4.5" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-zinc-500 font-bold uppercase tracking-wider">Campus Location</span>
                <span className="text-sm sm:text-base font-bold text-zinc-900 mt-0.5">
                  {item.location}
                </span>
              </div>
            </div>

            {/* Category Row */}
            <div className="flex items-start gap-3.5 py-3.5">
              <div className="w-9 h-9 rounded-xl bg-zinc-100 flex items-center justify-center text-zinc-700 flex-shrink-0 mt-0.5 shadow-subtle">
                <Tag className="w-4.5 h-4.5" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-zinc-500 font-bold uppercase tracking-wider">Category</span>
                <span className="text-sm sm:text-base font-bold text-zinc-900 capitalize mt-0.5">
                  {item.category.replace(/_/g, " ")}
                </span>
              </div>
            </div>

            {/* Description Row */}
            <div className="flex items-start gap-3.5 py-3.5 last:pb-0">
              <div className="w-9 h-9 rounded-xl bg-zinc-100 flex items-center justify-center text-zinc-700 flex-shrink-0 mt-0.5 shadow-subtle">
                <FileText className="w-4.5 h-4.5" />
              </div>
              <div className="flex flex-col flex-1">
                <span className="text-xs text-zinc-500 font-bold uppercase tracking-wider">
                  Public Description
                </span>
                <p className="text-sm sm:text-base leading-relaxed text-zinc-800 mt-1 whitespace-pre-wrap">
                  {item.description}
                </p>
              </div>
            </div>
          </section>

          {/* Student Privacy Notice (Mobile view) */}
          <section className="md:hidden flex items-start gap-3 p-3.5 rounded-2xl bg-zinc-100/90 border border-zinc-200 text-xs sm:text-sm text-zinc-700 shadow-subtle">
            <ShieldCheck className="w-4.5 h-4.5 text-zinc-800 flex-shrink-0 mt-0.5" />
            <span className="leading-relaxed">
              Institutional Privacy: Serial numbers and original photo uploads are restricted to Campus Security Administrators to safeguard against fraud.
            </span>
          </section>
        </div>
      </main>

      {/* Contextual Bottom Action Bar */}
      <ItemDetailFooter
        itemId={item.id}
        itemName={item.name}
        itemType={item.type}
        itemStatus={item.status}
        isReporter={isReporter}
        isAdmin={isAdmin}
        userClaimStatus={userClaimStatus}
        userClaimId={userClaimId}
        hasApprovedClaimByOther={hasApprovedClaimByOther}
        isEnrollmentVerified={isEnrollmentVerified}
      />
    </div>
  );
}
