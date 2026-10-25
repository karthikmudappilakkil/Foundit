import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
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
    void User;

    const { searchParams } = new URL(req.url);
    const typeParam = searchParams.get("type");
    const statusParam = searchParams.get("status");
    const queryParam = searchParams.get("q");

    const filter: any = {};
    if (typeParam && ["lost", "found"].includes(typeParam)) {
      filter.type = typeParam;
    }
    if (statusParam && ["active", "resolved"].includes(statusParam)) {
      filter.status = statusParam;
    }
    if (queryParam && queryParam.trim()) {
      const q = queryParam.trim();
      filter.$or = [
        { name: { $regex: q, $options: "i" } },
        { location: { $regex: q, $options: "i" } },
        { description: { $regex: q, $options: "i" } },
      ];
    }

    const items = await Item.find(filter)
      .select("+photoStorageKey")
      .populate("reportedBy", "name email avatarInitials")
      .sort({ createdAt: -1 })
      .lean();

    const sanitizedItems = items.map((item: any) => {
      const reporter = item.reportedBy || {};
      return {
        id: item._id.toString(),
        name: item.name,
        category: item.category,
        type: item.type,
        status: item.status,
        location: item.location,
        description: item.description,
        itemDate: item.itemDate ? new Date(item.itemDate).toISOString() : "",
        createdAt: item.createdAt ? new Date(item.createdAt).toISOString() : "",
        hasOriginalPhoto: !!item.photoStorageKey,
        reporter: {
          id: reporter._id?.toString() || "",
          name: reporter.name || "Campus Reporter",
          email: reporter.email || "",
          avatarInitials: reporter.avatarInitials || "CR",
        },
      };
    });

    return NextResponse.json({
      success: true,
      count: sanitizedItems.length,
      items: sanitizedItems,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load admin items" },
      { status: 500 }
    );
  }
}
