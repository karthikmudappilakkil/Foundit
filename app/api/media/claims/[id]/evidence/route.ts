import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
import { Claim } from "@/models/Claim";
import { readSecureUpload } from "@/lib/storage/upload";
import mongoose from "mongoose";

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

    if (!mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json({ error: "Invalid claim ID" }, { status: 400 });
    }

    await connectToDatabase();

    const claim = await Claim.findById(params.id).select(
      "+evidencePhotoStorageKey"
    );
    if (!claim) {
      return NextResponse.json({ error: "Claim not found" }, { status: 404 });
    }

    // Mandatory Authorization: Only authorized Admins or the permitted claimant may access evidence
    const isPermittedClaimant = session.userId === claim.claimantId.toString();
    const isAdmin = session.role === "admin";

    if (!isPermittedClaimant && !isAdmin) {
      return NextResponse.json(
        {
          error:
            "Forbidden: Claim ownership evidence is confidential and accessible only to administrators and the claimant.",
        },
        { status: 403 }
      );
    }

    if (!claim.evidencePhotoStorageKey) {
      return NextResponse.json(
        { error: "No evidence photo available for this claim" },
        { status: 404 }
      );
    }

    const file = await readSecureUpload(claim.evidencePhotoStorageKey, "claims");
    if (!file) {
      return NextResponse.json(
        { error: "Stored evidence file not found" },
        { status: 404 }
      );
    }

    return new NextResponse(file.buffer as any, {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Cache-Control": "private, no-cache, no-store, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to retrieve claim evidence" },
      { status: 500 }
    );
  }
}
