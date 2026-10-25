import { NextRequest, NextResponse } from "next/server";
import { getBrowseItems } from "@/lib/data/items";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get("q") || undefined;
    const category = searchParams.get("category") || undefined;
    const type = (searchParams.get("type") as "lost" | "found" | "all") || undefined;
    const status = (searchParams.get("status") as "active" | "resolved" | "all") || undefined;

    const items = await getBrowseItems({
      query,
      category,
      type,
      status,
    });

    return NextResponse.json({
      success: true,
      count: items.length,
      items,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to fetch items" },
      { status: 500 }
    );
  }
}
