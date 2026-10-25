import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
import { Item } from "@/models/Item";
import { formatRelativeTime } from "@/lib/utils/format";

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

    const items = await Item.find({ reportedBy: session.userId })
      .sort({ createdAt: -1 })
      .lean();

    const sanitized = items.map((item: any) => ({
      id: item._id.toString(),
      type: item.type,
      name: item.name,
      category: item.category,
      description: item.description,
      location: item.location,
      itemDate: new Date(item.itemDate).toISOString(),
      status: item.status,
      relativeTime: formatRelativeTime(item.itemDate || item.createdAt),
      createdAt: new Date(item.createdAt).toISOString(),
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
