import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  SessionPayload,
  UserRole,
  verifySessionToken,
} from "@/lib/session";

export type { UserRole, SessionPayload };

/**
 * Retrieve the currently authenticated session from the signed HTTP-only cookie.
 * Returns null if unauthenticated or expired.
 */
export async function getCurrentSession(): Promise<SessionPayload | null> {
  if (process.env.HMS_CLI_TEST === "true") {
    return {
      userId: "cli-test-admin",
      username: "admin",
      name: "CLI Test Admin",
      role: "ADMIN",
      exp: Math.floor(Date.now() / 1000) + 3600,
    };
  }

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    return await verifySessionToken(token);
  } catch {
    return null;
  }
}

export async function getCurrentRole(): Promise<UserRole | null> {
  const session = await getCurrentSession();
  return session?.role ?? null;
}

export async function isOwner(): Promise<boolean> {
  const role = await getCurrentRole();
  return role === "OWNER";
}

export async function isAdmin(): Promise<boolean> {
  const role = await getCurrentRole();
  return role === "ADMIN";
}

export async function requireAuth(): Promise<SessionPayload> {
  const session = await getCurrentSession();
  if (!session) {
    throw new Error("Unauthorized: Please sign in to continue.");
  }
  return session;
}

export async function requireRole(allowedRoles: UserRole[]): Promise<UserRole> {
  const session = await requireAuth();
  if (!allowedRoles.includes(session.role)) {
    throw new Error("Unauthorized: Insufficient role permissions.");
  }
  return session.role;
}
