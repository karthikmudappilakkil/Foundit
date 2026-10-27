import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getItemById } from "@/lib/data/items";
import { getCurrentUser } from "@/lib/auth/demo-auth";
import { getSession } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Item } from "@/models/Item";
import { Claim } from "@/models/Claim";
import { User } from "@/models/User";
import { Notification } from "@/models/Notification";
import { updateItemStatusSchema } from "@/lib/validation/schemas";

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

    const item = await getItemById(params.id);

    if (!item) {
      return NextResponse.json(
        { error: "Item not found" },
        { status: 404 }
      );
    }

    let claimState = null;

    if (session?.userId) {
      await connectToDatabase();
      const [userClaim, approvedClaim, currentUser] = await Promise.all([
        Claim.findOne({ itemId: item.id, claimantId: session.userId })
          .sort({ createdAt: -1 })
          .lean(),
        Claim.findOne({ itemId: item.id, status: "approved" }).lean(),
        User.findById(session.userId).lean(),
      ]);

      claimState = {
        userClaimStatus: userClaim?.status || null,
        userClaimId: userClaim?._id?.toString() || null,
        hasApprovedClaim: !!approvedClaim,
        hasApprovedClaimByOther:
          !!approvedClaim && approvedClaim.claimantId.toString() !== session.userId,
        isReporter: !!(item.reportedById && item.reportedById === session.userId),
        isAdmin: session.role === "admin",
        isEnrollmentVerified:
          session.role === "admin" ||
          currentUser?.enrollmentStatus === "in_person_verified",
      };
    }

    return NextResponse.json({
      success: true,
      item,
      claimState,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to fetch item" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized: Active session required" },
        { status: 401 }
      );
    }

    if (!params.id || !mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json(
        { error: "Invalid item ID format" },
        { status: 400 }
      );
    }

    const body = await req.json();
    const validation = updateItemStatusSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const item = await Item.findById(params.id);
    if (!item) {
      return NextResponse.json(
        { error: "Item not found" },
        { status: 404 }
      );
    }

    const isReporter = item.reportedBy.toString() === user.id;
    const isAdmin = user.role === "admin";

    if (!isReporter && !isAdmin) {
      return NextResponse.json(
        { error: "Forbidden: You are not authorized to update this item" },
        { status: 403 }
      );
    }

    // Prevent reopening already resolved items through stale requests or unauthorized workflows
    if (item.status === "resolved") {
      if (validation.data.status === "active") {
        if (!isAdmin) {
          return NextResponse.json(
            { error: "Students cannot reopen resolved items" },
            { status: 409 }
          );
        }
        if (item.resolvedClaimId) {
          return NextResponse.json(
            {
              error:
                "Items resolved through an approved ownership claim cannot be reopened",
            },
            { status: 409 }
          );
        }
      } else {
        return NextResponse.json({
          success: true,
          item: await getItemById(params.id),
        });
      }
    }

    const previousStatus = item.status;
    item.status = validation.data.status;
    await item.save();

    // Notify reporter if status was changed by an admin on reporter's item
    if (previousStatus !== item.status && isAdmin && !isReporter) {
      await Notification.create({
        userId: item.reportedBy,
        title: "Item Status Updated",
        message: `Your reported ${item.type} item "${item.name}" has been marked as ${item.status}.`,
        link: `/items/${item._id.toString()}`,
      });
    }

    const updatedItem = await getItemById(params.id);

    return NextResponse.json({
      success: true,
      item: updatedItem,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to update item" },
      { status: 500 }
    );
  }
}

