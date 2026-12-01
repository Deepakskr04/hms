"use server";

import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  SESSION_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  UserRole,
  signSessionToken,
} from "@/lib/session";
import { requireAuth, requireRole } from "@/lib/auth";
import { safeRevalidatePath } from "@/lib/safe-revalidate";

/**
 * Bootstrap default Admin & Owner accounts if the User table is completely empty.
 * Never overwrites existing users or changed passwords.
 */
async function ensureDefaultUsersExist() {
  const userCount = await prisma.user.count();
  if (userCount > 0) return;

  const adminUsername = (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
  const ownerUsername = (process.env.OWNER_USERNAME || "owner").trim().toLowerCase();
  const ownerPassword = process.env.OWNER_PASSWORD || "owner123";

  await prisma.user.createMany({
    data: [
      {
        username: adminUsername,
        name: "Front Desk Admin",
        passwordHash: hashPassword(adminPassword),
        role: "ADMIN",
        isActive: true,
      },
      {
        username: ownerUsername,
        name: "Lodge Owner",
        passwordHash: hashPassword(ownerPassword),
        role: "OWNER",
        isActive: true,
      },
    ],
    skipDuplicates: true,
  });
}

export async function loginAction(input: {
  username: string;
  password: string;
}) {
  try {
    const cleanUsername = input.username.trim().toLowerCase();
    const password = input.password;

    if (!cleanUsername || !password) {
      return { success: false, error: "Username and password are required." };
    }

    await ensureDefaultUsersExist();

    const user = await prisma.user.findUnique({
      where: { username: cleanUsername },
    });

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return { success: false, error: "Invalid username or password." };
    }

    if (!user.isActive) {
      return {
        success: false,
        error: "This account has been deactivated. Please contact the Owner.",
      };
    }

    const role: UserRole = user.role === "OWNER" ? "OWNER" : "ADMIN";
    const token = await signSessionToken({
      userId: user.id,
      username: user.username,
      name: user.name,
      role,
    });

    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_DURATION_SECONDS,
    });

    return {
      success: true,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role,
      },
    };
  } catch (error) {
    console.error("Login error:", error);
    return { success: false, error: "Unable to sign in. Please try again." };
  }
}

export async function logoutAction() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  return { success: true };
}

export async function changePasswordAction(input: {
  currentPassword: string;
  newPassword: string;
}) {
  try {
    const session = await requireAuth();

    if (!input.currentPassword || !input.newPassword) {
      return { success: false, error: "Both current and new passwords are required." };
    }

    if (input.newPassword.length < 6) {
      return { success: false, error: "New password must be at least 6 characters." };
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
    });

    if (!user || !verifyPassword(input.currentPassword, user.passwordHash)) {
      return { success: false, error: "Current password is incorrect." };
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(input.newPassword) },
    });

    return { success: true, message: "Password updated successfully." };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update password.",
    };
  }
}

export async function getUsersListAction() {
  try {
    await requireRole(["OWNER"]);
    const users = await prisma.user.findMany({
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: [{ role: "desc" }, { createdAt: "asc" }],
    });
    return { success: true, users };
  } catch (error) {
    return {
      success: false,
      users: [],
      error: error instanceof Error ? error.message : "Failed to load users.",
    };
  }
}

export async function createStaffUserAction(input: {
  username: string;
  name: string;
  password: string;
  role: UserRole;
}) {
  try {
    await requireRole(["OWNER"]);

    const cleanUsername = input.username.trim().toLowerCase();
    const cleanName = input.name.trim();

    if (!/^[a-z0-9_.-]{3,30}$/.test(cleanUsername)) {
      return {
        success: false,
        error: "Username must be 3-30 characters (letters, numbers, _, ., -).",
      };
    }

    if (!cleanName) {
      return { success: false, error: "Display name is required." };
    }

    if (!input.password || input.password.length < 6) {
      return { success: false, error: "Password must be at least 6 characters." };
    }

    const existing = await prisma.user.findUnique({
      where: { username: cleanUsername },
    });
    if (existing) {
      return { success: false, error: `Username "${cleanUsername}" already exists.` };
    }

    const user = await prisma.user.create({
      data: {
        username: cleanUsername,
        name: cleanName,
        passwordHash: hashPassword(input.password),
        role: input.role === "OWNER" ? "OWNER" : "ADMIN",
        isActive: true,
      },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    safeRevalidatePath("/");
    return { success: true, user, message: `Created account "${cleanUsername}".` };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create user.",
    };
  }
}

export async function toggleUserActiveAction(userId: string) {
  try {
    const session = await requireAuth();
    if (session.role !== "OWNER") {
      return { success: false, error: "Only Owners can manage staff accounts." };
    }
    if (session.userId === userId) {
      return { success: false, error: "You cannot deactivate your own active account." };
    }

    const target = await prisma.user.findUnique({ where: { id: userId } });
    if (!target) {
      return { success: false, error: "User not found." };
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { isActive: !target.isActive },
    });

    return {
      success: true,
      isActive: updated.isActive,
      message: `${updated.username} is now ${updated.isActive ? "active" : "disabled"}.`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update user status.",
    };
  }
}

export async function resetUserPasswordAction(input: {
  userId: string;
  newPassword: string;
}) {
  try {
    await requireRole(["OWNER"]);
    if (!input.newPassword || input.newPassword.length < 6) {
      return { success: false, error: "Password must be at least 6 characters." };
    }

    const updated = await prisma.user.update({
      where: { id: input.userId },
      data: { passwordHash: hashPassword(input.newPassword) },
    });

    return {
      success: true,
      message: `Password reset for "${updated.username}".`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to reset password.",
    };
  }
}
