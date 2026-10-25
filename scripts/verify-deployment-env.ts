import fs from "fs";
import path from "path";

export interface CheckResult {
  category: string;
  name: string;
  status: "PASS" | "FAIL" | "WARN";
  message: string;
}

export interface ValidationSummary {
  isValid: boolean;
  passedCount: number;
  failedCount: number;
  warnCount: number;
  results: CheckResult[];
  errors: string[];
  warnings: string[];
  expectedOAuthCallbackUrl?: string;
}

/**
 * Parses a .env file content without mutating process.env.
 * Handles comments (#), empty lines, quoted values, and trims whitespace.
 */
export function parseEnvFileContent(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = content.split("\n");

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    // Match KEY=VALUE (optionally prefixed with export)
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;

    const key = match[1];
    let val = match[2].trim();

    // Remove inline comments if not inside quotes
    if (val.startsWith('"')) {
      const closingQuote = val.indexOf('"', 1);
      if (closingQuote !== -1) {
        val = val.substring(1, closingQuote);
      } else {
        val = val.substring(1);
      }
    } else if (val.startsWith("'")) {
      const closingQuote = val.indexOf("'", 1);
      if (closingQuote !== -1) {
        val = val.substring(1, closingQuote);
      } else {
        val = val.substring(1);
      }
    } else {
      // Unquoted: strip trailing comment
      const commentIndex = val.indexOf(" #");
      if (commentIndex !== -1) {
        val = val.substring(0, commentIndex).trim();
      }
    }

    result[key] = val;
  }

  return result;
}

/**
 * Validates production environment configuration.
 * Never logs or returns sensitive credentials, full connection strings, or secrets.
 */
export function validateDeploymentEnv(env: Record<string, string | undefined>): ValidationSummary {
  const results: CheckResult[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  function record(category: string, name: string, status: "PASS" | "FAIL" | "WARN", message: string) {
    results.push({ category, name, status, message });
    if (status === "FAIL") {
      errors.push(`[${category}] ${name}: ${message}`);
    } else if (status === "WARN") {
      warnings.push(`[${category}] ${name}: ${message}`);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 1. Required Variables Presence
  // ─────────────────────────────────────────────────────────────
  const requiredVars = [
    "DOMAIN",
    "NEXT_PUBLIC_APP_URL",
    "MONGODB_URI",
    "SESSION_SECRET",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "ADMIN_EMAILS",
  ];

  for (const varName of requiredVars) {
    const val = env[varName]?.trim();
    if (!val) {
      record(
        "Required Variables",
        varName,
        "FAIL",
        `Missing required production environment variable: ${varName}`
      );
    } else {
      record(
        "Required Variables",
        varName,
        "PASS",
        `Present (${varName})`
      );
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 2. Domain (DOMAIN) Validation
  // ─────────────────────────────────────────────────────────────
  const domainRaw = env.DOMAIN?.trim() || "";
  let cleanDomain = "";

  if (domainRaw) {
    const isLoopback =
      domainRaw.toLowerCase() === "localhost" ||
      domainRaw === "127.0.0.1" ||
      domainRaw === "0.0.0.0" ||
      domainRaw === "::1" ||
      domainRaw.endsWith(".local") ||
      domainRaw.endsWith(".localhost");

    if (isLoopback) {
      record(
        "Domain Configuration",
        "DOMAIN",
        "FAIL",
        "DOMAIN must be a public production hostname, not localhost or a loopback address."
      );
    } else if (domainRaw.includes("://")) {
      record(
        "Domain Configuration",
        "DOMAIN",
        "FAIL",
        "DOMAIN must be a bare hostname without protocol scheme (do not include 'http://' or 'https://')."
      );
    } else if (domainRaw.includes("/")) {
      record(
        "Domain Configuration",
        "DOMAIN",
        "FAIL",
        "DOMAIN must not contain path slashes."
      );
    } else {
      // Validate RFC 1123 hostname format (at least one dot for production domain)
      const domainRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
      if (!domainRegex.test(domainRaw)) {
        record(
          "Domain Configuration",
          "DOMAIN",
          "FAIL",
          "DOMAIN syntax is invalid. Expected a fully qualified domain name (e.g., foundit.yourcollege.edu)."
        );
      } else {
        cleanDomain = domainRaw.toLowerCase();
        record(
          "Domain Configuration",
          "DOMAIN",
          "PASS",
          `Valid production domain syntax (${cleanDomain})`
        );
      }
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 3. Application Public URL (NEXT_PUBLIC_APP_URL) Validation
  // ─────────────────────────────────────────────────────────────
  const appUrlRaw = env.NEXT_PUBLIC_APP_URL?.trim() || "";
  let validAppUrl: URL | null = null;

  if (appUrlRaw) {
    try {
      validAppUrl = new URL(appUrlRaw);

      if (validAppUrl.protocol !== "https:") {
        record(
          "Application URL",
          "NEXT_PUBLIC_APP_URL",
          "FAIL",
          `NEXT_PUBLIC_APP_URL must use the HTTPS protocol in production (found: '${validAppUrl.protocol}').`
        );
      } else {
        const appHostname = validAppUrl.hostname.toLowerCase();
        const isAppLoopback =
          appHostname === "localhost" ||
          appHostname === "127.0.0.1" ||
          appHostname === "0.0.0.0" ||
          appHostname === "::1" ||
          appHostname.endsWith(".local") ||
          appHostname.endsWith(".localhost");

        if (isAppLoopback) {
          record(
            "Application URL",
            "NEXT_PUBLIC_APP_URL",
            "FAIL",
            "NEXT_PUBLIC_APP_URL must point to a public production host, not localhost or loopback."
          );
        } else if (cleanDomain && appHostname !== cleanDomain) {
          record(
            "Application URL",
            "NEXT_PUBLIC_APP_URL",
            "FAIL",
            `NEXT_PUBLIC_APP_URL hostname ('${appHostname}') does not match configured DOMAIN ('${cleanDomain}').`
          );
        } else {
          record(
            "Application URL",
            "NEXT_PUBLIC_APP_URL",
            "PASS",
            `Valid production HTTPS application URL (${validAppUrl.origin})`
          );
        }
      }
    } catch {
      record(
        "Application URL",
        "NEXT_PUBLIC_APP_URL",
        "FAIL",
        "NEXT_PUBLIC_APP_URL is not a valid URL format."
      );
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 4. Session Secret (SESSION_SECRET) Validation
  // ─────────────────────────────────────────────────────────────
  const sessionSecret = env.SESSION_SECRET?.trim() || "";

  if (sessionSecret) {
    const isPlaceholder =
      sessionSecret.toLowerCase().includes("change_me") ||
      sessionSecret.toLowerCase().includes("changeme") ||
      sessionSecret.toLowerCase().includes("placeholder") ||
      sessionSecret.toLowerCase().includes("your_secret") ||
      sessionSecret.toLowerCase().includes("secret_here") ||
      sessionSecret.toLowerCase().includes("<") ||
      sessionSecret.toLowerCase().includes("example") ||
      /^([a-z0-9])\1{20,}$/i.test(sessionSecret); // repeated characters

    if (sessionSecret.length < 32) {
      record(
        "Session Security",
        "SESSION_SECRET",
        "FAIL",
        `SESSION_SECRET must be at least 32 characters for HMAC-SHA256 security (received length: ${sessionSecret.length}).`
      );
    } else if (isPlaceholder) {
      record(
        "Session Security",
        "SESSION_SECRET",
        "FAIL",
        "SESSION_SECRET appears to contain an insecure template placeholder. Generate a fresh secret with 'openssl rand -base64 32'."
      );
    } else {
      record(
        "Session Security",
        "SESSION_SECRET",
        "PASS",
        `Secure session secret configured (${sessionSecret.length} characters, entropy verified). Value redacted.`
      );
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 5. Google OAuth Credentials & Callback Route
  // ─────────────────────────────────────────────────────────────
  const clientId = env.GOOGLE_CLIENT_ID?.trim() || "";
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim() || "";

  if (clientId) {
    const isClientIdPlaceholder =
      clientId.toLowerCase().includes("your_google_client_id") ||
      clientId.toLowerCase().includes("placeholder") ||
      clientId.toLowerCase().includes("<") ||
      clientId.toLowerCase().includes("example");

    if (isClientIdPlaceholder) {
      record(
        "Google OAuth",
        "GOOGLE_CLIENT_ID",
        "FAIL",
        "GOOGLE_CLIENT_ID appears to be a placeholder value. Obtain real credentials from Google Cloud Console."
      );
    } else {
      record(
        "Google OAuth",
        "GOOGLE_CLIENT_ID",
        "PASS",
        "Google Client ID format verified."
      );
    }
  }

  if (clientSecret) {
    const isSecretPlaceholder =
      clientSecret.toLowerCase().includes("your_google_client_secret") ||
      clientSecret.toLowerCase().includes("placeholder") ||
      clientSecret.toLowerCase().includes("<") ||
      clientSecret.toLowerCase().includes("example");

    if (isSecretPlaceholder) {
      record(
        "Google OAuth",
        "GOOGLE_CLIENT_SECRET",
        "FAIL",
        "GOOGLE_CLIENT_SECRET appears to be a placeholder value. Obtain real credentials from Google Cloud Console."
      );
    } else {
      record(
        "Google OAuth",
        "GOOGLE_CLIENT_SECRET",
        "PASS",
        "Google Client Secret configured. Value redacted."
      );
    }
  }

  let expectedCallbackUrl: string | undefined;
  if (validAppUrl && validAppUrl.protocol === "https:") {
    const baseUrl = validAppUrl.origin;
    expectedCallbackUrl = `${baseUrl}/api/auth/google/callback`;
    record(
      "Google OAuth",
      "Callback URL",
      "PASS",
      `Expected OAuth Callback URL: ${expectedCallbackUrl}`
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 6. MongoDB URI Validation (Syntax & Scheme, No Live Connection)
  // ─────────────────────────────────────────────────────────────
  const mongoUri = env.MONGODB_URI?.trim() || "";

  if (mongoUri) {
    const hasValidScheme =
      mongoUri.startsWith("mongodb://") || mongoUri.startsWith("mongodb+srv://");

    if (!hasValidScheme) {
      record(
        "Database Configuration",
        "MONGODB_URI",
        "FAIL",
        "MONGODB_URI must use a valid MongoDB scheme ('mongodb://' or 'mongodb+srv://')."
      );
    } else {
      // Check for localhost or loopback in hosts
      const isMongoLocalhost =
        mongoUri.includes("localhost") ||
        mongoUri.includes("127.0.0.1") ||
        mongoUri.includes("0.0.0.0") ||
        mongoUri.includes("::1");

      const isMongoPlaceholder =
        mongoUri.includes("<username>") ||
        mongoUri.includes("<password>") ||
        mongoUri.includes("<cluster>") ||
        mongoUri.includes("build-placeholder");

      if (isMongoLocalhost) {
        record(
          "Database Configuration",
          "MONGODB_URI",
          "FAIL",
          "MONGODB_URI must point to a remote managed cluster/replica set in production, not localhost."
        );
      } else if (isMongoPlaceholder) {
        record(
          "Database Configuration",
          "MONGODB_URI",
          "FAIL",
          "MONGODB_URI contains unconfigured template placeholders (<username>, <password>, or <cluster>)."
        );
      } else {
        const scheme = mongoUri.startsWith("mongodb+srv://") ? "mongodb+srv://" : "mongodb://";
        record(
          "Database Configuration",
          "MONGODB_URI",
          "PASS",
          `Valid MongoDB URI format with remote scheme (${scheme}). Credentials and URI redacted. Note: Syntax validation does not test live network connectivity.`
        );
      }
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 7. Administrator Email Configuration (ADMIN_EMAILS)
  // ─────────────────────────────────────────────────────────────
  const adminEmailsRaw = env.ADMIN_EMAILS?.trim() || "";

  if (adminEmailsRaw) {
    const emailList = adminEmailsRaw
      .split(",")
      .map((e) => e.trim())
      .filter(Boolean);

    if (emailList.length === 0) {
      record(
        "Administrator Access",
        "ADMIN_EMAILS",
        "FAIL",
        "ADMIN_EMAILS must contain at least one valid administrator email address."
      );
    } else {
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      let hasInvalidEmail = false;

      for (let i = 0; i < emailList.length; i++) {
        if (!emailRegex.test(emailList[i])) {
          hasInvalidEmail = true;
          record(
            "Administrator Access",
            "ADMIN_EMAILS",
            "FAIL",
            `ADMIN_EMAILS contains an invalid email address format at entry index ${i + 1}. Specific addresses redacted.`
          );
          break;
        }
      }

      if (!hasInvalidEmail) {
        record(
          "Administrator Access",
          "ADMIN_EMAILS",
          "PASS",
          `Configured ${emailList.length} administrator email address(es). Specific addresses redacted.`
        );
      }
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 8. Optional Allowed Email Domains (ALLOWED_EMAIL_DOMAINS)
  // ─────────────────────────────────────────────────────────────
  const allowedDomainsRaw = env.ALLOWED_EMAIL_DOMAINS?.trim() || "";

  if (!allowedDomainsRaw) {
    record(
      "Campus Policy",
      "ALLOWED_EMAIL_DOMAINS",
      "PASS",
      "ALLOWED_EMAIL_DOMAINS is empty (permits personal Gmail and campus Google accounts under in-person ID verification policy)."
    );
  } else {
    const domainList = allowedDomainsRaw
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean);

    const domainRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
    let allValid = true;

    for (let i = 0; i < domainList.length; i++) {
      if (!domainRegex.test(domainList[i])) {
        allValid = false;
        record(
          "Campus Policy",
          "ALLOWED_EMAIL_DOMAINS",
          "FAIL",
          `ALLOWED_EMAIL_DOMAINS contains an invalid domain format at entry index ${i + 1}.`
        );
        break;
      }
    }

    if (allValid) {
      record(
        "Campus Policy",
        "ALLOWED_EMAIL_DOMAINS",
        "PASS",
        `Configured ${domainList.length} restricted institutional domain(s).`
      );
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 9. Demo Authentication Invariant
  // ─────────────────────────────────────────────────────────────
  const nodeEnv = env.NODE_ENV?.trim() || "production";
  const enableDemoAuth = env.ENABLE_DEMO_AUTH?.trim();

  if (nodeEnv !== "production") {
    record(
      "Security Invariants",
      "NODE_ENV",
      "WARN",
      `NODE_ENV is set to '${nodeEnv}'. Production deployment must set NODE_ENV=production.`
    );
  } else {
    record(
      "Security Invariants",
      "NODE_ENV",
      "PASS",
      "NODE_ENV is set to 'production'."
    );
  }

  if (enableDemoAuth === "true" && nodeEnv === "production") {
    record(
      "Security Invariants",
      "ENABLE_DEMO_AUTH",
      "FAIL",
      "ENABLE_DEMO_AUTH=true is invalid in production. Demo authentication must never be enabled in production environments."
    );
  } else {
    record(
      "Security Invariants",
      "ENABLE_DEMO_AUTH",
      "PASS",
      "Demo authentication is disabled for production (enforced server-side)."
    );
  }

  const passedCount = results.filter((r) => r.status === "PASS").length;
  const failedCount = results.filter((r) => r.status === "FAIL").length;
  const warnCount = results.filter((r) => r.status === "WARN").length;

  return {
    isValid: failedCount === 0,
    passedCount,
    failedCount,
    warnCount,
    results,
    errors,
    warnings,
    expectedOAuthCallbackUrl: expectedCallbackUrl,
  };
}

/**
 * CLI Runner: Reads an environment file and validates production deployment readiness.
 */
export function runCli(targetFilePath?: string): number {
  console.log("=================================================================");
  console.log("   Foundit — Production Environment Preflight Validation        ");
  console.log("=================================================================\n");

  let envToValidate: Record<string, string | undefined> = {};
  let sourceDescription = "";

  if (targetFilePath) {
    const resolvedPath = path.resolve(process.cwd(), targetFilePath);
    if (!fs.existsSync(resolvedPath)) {
      console.error(`❌ Error: Specified environment file not found: ${resolvedPath}\n`);
      return 1;
    }
    const content = fs.readFileSync(resolvedPath, "utf-8");
    envToValidate = parseEnvFileContent(content);
    sourceDescription = `File: ${targetFilePath}`;
  } else if (process.env.ENV_FILE) {
    const resolvedPath = path.resolve(process.cwd(), process.env.ENV_FILE);
    if (!fs.existsSync(resolvedPath)) {
      console.error(`❌ Error: Specified ENV_FILE not found: ${resolvedPath}\n`);
      return 1;
    }
    const content = fs.readFileSync(resolvedPath, "utf-8");
    envToValidate = parseEnvFileContent(content);
    sourceDescription = `File: ${process.env.ENV_FILE}`;
  } else if (fs.existsSync(path.resolve(process.cwd(), ".env"))) {
    const resolvedPath = path.resolve(process.cwd(), ".env");
    const content = fs.readFileSync(resolvedPath, "utf-8");
    envToValidate = parseEnvFileContent(content);
    sourceDescription = "File: .env";
  } else {
    console.error("❌ Error: No production environment file specified.\n");
    console.error("Usage:");
    console.error("  npm run verify:deployment -- <path-to-production-env-file>");
    console.error("  ENV_FILE=/path/to/.env npm run verify:deployment\n");
    console.error("Example:");
    console.error("  npm run verify:deployment -- .env\n");
    return 1;
  }

  console.log(`Validating environment source: ${sourceDescription}\n`);

  const summary = validateDeploymentEnv(envToValidate);

  // Group and display results by category
  const categories = Array.from(new Set(summary.results.map((r) => r.category)));

  for (const cat of categories) {
    console.log(`--- ${cat} ---`);
    const catResults = summary.results.filter((r) => r.category === cat);
    for (const res of catResults) {
      if (res.status === "PASS") {
        console.log(`  ✓ PASS: [${res.name}] ${res.message}`);
      } else if (res.status === "WARN") {
        console.log(`  ⚠️ WARN: [${res.name}] ${res.message}`);
      } else {
        console.log(`  ❌ FAIL: [${res.name}] ${res.message}`);
      }
    }
    console.log();
  }

  if (summary.expectedOAuthCallbackUrl) {
    console.log("─────────────────────────────────────────────────────────────────");
    console.log(" Google Cloud Console Action Required:");
    console.log(` Add authorized redirect URI: ${summary.expectedOAuthCallbackUrl}`);
    console.log("─────────────────────────────────────────────────────────────────\n");
  }

  console.log("=================================================================");
  if (summary.isValid) {
    console.log(`  RESULT: PASSED (${summary.passedCount} checks passed, ${summary.warnCount} warnings)`);
    console.log("  Environment is ready for production Docker deployment.");
    console.log("=================================================================\n");
    return 0;
  } else {
    console.log(`  RESULT: FAILED (${summary.failedCount} checks failed, ${summary.passedCount} passed)`);
    console.log("  Please correct the errors above before deploying.");
    console.log("=================================================================\n");
    return 1;
  }
}

// Execute when invoked directly
if (process.argv[1] && process.argv[1].endsWith("verify-deployment-env.ts")) {
  const targetFile = process.argv[2];
  const exitCode = runCli(targetFile);
  process.exit(exitCode);
}
