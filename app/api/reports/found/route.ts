import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getSession } from "@/lib/auth/session";
import { Item } from "@/models/Item";
import { User } from "@/models/User";
import { Notification } from "@/models/Notification";
import { reportFoundSchema } from "@/lib/validation/schemas";
import { saveSecureUpload, deleteSecureUpload } from "@/lib/storage/upload";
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
              "Please complete your student profile (department and college roll number) before reporting found items.",
          },
          { status: 403 }
        );
      }
      if (currentUser.enrollmentStatus !== "in_person_verified") {
        return NextResponse.json(
          {
            error:
              "Physical college ID verification required: Please visit the Lost & Found Office (Room 102) to verify your student enrollment before reporting found items.",
          },
          { status: 403 }
        );
      }
    }

    const contentType = req.headers.get("content-type") || "";
    let name: string = "";
    let category: any = "";
    let description: string = "";
    let location: string = "";
    let itemDate: string = "";
    let custodyLocation: string = "";
    let secretVerificationData: string = "";
    let photoStorageKey: string | null = null;
    let photoFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      name = (formData.get("name") as string) || "";
      category = (formData.get("category") as string) || "";
      description = (formData.get("description") as string) || "";
      location = (formData.get("location") as string) || "";
      itemDate = (formData.get("itemDate") as string) || "";
      custodyLocation = (formData.get("custodyLocation") as string) || "";
      secretVerificationData = (formData.get("secretVerificationData") as string) || "";

      photoFile = formData.get("photo") as File | null;
    } else {
      const body = await req.json();
      name = body.name;
      category = body.category;
      description = body.description;
      location = body.location;
      itemDate = body.itemDate;
      custodyLocation = body.custodyLocation;
      secretVerificationData = body.secretVerificationData;
    }

    // 1. Validate inputs before touching the storage disk
    const validation = reportFoundSchema.safeParse({
      name,
      category,
      description,
      location,
      itemDate,
      custodyLocation,
      secretVerificationData,
    });

    if (!validation.success) {
      const details = validation.error.issues.map((i) => i.message).join(", ");
      return NextResponse.json({ error: details }, { status: 400 });
    }

    await connectToDatabase();

    // Prevent duplicate reports from rapid double-clicks or retries
    const windowStart = new Date(Date.now() - 60 * 1000);
    const recentDuplicate = await Item.findOne({
      reportedBy: session.userId,
      type: "found",
      name: validation.data.name,
      category: validation.data.category,
      description: validation.data.description,
      location: validation.data.location,
      createdAt: { $gte: windowStart },
    });

    if (recentDuplicate) {
      return NextResponse.json(
        {
          success: true,
          message: "Found item report already received (duplicate submission detected)",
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

    // 2. Perform secure photo upload only after validation and duplicate check succeed
    if (photoFile && photoFile.size > 0) {
      const uploadResult = await saveSecureUpload(photoFile, "items");
      photoStorageKey = uploadResult.storageKey;
    }

    try {

      const item = await Item.create({
        type: "found",
        name: validation.data.name,
        category: validation.data.category,
        description: validation.data.description,
        location: validation.data.location,
        itemDate: new Date(validation.data.itemDate),
        reportedBy: session.userId,
        status: "active",
        photoStorageKey: photoStorageKey || null,
        secretVerificationData: validation.data.secretVerificationData || null,
      });

      // Create confirmation notification for finder
      await Notification.create({
        userId: session.userId,
        title: "Found Item Registered",
        message: `Thank you for reporting '${item.name}'. It is now listed for campus owners to discover and claim.`,
        link: `/items/${item._id}`,
        isRead: false,
      });

      return NextResponse.json(
        {
          success: true,
          message: "Found item reported successfully",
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
    } catch (dbError: any) {
      // 3. Upload failure cleanup: Remove stored file if persistence fails
      if (photoStorageKey) {
        await deleteSecureUpload(photoStorageKey, "items");
      }
      throw dbError;
    }
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to submit found item report" },
      { status: 500 }
    );
  }
}
