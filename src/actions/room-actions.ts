"use server";

import { prisma } from "@/lib/prisma";
import { getCurrentRole } from "@/lib/auth";
import { safeRevalidatePath } from "@/lib/safe-revalidate";
import { RoomStatus, RoomMode } from "@/types/enums";

export interface RoomActionResult {
  success: boolean;
  message?: string;
  error?: string;
}

/**
 * Toggles room status between NEEDS_CLEANING -> AVAILABLE,
 * or flags / unflags MAINTENANCE.
 */
export async function updateRoomStatus(
  roomId: string,
  newStatus: RoomStatus
): Promise<RoomActionResult> {
  try {
    const room = await prisma.room.findUnique({
      where: { id: roomId },
    });

    if (!room) {
      return { success: false, error: "Room not found" };
    }

    // Protect permanently non-bookable rooms (102 PERSONAL, 104 STORE_ROOM)
    if (room.mode === RoomMode.PERSONAL || room.mode === RoomMode.STORE_ROOM) {
      return {
        success: false,
        error: `Room ${room.roomNumber} is locked for ${room.mode} use and cannot be changed manually`,
      };
    }

    if (room.status === RoomStatus.OCCUPIED && newStatus !== RoomStatus.OCCUPIED) {
      return {
        success: false,
        error: `Room ${room.roomNumber} is currently OCCUPIED. Please check out or swap the guest first.`,
      };
    }

    await prisma.room.update({
      where: { id: roomId },
      data: { status: newStatus },
    });

    safeRevalidatePath("/");
    safeRevalidatePath("/bookings");
    return {
      success: true,
      message: `Room ${room.roomNumber} updated to ${newStatus.replace(/_/g, " ")}`,
    };
  } catch (error) {
    console.error("Error updating room status:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update room",
    };
  }
}

/**
 * Convenience action: Mark cleaned room as ready & available
 */
export async function markRoomCleaned(roomId: string): Promise<RoomActionResult> {
  return updateRoomStatus(roomId, RoomStatus.AVAILABLE);
}

/**
 * Convenience action: Manually mark an available/maintenance room as needing cleaning
 */
export async function markRoomNeedsCleaning(roomId: string): Promise<RoomActionResult> {
  return updateRoomStatus(roomId, RoomStatus.NEEDS_CLEANING);
}

/**
 * Manually flag a room for Maintenance AND create a corresponding HotelIssue
 * so every maintenance event appears on the Issues tab.
 */
export async function markRoomForMaintenance(input: {
  roomId: string;
  title: string;
  priority?: "NORMAL" | "URGENT";
}): Promise<RoomActionResult> {
  try {
    const role = (await getCurrentRole()) || "ADMIN";
    const cleanTitle = input.title?.trim();
    if (!cleanTitle) {
      return { success: false, error: "Please enter a maintenance issue description." };
    }

    const result = await prisma.$transaction(async (tx) => {
      const room = await tx.room.findUnique({ where: { id: input.roomId } });
      if (!room) throw new Error("Room not found.");

      if (room.mode === RoomMode.PERSONAL || room.mode === RoomMode.STORE_ROOM) {
        throw new Error(`Room ${room.roomNumber} is locked (${room.mode}).`);
      }

      await tx.hotelIssue.create({
        data: {
          roomId: room.id,
          title: cleanTitle,
          priority: input.priority === "URGENT" ? "URGENT" : "NORMAL",
          status: "OPEN",
          blockRoom: true,
          loggedBy: role,
        },
      });

      const isOccupied = room.status === RoomStatus.OCCUPIED;
      if (!isOccupied) {
        await tx.room.update({
          where: { id: room.id },
          data: { status: RoomStatus.MAINTENANCE },
        });
      }

      return { roomNumber: room.roomNumber, isOccupied };
    });

    safeRevalidatePath("/");
    safeRevalidatePath("/issues");
    safeRevalidatePath("/bookings");

    return {
      success: true,
      message: result.isOccupied
        ? `Maintenance issue logged for Room ${result.roomNumber}. Room will move to Maintenance upon checkout.`
        : `Room ${result.roomNumber} marked for Maintenance and logged in Issues tab.`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to mark room for maintenance",
    };
  }
}

/**
 * Convenience action: Toggle maintenance status
 */
export async function toggleRoomMaintenance(
  roomId: string,
  enableMaintenance: boolean
): Promise<RoomActionResult> {
  return updateRoomStatus(
    roomId,
    enableMaintenance ? RoomStatus.MAINTENANCE : RoomStatus.AVAILABLE
  );
}
