import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { User } from "@/models/User";
import { requireUserRole } from "@/lib/auth/demo-auth";

export async function GET(req: NextRequest) {
  try {
    // 1. Authorize: Admin role required to inspect user accounts and enrollment status
    await requireUserRole("admin");

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "all";
    const searchQuery = (searchParams.get("search") || searchParams.get("q") || "").trim();

    await connectToDatabase();

    const filter: Record<string, any> = {
      role: "student",
    };

    if (status === "unverified") {
      filter.enrollmentStatus = "unverified";
    } else if (status === "in_person_verified") {
      filter.enrollmentStatus = "in_person_verified";
    }

    if (searchQuery) {
      const escaped = searchQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchRegex = new RegExp(escaped, "i");
      filter.$or = [
        { name: searchRegex },
        { email: searchRegex },
        { studentId: searchRegex },
        { department: searchRegex },
      ];
    }

    const students = await User.find(filter)
      .populate({ path: "verifiedBy", select: "name email", strictPopulate: false })
      .sort({ createdAt: -1 })
      .lean();

    const formattedUsers = students.map((u: any) => ({
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      role: u.role,
      studentId: u.studentId || null,
      department: u.department || "General",
      year: u.year || "1st Year",
      isProfileComplete: Boolean(u.isProfileComplete),
      enrollmentStatus: u.enrollmentStatus || "unverified",
      authProvider: u.authProvider || "google",
      avatarInitials: u.avatarInitials,
      createdAt: u.createdAt ? new Date(u.createdAt).toISOString() : null,
      verifiedAt: u.verifiedAt ? new Date(u.verifiedAt).toISOString() : null,
      verifiedBy: u.verifiedBy
        ? {
            id: u.verifiedBy._id?.toString(),
            name: u.verifiedBy.name,
            email: u.verifiedBy.email,
          }
        : null,
    }));

    return NextResponse.json({
      success: true,
      users: formattedUsers,
      totalCount: formattedUsers.length,
      unverifiedCount: formattedUsers.filter((u) => u.enrollmentStatus === "unverified").length,
    });
  } catch (error: any) {
    const isAuthError =
      error?.message?.includes("Unauthorized") || error?.message?.includes("Forbidden");
    return NextResponse.json(
      { error: error?.message || "Failed to fetch student accounts" },
      { status: isAuthError ? 403 : 500 }
    );
  }
}
