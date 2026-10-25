import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
import { Notification } from "@/models/Notification";
import mongoose from "mongoose";

/**
 * PATCH /api/notifications/[id]/read - Atomically marks a specific notification as read
 * Scoped strictly to BOTH the notification ID and the authenticated user's ID to prevent IDOR / BOLA.
 */
export async function PATCH(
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
      return NextResponse.json(
        { error: "Invalid notification ID" },
        { status: 400 }
      );
    }

    await connectToDatabase();

    // Atomic update scoped strictly to BOTH _id and userId
    const updated = await Notification.findOneAndUpdate(
      { _id: params.id, userId: session.userId },
      { $set: { isRead: true } },
      { new: true }
    );

    if (!updated) {
      // Returns 404 if notification doesn't exist OR belongs to another user
      return NextResponse.json(
        { error: "Notification not found or access denied" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Notification marked as read",
      notification: {
        id: updated._id.toString(),
        isRead: updated.isRead,
        title: updated.title,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to update notification status" },
      { status: 500 }
    );
  }
}
