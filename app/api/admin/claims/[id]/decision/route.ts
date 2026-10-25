import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
import { Claim } from "@/models/Claim";
import { Item } from "@/models/Item";
import { Notification } from "@/models/Notification";
import { adminClaimDecisionSchema } from "@/lib/validation/schemas";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  let mongoSession: mongoose.ClientSession | null = null;

  try {
    // 1. Mandatory Server-Side Role Enforcement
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

    // 2. Validate Claim ID format
    if (!mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json({ error: "Invalid claim ID" }, { status: 400 });
    }

    // 3. Validate Decision Request Body
    const body = await req.json();
    const validation = adminClaimDecisionSchema.safeParse(body);
    if (!validation.success) {
      const details = validation.error.issues.map((i) => i.message).join(", ");
      return NextResponse.json({ error: details }, { status: 400 });
    }

    const { action, adminNotes } = validation.data;

    // 4. Connect to database
    await connectToDatabase();

    // 5. Initialize MongoDB Transaction
    try {
      mongoSession = await mongoose.startSession();
      mongoSession.startTransaction();
    } catch (sessionErr: any) {
      // Fail-Safe: If transactions cannot be started, fail safely without non-transactional fallback
      return NextResponse.json(
        {
          error:
            "Transaction failure: Multi-document operations require replica set transaction support. Aborting safely.",
          details: sessionErr?.message,
        },
        { status: 500 }
      );
    }

    // 6. Inspect Target Claim within transaction
    const claim = await Claim.findById(params.id).session(mongoSession);
    if (!claim) {
      await mongoSession.abortTransaction();
      return NextResponse.json({ error: "Claim not found" }, { status: 404 });
    }

    if (claim.status !== "pending") {
      await mongoSession.abortTransaction();
      return NextResponse.json(
        {
          error: `Claim has already been reviewed and is marked as '${claim.status}'.`,
          currentStatus: claim.status,
        },
        { status: 409 }
      );
    }

    // 7. Inspect Target Item within transaction
    const item = await Item.findById(claim.itemId).session(mongoSession);
    if (!item) {
      await mongoSession.abortTransaction();
      return NextResponse.json(
        { error: "Associated item not found" },
        { status: 404 }
      );
    }

    if (action === "approve") {
      // Rule: An item must be active to approve a claim
      if (item.status !== "active") {
        await mongoSession.abortTransaction();
        return NextResponse.json(
          {
            error: "This item has already been resolved and cannot accept further approvals.",
            itemStatus: item.status,
          },
          { status: 409 }
        );
      }

      // Step A: Conditionally update target claim to 'approved'
      const claimUpdateRes = await Claim.updateOne(
        { _id: claim._id, status: "pending" },
        {
          $set: {
            status: "approved",
            reviewedBy: new mongoose.Types.ObjectId(session.userId),
            reviewedAt: new Date(),
            adminNotes: adminNotes || "",
          },
        },
        { session: mongoSession }
      );

      if (claimUpdateRes.modifiedCount === 0) {
        throw new Error("CONFLICT_CONCURRENT_CLAIM");
      }

      // Step B: Conditionally update item to 'resolved'
      const itemUpdateRes = await Item.updateOne(
        { _id: item._id, status: "active" },
        {
          $set: {
            status: "resolved",
            resolvedClaimId: claim._id,
          },
        },
        { session: mongoSession }
      );

      if (itemUpdateRes.modifiedCount === 0) {
        throw new Error("CONFLICT_CONCURRENT_ITEM");
      }

      // Step C: Find and reject any competing pending claims on the same item
      const competingClaims = await Claim.find({
        itemId: item._id,
        _id: { $ne: claim._id },
        status: "pending",
      }).session(mongoSession);

      if (competingClaims.length > 0) {
        await Claim.updateMany(
          {
            itemId: item._id,
            _id: { $ne: claim._id },
            status: "pending",
          },
          {
            $set: {
              status: "rejected",
              reviewedBy: new mongoose.Types.ObjectId(session.userId),
              reviewedAt: new Date(),
              adminNotes:
                "Automatically closed: Another ownership claim for this item was verified and approved.",
            },
          },
          { session: mongoSession }
        );
      }

      // Step D: Create notifications inside the transaction
      // 1. Notification for approved claimant
      await Notification.create(
        [
          {
            userId: claim.claimantId,
            title: "Ownership Claim Approved! 🎉",
            message: `Your ownership claim for '${item.name}' has been approved by Campus Security. Please bring your college ID to the Security Desk to collect your item.`,
            link: "/activity?tab=claims",
            isRead: false,
          },
        ],
        { session: mongoSession }
      );

      // 2. Notifications for competing claimants
      if (competingClaims.length > 0) {
        const competingNotifs = competingClaims.map((cc) => ({
          userId: cc.claimantId,
          title: "Ownership Claim Closed",
          message: `Your claim for '${item.name}' was not approved as another verified ownership claim was resolved for this item.`,
          link: "/activity?tab=claims",
          isRead: false,
        }));
        await Notification.create(competingNotifs, { session: mongoSession });
      }

      // 3. Notification for original reporter (if different from claimant)
      if (item.reportedBy.toString() !== claim.claimantId.toString()) {
        await Notification.create(
          [
            {
              userId: item.reportedBy,
              title: "Found Item Resolved",
              message: `The item '${item.name}' you turned in has been successfully claimed by its verified owner. Thank you!`,
              link: "/activity",
              isRead: false,
            },
          ],
          { session: mongoSession }
        );
      }

      // Commit the atomic multi-document transaction
      await mongoSession.commitTransaction();

      // Audit log (omitting secrets and credentials)
      console.log(
        JSON.stringify({
          event: "ADMIN_CLAIM_APPROVED",
          claimId: claim._id.toString(),
          itemId: item._id.toString(),
          adminId: session.userId,
          rejectedCompetingCount: competingClaims.length,
          timestamp: new Date().toISOString(),
        })
      );

      return NextResponse.json({
        success: true,
        message: "Claim approved successfully, item marked as resolved.",
        status: "approved",
        itemStatus: "resolved",
        rejectedCompetingCount: competingClaims.length,
      });
    } else {
      // Rejection Workflow
      // Step A: Conditionally update target claim to 'rejected'
      const claimUpdateRes = await Claim.updateOne(
        { _id: claim._id, status: "pending" },
        {
          $set: {
            status: "rejected",
            reviewedBy: new mongoose.Types.ObjectId(session.userId),
            reviewedAt: new Date(),
            adminNotes: adminNotes || "Claim rejected by administrator.",
          },
        },
        { session: mongoSession }
      );

      if (claimUpdateRes.modifiedCount === 0) {
        throw new Error("CONFLICT_CONCURRENT_CLAIM");
      }

      // Invariant: Item status remains 'active' upon claim rejection
      // Step B: Create notification for the claimant inside the transaction
      await Notification.create(
        [
          {
            userId: claim.claimantId,
            title: "Claim Status: Not Approved",
            message: `Your ownership claim for '${item.name}' was reviewed by Campus Security and could not be verified.${adminNotes ? ` Note: ${adminNotes}` : ""}`,
            link: "/activity?tab=claims",
            isRead: false,
          },
        ],
        { session: mongoSession }
      );

      // Commit transaction
      await mongoSession.commitTransaction();

      // Audit log
      console.log(
        JSON.stringify({
          event: "ADMIN_CLAIM_REJECTED",
          claimId: claim._id.toString(),
          itemId: item._id.toString(),
          adminId: session.userId,
          timestamp: new Date().toISOString(),
        })
      );

      return NextResponse.json({
        success: true,
        message: "Claim rejected. Item remains active for other claimants.",
        status: "rejected",
        itemStatus: item.status,
      });
    }
  } catch (error: any) {
    if (mongoSession) {
      try {
        await mongoSession.abortTransaction();
      } catch {
        // Ignore abort errors if transaction was not started
      }
    }

    if (
      error?.message === "CONFLICT_CONCURRENT_CLAIM" ||
      error?.message === "CONFLICT_CONCURRENT_ITEM" ||
      error?.code === 112 // MongoDB WriteConflict error code
    ) {
      return NextResponse.json(
        {
          error:
            "Conflict: A concurrent modification occurred on this claim or item. Please refresh and try again.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: error?.message || "Failed to process claim decision" },
      { status: 500 }
    );
  } finally {
    if (mongoSession) {
      await mongoSession.endSession();
    }
  }
}
