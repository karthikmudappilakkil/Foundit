import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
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
  ShieldAlert,
} from "lucide-react";

interface ItemDetailsPageProps {
  params: {
    id: string;
  };
}

export const revalidate = 0;

export default async function ItemDetailsPage({ params }: ItemDetailsPageProps) {
  const [item, currentUser] = await Promise.all([
    getItemById(params.id),
    getCurrentUser(),
  ]);

  if (!item) {
    notFound();
  }

  let userClaimStatus: "pending" | "approved" | "rejected" | null = null;
  let userClaimId: string | null = null;
  let hasApprovedClaimByOther = false;

  if (currentUser) {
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
  }

  const isReporter = !!(currentUser && item.reportedById && currentUser.id === item.reportedById);
  const isAdmin = currentUser?.role === "admin";
  const isEnrollmentVerified = isAdmin || currentUser?.enrollmentStatus === "in_person_verified";
  const isFoundItem = item.type === "found";
  const formattedDate = formatItemDateTime(item.itemDate);

  return (
    <div className="flex flex-col min-h-screen bg-white">
      {/* Top App Bar with back arrow and options menu matching Screen 4 */}
      <TopAppBar
        variant="subpage"
        showBack
        backHref="/browse"
        actions={<ItemShareButton itemName={item.name} />}
      />

      <main className="px-5 py-3 flex flex-col gap-6 flex-1 pb-28">
        {/* Large Neutral Placeholder Media Container matching Screen 4 */}
        {/* MANDATORY PRIVACY: Strictly renders neutral category silhouette, NEVER original item photos */}
        <section
          className="w-full flex items-center justify-center py-8 bg-slate-50/80 rounded-3xl border border-slate-100"
          aria-label="Item category illustration"
        >
          <div className="w-36 h-36 rounded-3xl bg-slate-100 flex items-center justify-center shadow-subtle border border-slate-200/60">
            <CategoryIcon category={item.category} size="xl" />
          </div>
        </section>

        {/* Item Title and Status Badge matching Screen 4 */}
        <section className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {item.name}
          </h1>
          <StatusBadge
            status={item.type === "found" ? "found" : "lost"}
            className="text-xs px-3 py-1 font-semibold"
          />
        </section>

        {/* Item Metadata List matching Screen 4 */}
        <section className="flex flex-col divide-y divide-slate-100 border-y border-slate-100">
          {/* Date Row */}
          <div className="flex items-start gap-3.5 py-3.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 flex-shrink-0 mt-0.5">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-slate-400 font-medium">
                {isFoundItem ? "Found on" : "Lost on"}
              </span>
              <span className="text-sm font-semibold text-slate-800 mt-0.5">
                {formattedDate}
              </span>
            </div>
          </div>

          {/* Location Row */}
          <div className="flex items-start gap-3.5 py-3.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 flex-shrink-0 mt-0.5">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-slate-400 font-medium">Location</span>
              <span className="text-sm font-semibold text-slate-800 mt-0.5">
                {item.location}
              </span>
            </div>
          </div>

          {/* Category Row */}
          <div className="flex items-start gap-3.5 py-3.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 flex-shrink-0 mt-0.5">
              <Tag className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-slate-400 font-medium">Category</span>
              <span className="text-sm font-semibold text-slate-800 capitalize mt-0.5">
                {item.category.replace(/_/g, " ")}
              </span>
            </div>
          </div>

          {/* Description Row */}
          <div className="flex items-start gap-3.5 py-3.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 flex-shrink-0 mt-0.5">
              <FileText className="w-4 h-4" />
            </div>
            <div className="flex flex-col flex-1">
              <span className="text-xs text-slate-400 font-medium">
                Description
              </span>
              <p className="text-xs leading-relaxed text-slate-700 mt-1 whitespace-pre-wrap">
                {item.description}
              </p>
            </div>
          </div>
        </section>

        {/* Student Privacy Notice */}
        <section className="flex items-center gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-100 text-[11px] text-slate-500">
          <ShieldAlert className="w-4 h-4 text-slate-400 flex-shrink-0" />
          <span>
            To prevent false claims, original item photos and serial numbers are kept strictly confidential by campus administrators.
          </span>
        </section>
      </main>

      {/* Contextual Bottom Action Bar matching Screen 4 and user role */}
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
