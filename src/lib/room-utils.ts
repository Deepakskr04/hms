export function formatWingName(wing: string): string {
  switch (wing) {
    case "GROUND_FLOOR":
      return "Ground Floor";
    case "FIRST_FLOOR":
      return "1st Floor";
    case "NEW_SIDE_1F":
      return "2nd Floor";
    default:
      return wing.replace(/_/g, " ");
  }
}

export function isLockedRoomMode(mode: string): boolean {
  return mode === "PERSONAL" || mode === "STORE_ROOM";
}
