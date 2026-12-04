import { connectToDatabase } from "@/lib/db/mongodb";
import { User, IUser, UserRole, EnrollmentStatus, AuthProvider } from "@/models/User";
import { getSession, setSessionCookie, clearSessionCookie } from "./session";
import { isCollegeEmail } from "./google";

/**
 * Limitations of Demo Mode:
 * 1. Passwordless selection: In this local evaluation demo, authentication is completed
 *    by verifying existing registered users from the database without passwords.
 * 2. Production requirement: In a production college deployment, replace this with an
 *    institutional SSO (e.g. Google Workspace for Education / SAML 2.0 / Shibboleth).
 * 3. Security invariant: The UI switcher never grants role permissions directly;
 *    roles are fetched directly from MongoDB and cryptographically signed in an HttpOnly cookie.
 */

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  googleId?: string;
  studentId?: string;
  isProfileComplete?: boolean;
  enrollmentStatus?: EnrollmentStatus;
  authProvider?: AuthProvider;
  department?: string;
  year?: string;
  avatarInitials: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

/**
 * Fixed allowlist of approved evaluation demo identities.
 * Enforces role isolation and prevents arbitrary or unapproved demo authentication.
 */
export const APPROVED_DEMO_EMAILS = [
  "sidharth.k@college.ac.in",
  "admin@college.ac.in",
  "neha.p@college.ac.in",
  "arun.m@college.ac.in",
] as const;

/**
 * Server-validated demo login: verifies the user exists in MongoDB and sets the signed session cookie.
 * Enforces strict allowlist checking to prevent unauthorized access or role manipulation.
 */
export async function authenticateDemoUser(email: string): Promise<AuthUser> {
  const normalizedEmail = email.toLowerCase().trim();

  if (!APPROVED_DEMO_EMAILS.includes(normalizedEmail as any)) {
    throw new Error(
      `Access denied: "${email}" is not an authorized demo evaluation account.`
    );
  }

  await connectToDatabase();

  let user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    // Non-destructive initialization: if an approved evaluation identity is not yet present,
    // initialize its verified persona record matching the reference specifications
    const defaultPersonas: Record<string, Partial<IUser>> = {
      "sidharth.k@college.ac.in": {
        name: "Sidharth K",
        role: "student",
        department: "B.Tech CSE",
        year: "2nd Year",
        avatarInitials: "SK",
      },
      "admin@college.ac.in": {
        name: "Campus Security Admin",
        role: "admin",
        department: "Campus Safety & Administration",
        year: "Staff",
        avatarInitials: "CA",
      },
      "neha.p@college.ac.in": {
        name: "Neha P",
        role: "student",
        department: "B.Tech ECE",
        year: "3rd Year",
        avatarInitials: "NP",
      },
      "arun.m@college.ac.in": {
        name: "Arun M",
        role: "student",
        department: "B.Tech ME",
        year: "4th Year",
        avatarInitials: "AM",
      },
    };

    const defaultStudentIds: Record<string, string> = {
      "sidharth.k@college.ac.in": "23CSE042",
      "neha.p@college.ac.in": "22ECE018",
      "arun.m@college.ac.in": "21ME035",
      "admin@college.ac.in": "ADMIN-001",
    };

    const persona = defaultPersonas[normalizedEmail];
    if (persona) {
      user = await User.create({
        email: normalizedEmail,
        name: persona.name,
        role: persona.role,
        department: persona.department,
        year: persona.year,
        studentId: defaultStudentIds[normalizedEmail],
        isProfileComplete: true,
        enrollmentStatus: "in_person_verified",
        authProvider: "demo",
        avatarInitials: persona.avatarInitials,
      });
    } else {
      throw new Error(`User with email "${normalizedEmail}" not found in database`);
    }
  } else if (user.role === "student" && user.enrollmentStatus !== "in_person_verified") {
    // Ensure existing approved demo personas reflect the verified student status for evaluation
    user.enrollmentStatus = "in_person_verified";
    user.isProfileComplete = true;
    await user.save();
  }

  // Issue the server-signed session cookie using the database-verified role
  await setSessionCookie({
    userId: user._id.toString(),
    role: user.role,
    email: user.email,
  });

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    googleId: user.googleId,
    studentId: user.studentId,
    isProfileComplete: user.isProfileComplete,
    enrollmentStatus: user.enrollmentStatus,
    authProvider: user.authProvider,
    department: user.department,
    year: user.year,
    avatarInitials: user.avatarInitials,
    verifiedBy: user.verifiedBy?.toString(),
    verifiedAt: user.verifiedAt?.toISOString(),
  };
}

/**
 * Retrieves the currently authenticated user by reading the session and fetching the fresh DB record.
 */
export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const session = await getSession();
    if (!session) {
      return null;
    }

    await connectToDatabase();
    const user = await User.findById(session.userId).maxTimeMS(4000);
    if (!user) {
      await clearSessionCookie();
      return null;
    }

    // If student has an official college email address, their enrollment is certified by college email ownership
    const isVerifiedCollegeStudent = user.role === "student" && isCollegeEmail(user.email);
    const resolvedEnrollmentStatus = isVerifiedCollegeStudent
      ? "in_person_verified"
      : (user.enrollmentStatus || "unverified");

    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role, // Determined strictly by server-side DB record
      googleId: user.googleId,
      studentId: user.studentId,
      isProfileComplete: Boolean(user.isProfileComplete),
      enrollmentStatus: resolvedEnrollmentStatus,
      authProvider: user.authProvider || "demo",
      department: user.department,
      year: user.year,
      avatarInitials: user.avatarInitials,
      verifiedBy: user.verifiedBy?.toString(),
      verifiedAt: user.verifiedAt?.toISOString(),
    };
  } catch (err: any) {
    console.error("Failed to resolve current user session:", err?.message || "Session database query failed");
    return null;
  }
}

/**
 * Server-side guard: Ensures the user has an active session with the required role
 */
export async function requireUserRole(requiredRole?: UserRole): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("Unauthorized: Active session required");
  }

  if (requiredRole && user.role !== requiredRole) {
    throw new Error(`Forbidden: Requires '${requiredRole}' role, got '${user.role}'`);
  }

  return user;
}
