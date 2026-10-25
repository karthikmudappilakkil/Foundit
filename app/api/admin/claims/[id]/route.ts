import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
import { Claim } from "@/models/Claim";
import { Item } from "@/models/Item";
import { User } from "@/models/User";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    if (session.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden: Campus Security Administrator privileges required" },
        { status: 403 }
      );
    }

    if (!mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json({ error: "Invalid claim ID" }, { status: 400 });
    }

    await connectToDatabase();
    void Item;
    void User;

    // Fetch the target claim with evidence key check
    const claim = await Claim.findById(params.id)
      .select("+evidencePhotoStorageKey")
      .populate("claimantId", "name email department year avatarInitials studentId enrollmentStatus")
      .populate("reviewedBy", "name email avatarInitials")
      .lean();

    if (!claim) {
      return NextResponse.json({ error: "Claim not found" }, { status: 404 });
    }

    // Explicitly query the associated item, including secretVerificationData and photoStorageKey for authorized admin review
    const item = await Item.findById(claim.itemId)
      .select("+secretVerificationData +photoStorageKey")
      .populate("reportedBy", "name email")
      .lean();

    if (!item) {
      return NextResponse.json({ error: "Associated item not found" }, { status: 404 });
    }

    // Query any competing pending claims for the same item
    const competingClaims = await Claim.find({
      itemId: item._id,
      _id: { $ne: claim._id },
      status: "pending",
    })
      .populate("claimantId", "name email avatarInitials")
      .sort({ createdAt: 1 })
      .lean();

    const claimant: any = claim.claimantId || {};
    const reviewer: any = claim.reviewedBy || null;
    const reporter: any = item.reportedBy || {};

    return NextResponse.json({
      success: true,
      claim: {
        id: claim._id.toString(),
        status: claim.status,
        descriptionProof: claim.descriptionProof,
        lossDateLocation: claim.lossDateLocation || "",
        hasEvidencePhoto: !!claim.evidencePhotoStorageKey,
        createdAt: claim.createdAt ? new Date(claim.createdAt).toISOString() : "",
        reviewedAt: claim.reviewedAt ? new Date(claim.reviewedAt).toISOString() : null,
        adminNotes: claim.adminNotes || "",
      },
      claimant: {
        id: claimant._id?.toString() || "",
        name: claimant.name || "Student Claimant",
        email: claimant.email || "",
        department: claimant.department || "",
        year: claimant.year || "",
        studentId: claimant.studentId || "",
        enrollmentStatus: claimant.enrollmentStatus || "unverified",
        avatarInitials: claimant.avatarInitials || "ST",
      },
      reviewer: reviewer
        ? {
            name: reviewer.name,
            email: reviewer.email,
            avatarInitials: reviewer.avatarInitials,
          }
        : null,
      item: {
        id: item._id.toString(),
        name: item.name,
        category: item.category,
        location: item.location,
        description: item.description,
        itemDate: item.itemDate ? new Date(item.itemDate).toISOString() : "",
        type: item.type,
        status: item.status,
        hasOriginalPhoto: !!item.photoStorageKey,
        // Confidential verification data: returned strictly to authorized administrators on this review endpoint
        secretVerificationData: item.secretVerificationData || null,
        reportedBy: {
          name: reporter.name || "Reporter",
          email: reporter.email || "",
        },
      },
      competingClaimsCount: competingClaims.length,
      competingClaims: competingClaims.map((cc: any) => ({
        id: cc._id.toString(),
        claimantName: cc.claimantId?.name || "Other Claimant",
        claimantEmail: cc.claimantId?.email || "",
        avatarInitials: cc.claimantId?.avatarInitials || "ST",
        descriptionProof: cc.descriptionProof,
        createdAt: cc.createdAt ? new Date(cc.createdAt).toISOString() : "",
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load claim review details" },
      { status: 500 }
    );
  }
}
