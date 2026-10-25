import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateDemoUser } from "@/lib/auth/demo-auth";
import { getEnv } from "@/lib/env";

const loginSchema = z.object({
  email: z.string().email("Invalid email format"),
});

export async function GET() {
  const env = getEnv();
  return NextResponse.json({ enabled: env.ENABLE_DEMO_AUTH });
}

export async function POST(req: NextRequest) {
  try {
    const env = getEnv();
    if (!env.ENABLE_DEMO_AUTH) {
      return NextResponse.json(
        { error: "Demo authentication is disabled in this environment." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Valid email is required" },
        { status: 400 }
      );
    }

    // Server-enforced role determination: queries MongoDB directly
    const user = await authenticateDemoUser(parsed.data.email);

    return NextResponse.json({
      success: true,
      message: `Authenticated as ${user.name} (${user.role})`,
      user,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Authentication failed" },
      { status: 401 }
    );
  }
}
