import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/demo-auth";
import { connectToDatabase } from "@/lib/db/mongodb";
import { User } from "@/models/User";
import { updateProfileSchema } from "@/lib/validation/schemas";
import { computeInitials } from "@/lib/utils/format";

export async function GET() {
  try {
    const user = await getCurrentUser();
    return NextResponse.json({ user });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to fetch session" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized: Active session required" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const validationResult = updateProfileSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: validationResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { name, department, year, studentId } = validationResult.data;
    const avatarInitials = computeInitials(name);
    const resolvedDept = department !== undefined ? department : user.department || "General";
    const resolvedYear = year !== undefined ? year : user.year || "1st Year";
    const resolvedStudentId = studentId !== undefined ? studentId : user.studentId || "";

    const isProfileComplete =
      user.role === "admin" ||
      Boolean(name && resolvedDept && resolvedYear && resolvedStudentId);

    await connectToDatabase();
    const updatedUser = await User.findByIdAndUpdate(
      user.id,
      {
        name,
        department: resolvedDept,
        year: resolvedYear,
        studentId: resolvedStudentId,
        isProfileComplete,
        avatarInitials,
      },
      { new: true }
    );

    if (!updatedUser) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      user: {
        id: updatedUser._id.toString(),
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        googleId: updatedUser.googleId,
        studentId: updatedUser.studentId,
        isProfileComplete: updatedUser.isProfileComplete,
        enrollmentStatus: updatedUser.enrollmentStatus,
        authProvider: updatedUser.authProvider,
        department: updatedUser.department,
        year: updatedUser.year,
        avatarInitials: updatedUser.avatarInitials,
        verifiedBy: updatedUser.verifiedBy?.toString(),
        verifiedAt: updatedUser.verifiedAt?.toISOString(),
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to update profile" },
      { status: 500 }
    );
  }
}
