/** Business time helpers: every business date is America/Chicago. */
export const BUSINESS_TZ = "America/Chicago";

/** YYYY-MM-DD of an instant in Central time. */
export function toCentralDate(value: Date | string | number = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function offsetMinutes(utcGuess: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: BUSINESS_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(utcGuess);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return (asUtc - utcGuess.getTime()) / 60000;
}

/** ISO instant for a Central wall-clock date and time (default 09:00). */
export function centralDateToTimestamp(date: string, time = "09:00"): string {
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = new Date(Date.UTC(y!, m! - 1, d!, hh!, mm!));
  const offset = offsetMinutes(guess);
  return new Date(guess.getTime() - offset * 60000).toISOString();
}

/** Format a date-only value (YYYY-MM-DD) without shifting it through the browser zone. */
export function formatDateOnly(value: string | null | undefined, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }): string {
  if (!value) return "—";
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

/** Format an instant in Central time. */
export function formatCentral(value: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", { ...opts, timeZone: BUSINESS_TZ }).format(date);
}

/** Value for <input type="datetime-local"> showing Central wall-clock time. */
export function toCentralLocalInput(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** Parse <input type="datetime-local"> as Central wall-clock time. */
export function fromCentralLocalInput(value: string): string | null {
  if (!value) return null;
  const [date, time] = value.split("T");
  return centralDateToTimestamp(date!, time ?? "09:00");
}
