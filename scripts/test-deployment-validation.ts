import { validateDeploymentEnv, parseEnvFileContent } from "./verify-deployment-env";

async function runTests() {
  console.log("=================================================================");
  console.log("   Foundit: Deployment Environment Validation Test Suite        ");
  console.log("=================================================================\n");

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, msg: string) {
    total++;
    if (!condition) {
      console.error(`❌ FAIL: ${msg}`);
      throw new Error(`Test assertion failed: ${msg}`);
    }
    passed++;
    console.log(`✓ PASS: ${msg}`);
  }

  // Baseline synthetic valid configuration (strictly synthetic placeholders)
  const VALID_BASELINE: Record<string, string> = {
    DOMAIN: "foundit.synthetic-campus.edu",
    NEXT_PUBLIC_APP_URL: "https://foundit.synthetic-campus.edu",
    MONGODB_URI:
      "mongodb+srv://synthetic_user:synthetic_pass@cluster0.abcde.mongodb.net/foundit_prod?retryWrites=true&w=majority",
    SESSION_SECRET:
      "c3ludGhldGljLXByb2Qtc2VjcmV0LWZvci10ZXN0aW5nLW9ubHktMzItYnl0ZXM=", // 60 chars
    GOOGLE_CLIENT_ID: "synthetic-client-id-fixture",
    GOOGLE_CLIENT_SECRET: "synthetic-client-secret-fixture",
    ADMIN_EMAILS: "admin@synthetic-campus.edu,safety@synthetic-campus.edu",
    ALLOWED_EMAIL_DOMAINS: "",
    NODE_ENV: "production",
    ENABLE_DEMO_AUTH: "false",
  };

  // ─────────────────────────────────────────────────────────────
  // 1. Valid Production Configuration
  // ─────────────────────────────────────────────────────────────
  console.log("--- 1. Valid Production Configuration ---");
  {
    const res = validateDeploymentEnv(VALID_BASELINE);
    assert(res.isValid === true, "Valid configuration passes all checks");
    assert(res.failedCount === 0, "No failed checks in valid baseline");
    assert(res.warnCount === 0, "No warnings in valid baseline");
    assert(
      res.expectedOAuthCallbackUrl ===
        "https://foundit.synthetic-campus.edu/api/auth/google/callback",
      "Expected OAuth callback URI is accurately derived"
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 2. Missing Required Variables
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 2. Missing Required Variables ---");
  {
    const requiredVars = [
      "DOMAIN",
      "NEXT_PUBLIC_APP_URL",
      "MONGODB_URI",
      "SESSION_SECRET",
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
      "ADMIN_EMAILS",
    ];

    for (const v of requiredVars) {
      const clone = { ...VALID_BASELINE };
      delete clone[v];
      const res = validateDeploymentEnv(clone);
      assert(res.isValid === false, `Missing ${v} causes validation failure`);
      assert(
        res.errors.some((e) => e.includes(`Missing required production environment variable: ${v}`)),
        `Error message accurately identifies missing variable ${v}`
      );
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 3. Placeholder Session Secret
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 3. Placeholder Session Secret ---");
  {
    const placeholders = [
      "change_me_to_a_random_secure_secret_at_least_32_characters_long",
      "your_secret_key_at_least_32_characters_long_123456789",
      "placeholder_session_secret_for_development_32_chars",
    ];

    for (const ph of placeholders) {
      const res = validateDeploymentEnv({
        ...VALID_BASELINE,
        SESSION_SECRET: ph,
      });
      assert(res.isValid === false, `Placeholder secret rejected: ${ph.substring(0, 15)}...`);
      assert(
        res.errors.some((e) => e.includes("SESSION_SECRET") && e.includes("template placeholder")),
        "Placeholder secret identified in error messages"
      );
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 4. Too-Short Session Secret
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 4. Too-Short Session Secret ---");
  {
    const shortSecret = "only-25-characters-long!";
    const res = validateDeploymentEnv({
      ...VALID_BASELINE,
      SESSION_SECRET: shortSecret,
    });
    assert(res.isValid === false, "Secret under 32 characters rejected");
    assert(
      res.errors.some(
        (e) => e.includes("SESSION_SECRET") && e.includes("at least 32 characters")
      ),
      "Length requirement explicitly cited in error"
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 5. Invalid HTTP Production URL
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 5. Invalid HTTP Production URL ---");
  {
    const res = validateDeploymentEnv({
      ...VALID_BASELINE,
      NEXT_PUBLIC_APP_URL: "http://foundit.synthetic-campus.edu",
    });
    assert(res.isValid === false, "Insecure HTTP URL rejected in production");
    assert(
      res.errors.some((e) => e.includes("NEXT_PUBLIC_APP_URL") && e.includes("HTTPS")),
      "HTTPS protocol requirement enforced"
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 6. Localhost Production URL
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 6. Localhost Production URL ---");
  {
    const loopbacks = [
      "https://localhost",
      "https://localhost:3000",
      "https://127.0.0.1:3000",
      "https://0.0.0.0:3000",
    ];

    for (const lb of loopbacks) {
      const res = validateDeploymentEnv({
        ...VALID_BASELINE,
        NEXT_PUBLIC_APP_URL: lb,
        DOMAIN: "foundit.synthetic-campus.edu",
      });
      assert(res.isValid === false, `Loopback URL rejected: ${lb}`);
      assert(
        res.errors.some(
          (e) => e.includes("NEXT_PUBLIC_APP_URL") && e.includes("loopback")
        ),
        "Loopback/localhost rejection error returned"
      );
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 7. Domain / Application URL Mismatch
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 7. Domain / Application URL Mismatch ---");
  {
    const res = validateDeploymentEnv({
      ...VALID_BASELINE,
      DOMAIN: "foundit.synthetic-campus.edu",
      NEXT_PUBLIC_APP_URL: "https://mismatched-domain.college.ac.in",
    });
    assert(res.isValid === false, "Domain mismatch rejected");
    assert(
      res.errors.some(
        (e) =>
          e.includes("NEXT_PUBLIC_APP_URL") &&
          e.includes("does not match configured DOMAIN")
      ),
      "Mismatch details noted in error"
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 8. Invalid DOMAIN Values
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 8. Invalid DOMAIN Values ---");
  {
    const invalidDomains = [
      { val: "https://foundit.synthetic-campus.edu", reason: "contains scheme" },
      { val: "foundit.synthetic-campus.edu/app", reason: "contains path" },
      { val: "localhost", reason: "localhost" },
      { val: "127.0.0.1", reason: "IPv4 loopback" },
      { val: "invalid domain with spaces", reason: "invalid syntax" },
    ];

    for (const { val, reason } of invalidDomains) {
      const res = validateDeploymentEnv({
        ...VALID_BASELINE,
        DOMAIN: val,
      });
      assert(res.isValid === false, `Invalid domain rejected (${reason}: ${val})`);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 9. Invalid MongoDB URI Schemes & Localhost
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 9. Invalid MongoDB URI Schemes & Localhost ---");
  {
    const badUris = [
      { uri: "postgres://user:pass@host/db", reason: "unsupported scheme" },
      { uri: "mongodb://127.0.0.1:27017/foundit", reason: "local IP" },
      { uri: "mongodb://localhost:27017/foundit", reason: "localhost" },
      {
        uri: "mongodb+srv://<username>:<password>@<cluster>.mongodb.net/foundit",
        reason: "unconfigured placeholder",
      },
    ];

    for (const { uri, reason } of badUris) {
      const res = validateDeploymentEnv({
        ...VALID_BASELINE,
        MONGODB_URI: uri,
      });
      assert(res.isValid === false, `Bad MongoDB URI rejected (${reason})`);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 10. Missing or Placeholder OAuth Configuration
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 10. Missing or Placeholder OAuth Configuration ---");
  {
    const resId = validateDeploymentEnv({
      ...VALID_BASELINE,
      GOOGLE_CLIENT_ID: "your_google_client_id_here",
    });
    assert(resId.isValid === false, "Placeholder client ID rejected");
    assert(
      resId.errors.some((e) => e.includes("GOOGLE_CLIENT_ID") && e.includes("placeholder")),
      "Placeholder client ID identified in error"
    );

    const resSec = validateDeploymentEnv({
      ...VALID_BASELINE,
      GOOGLE_CLIENT_SECRET: "your_google_client_secret_here",
    });
    assert(resSec.isValid === false, "Placeholder client secret rejected");
    assert(
      resSec.errors.some((e) => e.includes("GOOGLE_CLIENT_SECRET") && e.includes("placeholder")),
      "Placeholder client secret identified in error"
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 11. Invalid Admin Email Configuration
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 11. Invalid Admin Email Configuration ---");
  {
    const res = validateDeploymentEnv({
      ...VALID_BASELINE,
      ADMIN_EMAILS: "admin@synthetic-campus.edu, not-an-email, staff@synthetic-campus.edu",
    });
    assert(res.isValid === false, "Malformed admin email rejected");
    assert(
      res.errors.some((e) => e.includes("ADMIN_EMAILS") && e.includes("invalid email address format")),
      "Invalid email entry identified in error"
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 12. Allowed Email Domains (Empty vs Configured)
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 12. Allowed Email Domains (Empty vs Configured) ---");
  {
    // Empty allowed domains is valid under campus policy
    const resEmpty = validateDeploymentEnv({
      ...VALID_BASELINE,
      ALLOWED_EMAIL_DOMAINS: "",
    });
    assert(resEmpty.isValid === true, "Empty ALLOWED_EMAIL_DOMAINS is valid");
    assert(
      resEmpty.results.some(
        (r) => r.name === "ALLOWED_EMAIL_DOMAINS" && r.status === "PASS"
      ),
      "Empty allowed domains produces PASS status"
    );

    // Valid configured domains
    const resConfigured = validateDeploymentEnv({
      ...VALID_BASELINE,
      ALLOWED_EMAIL_DOMAINS: "synthetic-campus.edu, alumni.synthetic-campus.edu",
    });
    assert(resConfigured.isValid === true, "Valid domain list accepted");

    // Invalid domain format
    const resInvalid = validateDeploymentEnv({
      ...VALID_BASELINE,
      ALLOWED_EMAIL_DOMAINS: "invalid domain with spaces",
    });
    assert(resInvalid.isValid === false, "Invalid domain format rejected");
  }

  // ─────────────────────────────────────────────────────────────
  // 13. Demo Authentication Invariant in Production
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 13. Demo Authentication Invariant in Production ---");
  {
    const resDemoEnabled = validateDeploymentEnv({
      ...VALID_BASELINE,
      NODE_ENV: "production",
      ENABLE_DEMO_AUTH: "true",
    });
    assert(
      resDemoEnabled.isValid === false,
      "ENABLE_DEMO_AUTH=true in production causes failure"
    );
    assert(
      resDemoEnabled.errors.some((e) => e.includes("ENABLE_DEMO_AUTH=true is invalid in production")),
      "Production invariant violation identified in error"
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 14. Secret Redaction in Error Output
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 14. Secret Redaction in Error Output ---");
  {
    const SECRET_SESSION_VAL = "VERY_CONFIDENTIAL_SESSION_SECRET_ABC1234567";
    const SECRET_OAUTH_VAL = "VERY_CONFIDENTIAL_GOOGLE_CLIENT_SECRET_XYZ890";
    const SECRET_DB_PASS = "SUPER_SECRET_MONGODB_PASSWORD_9999";
    const SECRET_ADMIN_EMAIL = "super_private_admin@classified-college.edu";

    const sensitiveConfig: Record<string, string> = {
      DOMAIN: "foundit.synthetic-campus.edu",
      NEXT_PUBLIC_APP_URL: "https://foundit.synthetic-campus.edu",
      MONGODB_URI: `mongodb://admin:${SECRET_DB_PASS}@127.0.0.1:27017/foundit`, // localhost -> will trigger error
      SESSION_SECRET: SECRET_SESSION_VAL, // Valid length, but let's test if message includes it
      GOOGLE_CLIENT_ID: "synthetic-client-id-fixture",
      GOOGLE_CLIENT_SECRET: SECRET_OAUTH_VAL,
      ADMIN_EMAILS: `${SECRET_ADMIN_EMAIL}, bad-email-format`, // triggers error
      ALLOWED_EMAIL_DOMAINS: "",
      NODE_ENV: "production",
      ENABLE_DEMO_AUTH: "false",
    };

    const res = validateDeploymentEnv(sensitiveConfig);

    // Collect all generated text across all results, errors, and warnings
    const fullOutputText = [
      ...res.results.map((r) => r.message),
      ...res.errors,
      ...res.warnings,
    ].join(" ");

    assert(
      !fullOutputText.includes(SECRET_SESSION_VAL),
      "SESSION_SECRET value is never printed in output or errors"
    );
    assert(
      !fullOutputText.includes(SECRET_OAUTH_VAL),
      "GOOGLE_CLIENT_SECRET value is never printed in output or errors"
    );
    assert(
      !fullOutputText.includes(SECRET_DB_PASS),
      "MongoDB database credentials are never printed in output or errors"
    );
    assert(
      !fullOutputText.includes(SECRET_ADMIN_EMAIL),
      "Administrator email addresses are never printed in output or errors"
    );
  }

  // ─────────────────────────────────────────────────────────────
  // 15. .env Parser Robustness
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 15. .env Parser Robustness ---");
  {
    const sampleEnvFile = `
# Comment line
DOMAIN=foundit.synthetic-campus.edu
NEXT_PUBLIC_APP_URL="https://foundit.synthetic-campus.edu"
export MONGODB_URI='mongodb+srv://user:pass@cluster.mongodb.net/foundit'
SESSION_SECRET=c3ludGhldGljLXByb2Qtc2VjcmV0LWZvci10ZXN0aW5nLW9ubHktMzItYnl0ZXM= # Inline comment
EMPTY_VAR=
`;
    const parsed = parseEnvFileContent(sampleEnvFile);
    assert(parsed.DOMAIN === "foundit.synthetic-campus.edu", "Unquoted key parsed");
    assert(
      parsed.NEXT_PUBLIC_APP_URL === "https://foundit.synthetic-campus.edu",
      "Double quoted key parsed without quotes"
    );
    assert(
      parsed.MONGODB_URI === "mongodb+srv://user:pass@cluster.mongodb.net/foundit",
      "Export keyword and single quotes handled"
    );
    assert(
      parsed.SESSION_SECRET === "c3ludGhldGljLXByb2Qtc2VjcmV0LWZvci10ZXN0aW5nLW9ubHktMzItYnl0ZXM=",
      "Inline comment stripped correctly"
    );
    assert(parsed.EMPTY_VAR === "", "Empty variable parsed");
  }

  console.log("\n=================================================================");
  console.log(`   Test Suite Complete: ${passed}/${total} assertions passed!`);
  console.log("=================================================================\n");
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
