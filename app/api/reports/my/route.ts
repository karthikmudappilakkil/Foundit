import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
import mongoose from "mongoose";
import { Item } from "@/models/Item";
import { formatRelativeTime } from "@/lib/utils/format";
import { safeToIsoString } from "@/lib/data/items";

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    if (!mongoose.Types.ObjectId.isValid(session.userId)) {
      return NextResponse.json(
        { error: "Invalid user session" },
        { status: 400 }
      );
    }

    await connectToDatabase();

    const items = await Item.find({
      reportedBy: new mongoose.Types.ObjectId(session.userId),
    })
      .sort({ createdAt: -1 })
      .lean();

    const sanitized = items.map((item: any) => ({
      id: item._id.toString(),
      type: item.type,
      name: item.name,
      category: item.category,
      description: item.description,
      location: item.location,
      itemDate: safeToIsoString(item.itemDate),
      status: item.status,
      relativeTime: formatRelativeTime(item.itemDate || item.createdAt),
      createdAt: safeToIsoString(item.createdAt),
    }));

    return NextResponse.json({
      success: true,
      count: sanitized.length,
      items: sanitized,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to fetch user reports" },
      { status: 500 }
    );
  }
}
