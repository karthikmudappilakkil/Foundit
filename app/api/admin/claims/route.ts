import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
import { Claim } from "@/models/Claim";
import { Item } from "@/models/Item";
import { User } from "@/models/User";

export async function GET(req: NextRequest) {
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

    await connectToDatabase();
    // Ensure models are registered for populate
    void Item;
    void User;

    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status");

    const query: any = {};
    if (statusParam && ["pending", "approved", "rejected"].includes(statusParam)) {
      query.status = statusParam;
    }

    const claims = await Claim.find(query)
      .populate("claimantId", "name email department year avatarInitials")
      .populate("itemId", "name category location itemDate type status")
      .populate("reviewedBy", "name email avatarInitials")
      .sort({ createdAt: -1 })
      .lean();

    const sanitizedClaims = claims.map((c: any) => {
      const claimant = c.claimantId || {};
      const item = c.itemId || {};
      const reviewer = c.reviewedBy || null;

      return {
        id: c._id.toString(),
        status: c.status,
        descriptionProof: c.descriptionProof,
        lossDateLocation: c.lossDateLocation || "",
        hasEvidencePhoto: !!c.evidencePhotoStorageKey,
        createdAt: c.createdAt ? new Date(c.createdAt).toISOString() : "",
        reviewedAt: c.reviewedAt ? new Date(c.reviewedAt).toISOString() : null,
        adminNotes: c.adminNotes || "",
        reviewer: reviewer
          ? {
              name: reviewer.name,
              email: reviewer.email,
              avatarInitials: reviewer.avatarInitials,
            }
          : null,
        claimant: {
          id: claimant._id?.toString() || "",
          name: claimant.name || "Student Claimant",
          email: claimant.email || "",
          department: claimant.department || "",
          year: claimant.year || "",
          avatarInitials: claimant.avatarInitials || "ST",
        },
        item: {
          id: item._id?.toString() || "",
          name: item.name || "Campus Item",
          category: item.category || "other",
          location: item.location || "",
          itemDate: item.itemDate ? new Date(item.itemDate).toISOString() : "",
          type: item.type || "found",
          status: item.status || "active",
        },
      };
    });

    return NextResponse.json({
      success: true,
      count: sanitizedClaims.length,
      claims: sanitizedClaims,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load admin claims" },
      { status: 500 }
    );
  }
}
