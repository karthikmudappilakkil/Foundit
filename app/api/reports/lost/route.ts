import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
import { Item } from "@/models/Item";
import { User } from "@/models/User";
import { Notification } from "@/models/Notification";
import { reportLostSchema } from "@/lib/validation/schemas";
import { formatRelativeTime } from "@/lib/utils/format";

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json(
        { error: "Authentication required to report an item" },
        { status: 401 }
      );
    }

    await connectToDatabase();
    const currentUser = await User.findById(session.userId);
    if (currentUser && currentUser.role === "student") {
      if (!currentUser.isProfileComplete) {
        return NextResponse.json(
          {
            error:
              "Please complete your student profile (department and college roll number) before reporting items.",
          },
          { status: 403 }
        );
      }
      if (currentUser.enrollmentStatus !== "in_person_verified") {
        return NextResponse.json(
          {
            error:
              "Physical college ID verification required: Please visit the Lost & Found Office (Room 102) to verify your student enrollment before reporting lost items.",
          },
          { status: 403 }
        );
      }
    }

    const body = await req.json();
    const validation = reportLostSchema.safeParse(body);

    if (!validation.success) {
      const details = validation.error.issues.map((i) => i.message).join(", ");
      return NextResponse.json({ error: details }, { status: 400 });
    }

    const {
      name,
      category,
      description,
      location,
      itemDate,
      secretVerificationData,
    } = validation.data;

    await connectToDatabase();

    // Prevent duplicate reports from rapid double-clicks or retries
    const windowStart = new Date(Date.now() - 60 * 1000);
    const recentDuplicate = await Item.findOne({
      reportedBy: session.userId,
      type: "lost",
      name,
      category,
      description,
      location,
      createdAt: { $gte: windowStart },
    });

    if (recentDuplicate) {
      return NextResponse.json(
        {
          success: true,
          message: "Lost item report already received (duplicate submission detected)",
          item: {
            id: recentDuplicate._id.toString(),
            type: recentDuplicate.type,
            name: recentDuplicate.name,
            category: recentDuplicate.category,
            description: recentDuplicate.description,
            location: recentDuplicate.location,
            itemDate: recentDuplicate.itemDate.toISOString(),
            status: recentDuplicate.status,
            relativeTime: formatRelativeTime(recentDuplicate.itemDate),
            createdAt: recentDuplicate.createdAt.toISOString(),
          },
        },
        { status: 200 }
      );
    }

    const item = await Item.create({
      type: "lost",
      name,
      category,
      description,
      location,
      itemDate: new Date(itemDate),
      reportedBy: session.userId,
      status: "active",
      secretVerificationData: secretVerificationData || null,
    });

    // Create confirmation notification for claimant
    await Notification.create({
      userId: session.userId,
      title: "Lost Item Reported",
      message: `Your report for '${item.name}' has been posted and campus safety has been notified.`,
      link: `/items/${item._id}`,
      isRead: false,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Lost item reported successfully",
        item: {
          id: item._id.toString(),
          type: item.type,
          name: item.name,
          category: item.category,
          description: item.description,
          location: item.location,
          itemDate: item.itemDate.toISOString(),
          status: item.status,
          relativeTime: formatRelativeTime(item.itemDate),
          createdAt: item.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to submit lost item report" },
      { status: 500 }
    );
  }
}
