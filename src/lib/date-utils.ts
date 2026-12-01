/**
 * Standardize any date to 12:00:00 PM local time
 */
export function toTwelvePM(dateInput: string | Date): Date {
  if (typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const [y, m, day] = dateInput.trim().split("-").map(Number);
    return new Date(y, m - 1, day, 12, 0, 0, 0);
  }
  const d = new Date(dateInput);
  d.setHours(12, 0, 0, 0);
  return d;
}

/**
 * Format a Date as YYYY-MM-DD in local time (for <input type="date" />)
 */
export function toLocalDateInputString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
