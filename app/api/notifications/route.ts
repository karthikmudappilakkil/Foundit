import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
import { Notification } from "@/models/Notification";

/**
 * GET /api/notifications - List notifications for the authenticated user (IDOR scoped)
 */
export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Authentication required to view notifications" },
        { status: 401 }
      );
    }

    await connectToDatabase();

    // IDOR Protection: Query strictly isolated by authenticated user ID
    const notifications = await Notification.find({ userId: session.userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const unreadCount = await Notification.countDocuments({
      userId: session.userId,
      isRead: false,
    });

    const sanitized = notifications.map((n: any) => ({
      id: n._id.toString(),
      title: n.title,
      message: n.message,
      link: n.link || "",
      isRead: Boolean(n.isRead),
      createdAt: n.createdAt.toISOString(),
    }));

    return NextResponse.json({
      success: true,
      count: sanitized.length,
      unreadCount,
      notifications: sanitized,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to fetch notifications" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/notifications - Mark all unread notifications as read for current user
 */
export async function POST() {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    await connectToDatabase();

    const result = await Notification.updateMany(
      { userId: session.userId, isRead: false },
      { isRead: true }
    );

    return NextResponse.json({
      success: true,
      message: "All notifications marked as read",
      modifiedCount: result.modifiedCount,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to update notifications" },
      { status: 500 }
    );
  }
}
