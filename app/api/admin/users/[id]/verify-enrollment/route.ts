import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { User } from "@/models/User";
import { Notification } from "@/models/Notification";
import { requireUserRole } from "@/lib/auth/demo-auth";
import mongoose from "mongoose";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    // 1. Authorize: Only campus admins can verify physical student enrollment
    const adminUser = await requireUserRole("admin");

    if (!mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json({ error: "Invalid user ID format" }, { status: 400 });
    }

    // 2. Prevent self-verification: an administrator cannot self-verify their own enrollment
    if (adminUser.id === params.id) {
      return NextResponse.json(
        { error: "Administrators cannot self-verify enrollment." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const targetUser = await User.findById(params.id);

    if (!targetUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // 3. Avoid duplicate or redundant verification actions safely
    if (targetUser.enrollmentStatus === "in_person_verified") {
      return NextResponse.json({
        success: true,
        message: `${targetUser.name}'s college enrollment has already been verified in person.`,
        alreadyVerified: true,
        user: {
          id: targetUser._id.toString(),
          name: targetUser.name,
          email: targetUser.email,
          studentId: targetUser.studentId,
          department: targetUser.department,
          year: targetUser.year,
          enrollmentStatus: targetUser.enrollmentStatus,
          verifiedBy: targetUser.verifiedBy?.toString(),
          verifiedAt: targetUser.verifiedAt?.toISOString(),
        },
      });
    }

    // 4. Update enrollment status and record audit trail (who verified and when)
    // Invariant: target user's role remains unchanged (role escalation prevented)
    targetUser.enrollmentStatus = "in_person_verified";
    targetUser.verifiedBy = new mongoose.Types.ObjectId(adminUser.id);
    targetUser.verifiedAt = new Date();
    await targetUser.save();

    // 5. Notify student that their physical ID check succeeded and privileges are unlocked
    try {
      await Notification.create({
        userId: targetUser._id,
        type: "claim_decision",
        title: "Enrollment Verified",
        message: "Your physical college ID was verified at Room 102. Full student privileges (reporting lost/found items and claiming) are now unlocked.",
        read: false,
      });
    } catch (notifErr) {
      console.warn("Failed to create verification notification:", notifErr);
    }

    return NextResponse.json({
      success: true,
      message: `Physical college ID verified for ${targetUser.name}`,
      user: {
        id: targetUser._id.toString(),
        name: targetUser.name,
        email: targetUser.email,
        studentId: targetUser.studentId,
        department: targetUser.department,
        year: targetUser.year,
        enrollmentStatus: targetUser.enrollmentStatus,
        verifiedBy: targetUser.verifiedBy?.toString(),
        verifiedAt: targetUser.verifiedAt?.toISOString(),
      },
    });
  } catch (error: any) {
    const isAuthError =
      error?.message?.includes("Unauthorized") || error?.message?.includes("Forbidden");
    return NextResponse.json(
      { error: error?.message || "Failed to verify student enrollment" },
      { status: isAuthError ? 403 : 500 }
    );
  }
}
