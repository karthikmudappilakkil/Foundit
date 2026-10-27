import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
import { Item } from "@/models/Item";
import { Claim } from "@/models/Claim";
import { User } from "@/models/User";
import { Notification } from "@/models/Notification";
import mongoose from "mongoose";
import { submitClaimSchema } from "@/lib/validation/schemas";
import { saveSecureUpload, deleteSecureUpload } from "@/lib/storage/upload";
import { safeToIsoString } from "@/lib/data/items";

export async function POST(req: NextRequest) {
  let evidencePhotoStorageKey: string | null = null;

  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Authentication required to submit an ownership claim" },
        { status: 401 }
      );
    }

    // Role check: Administrators cannot submit ownership claims on catalog items
    if (session.role === "admin") {
      return NextResponse.json(
        {
          error:
            "Administrators cannot submit ownership claims on catalog items to prevent conflicts of interest.",
        },
        { status: 403 }
      );
    }

    await connectToDatabase();
    const currentUser = await User.findById(session.userId);
    if (currentUser && currentUser.role === "student") {
      if (!currentUser.isProfileComplete) {
        return NextResponse.json(
          {
            error:
              "Please complete your student profile (department and college roll number) before submitting an ownership claim.",
          },
          { status: 403 }
        );
      }
      if (currentUser.enrollmentStatus !== "in_person_verified") {
        return NextResponse.json(
          {
            error:
              "Physical college ID verification required: Please visit the Lost & Found Office (Room 102) to verify your student enrollment before submitting an ownership claim.",
          },
          { status: 403 }
        );
      }
    }

    const contentType = req.headers.get("content-type") || "";
    let itemId: string = "";
    let descriptionProof: string = "";
    let lossDateLocation: string = "";
    let evidenceFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      itemId = (formData.get("itemId") as string) || "";
      descriptionProof = (formData.get("descriptionProof") as string) || "";
      lossDateLocation = (formData.get("lossDateLocation") as string) || "";
      evidenceFile = formData.get("evidencePhoto") as File | null;
    } else {
      const body = await req.json();
      itemId = body.itemId;
      descriptionProof = body.descriptionProof;
      lossDateLocation = body.lossDateLocation;
    }

    // 1. Validate inputs before storage allocation
    const validation = submitClaimSchema.safeParse({
      itemId,
      descriptionProof,
      lossDateLocation,
    });

    if (!validation.success) {
      const details = validation.error.issues.map((i) => i.message).join(", ");
      return NextResponse.json({ error: details }, { status: 400 });
    }

    await connectToDatabase();

    // 2. Verify item exists
    const item = await Item.findById(validation.data.itemId);
    if (!item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    // 3. Item must be a found item to be claimed
    if (item.type !== "found") {
      return NextResponse.json(
        { error: "Only found items can be claimed by students" },
        { status: 400 }
      );
    }

    // 4. Item must be active (not already resolved)
    if (item.status !== "active") {
      return NextResponse.json(
        { error: "This item has already been reclaimed and resolved" },
        { status: 409 }
      );
    }

    // 5. Finder cannot claim their own reported item
    if (item.reportedBy.toString() === session.userId) {
      return NextResponse.json(
        { error: "You cannot claim an item that you reported finding" },
        { status: 400 }
      );
    }

    // 6. Check if an approved claim already exists for this item
    const approvedClaim = await Claim.findOne({
      itemId: item._id,
      status: "approved",
    });

    if (approvedClaim) {
      if (approvedClaim.claimantId.toString() === session.userId) {
        return NextResponse.json(
          {
            error:
              "Your ownership claim for this item has already been approved and is awaiting collection.",
            existingClaimId: approvedClaim._id.toString(),
            status: "approved",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        {
          error: "This item already has an approved claim awaiting collection.",
          status: "approved",
        },
        { status: 409 }
      );
    }

    // 7. Check if the claimant already has an active claim (pending or approved)
    // Note: Rejected claims do not prevent the claimant from submitting a new claim.
    const existingActiveClaim = await Claim.findOne({
      itemId: item._id,
      claimantId: session.userId,
      status: { $in: ["pending", "approved"] },
    });

    if (existingActiveClaim) {
      return NextResponse.json(
        {
          error: `You already have an active (${existingActiveClaim.status}) claim for this item.`,
          existingClaimId: existingActiveClaim._id.toString(),
          status: existingActiveClaim.status,
        },
        { status: 409 }
      );
    }

    // 8. Store evidence upload only after all business rules pass
    if (evidenceFile && evidenceFile.size > 0) {
      const uploadResult = await saveSecureUpload(evidenceFile, "claims");
      evidencePhotoStorageKey = uploadResult.storageKey;
    }

    // 9. Create the Claim (Strict status separation: item remains 'active')
    // Guaranteed atomic uniqueness enforced by MongoDB partial unique index unique_active_claim_per_claimant_item
    try {
      const claim = await Claim.create({
        itemId: item._id,
        claimantId: session.userId,
        descriptionProof: validation.data.descriptionProof,
        lossDateLocation: validation.data.lossDateLocation || "",
        evidencePhotoStorageKey: evidencePhotoStorageKey || null,
        status: "pending",
      });

      // 10. Create notification for the claimant
      await Notification.create({
        userId: session.userId,
        title: "Ownership Claim Submitted",
        message: `Your ownership claim for '${item.name}' has been registered and is pending admin verification.`,
        link: `/activity`,
        isRead: false,
      });

      return NextResponse.json(
        {
          success: true,
          message: "Ownership claim submitted successfully",
          claimId: claim._id.toString(),
          status: claim.status,
          createdAt: claim.createdAt.toISOString(),
        },
        { status: 201 }
      );
    } catch (dbError: any) {
      // 11. Clean up stored file if database insertion or concurrent conflict occurs
      if (evidencePhotoStorageKey) {
        await deleteSecureUpload(evidencePhotoStorageKey, "claims");
      }

      if (dbError?.code === 11000) {
        return NextResponse.json(
          {
            error:
              "An active or approved claim for this item already exists.",
          },
          { status: 409 }
        );
      }
      throw dbError;
    }
  } catch (error: any) {
    // Safety net: ensure any pending uploaded evidence file is deleted
    if (evidencePhotoStorageKey) {
      await deleteSecureUpload(evidencePhotoStorageKey, "claims");
    }

    return NextResponse.json(
      { error: error?.message || "Failed to submit ownership claim" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/claims - Retrieves claims submitted by the current authenticated student (IDOR protected)
 */
export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    await connectToDatabase();

    // IDOR Protection: Students can strictly query ONLY their own claims
    const query =
      session.role === "admin"
        ? {}
        : { claimantId: new mongoose.Types.ObjectId(session.userId) };

    const claims = await Claim.find(query)
      .populate("itemId", "name category location type status")
      .sort({ createdAt: -1 })
      .lean();

    const sanitizedClaims = claims.map((c: any) => ({
      id: c._id.toString(),
      itemId: c.itemId?._id?.toString() || c.itemId?.toString(),
      itemName: c.itemId?.name || "Item",
      category: c.itemId?.category || "other",
      location: c.itemId?.location || "",
      itemStatus: c.itemId?.status || "active",
      status: c.status,
      lossDateLocation: c.lossDateLocation,
      hasEvidencePhoto: !!c.evidencePhotoStorageKey,
      createdAt: safeToIsoString(c.createdAt),
    }));

    return NextResponse.json({
      success: true,
      count: sanitizedClaims.length,
      claims: sanitizedClaims,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to fetch claims" },
      { status: 500 }
    );
  }
}
