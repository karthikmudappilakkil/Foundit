import { z } from "zod";

const envSchema = z.object({
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  SECURE_STORAGE_PATH: z.string().default("./storage/secure-uploads"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  NEXT_PUBLIC_APP_URL: z.string().default("http://localhost:3000"),
  ADMIN_EMAILS: z.string().default("admin@college.ac.in"),
  ENABLE_DEMO_AUTH: z.boolean().default(true),
  ALLOWED_EMAIL_DOMAINS: z.string().default(""),
});

export type Env = z.infer<typeof envSchema>;

export function getEnv(): Env {
  const isProd = process.env.NODE_ENV === "production";
  const enableDemoAuthRaw = process.env.ENABLE_DEMO_AUTH;
  const enableDemoAuth = isProd
    ? false
    : enableDemoAuthRaw !== undefined
      ? enableDemoAuthRaw === "true"
      : true;

  const result = envSchema.safeParse({
    MONGODB_URI: process.env.MONGODB_URI?.trim(),
    SESSION_SECRET: process.env.SESSION_SECRET?.trim(),
    SECURE_STORAGE_PATH: process.env.SECURE_STORAGE_PATH?.trim(),
    NODE_ENV: process.env.NODE_ENV,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID?.trim() || "",
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET?.trim() || "",
    NEXT_PUBLIC_APP_URL: (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").trim().replace(/\/+$/, ""),
    ADMIN_EMAILS: process.env.ADMIN_EMAILS?.trim() || "admin@college.ac.in",
    ENABLE_DEMO_AUTH: enableDemoAuth,
    ALLOWED_EMAIL_DOMAINS: process.env.ALLOWED_EMAIL_DOMAINS?.trim() || "",
  });

  if (!result.success) {
    const errorDetails = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(", ");
    throw new Error(`Environment configuration error: ${errorDetails}`);
  }

  return result.data;
}
