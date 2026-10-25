import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
import { Item } from "@/models/Item";
import { readSecureUpload } from "@/lib/storage/upload";
import mongoose from "mongoose";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSession();

    // Mandatory Authorization: Original found item photos are strictly restricted to Admins
    if (!session?.userId || session.role !== "admin") {
      return NextResponse.json(
        {
          error:
            "Forbidden: Original lost and found item photos are accessible only to authorized administrators.",
        },
        { status: 403 }
      );
    }

    if (!mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json({ error: "Invalid item ID" }, { status: 400 });
    }

    await connectToDatabase();

    const item = await Item.findById(params.id).select("+photoStorageKey");
    if (!item || !item.photoStorageKey) {
      return NextResponse.json(
        { error: "No photo available for this item" },
        { status: 404 }
      );
    }

    const file = await readSecureUpload(item.photoStorageKey, "items");
    if (!file) {
      return NextResponse.json(
        { error: "Stored photo file not found" },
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
      { error: error?.message || "Failed to retrieve item photo" },
      { status: 500 }
    );
  }
}
