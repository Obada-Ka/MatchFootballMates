import { TZDate, tzOffset } from "@date-fns/tz";
import { DomainError } from "@/server/errors";

const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

function formatLocal(d: TZDate): string {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Local club time ("YYYY-MM-DDTHH:mm", as a `datetime-local` input gives it) to
 * the UTC instant.
 *
 * - A time that does not exist (spring-forward gap) throws
 *   `DomainError("VALIDATION", "NONEXISTENT_LOCAL_TIME")`; `TZDate` alone would
 *   silently move it, so the result is formatted back and compared.
 * - A time that happens twice (autumn hour) resolves to the earlier instant.
 * - Malformed input throws `DomainError("VALIDATION")`.
 */
export function localToUtc(localDateTime: string, timeZone: string): Date {
  const m = LOCAL_INPUT.exec(localDateTime);
  if (!m) throw new DomainError("VALIDATION", "INVALID_LOCAL_TIME");
  const [year, month, day, hour, minute] = m.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(wall);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute
  ) {
    throw new DomainError("VALIDATION", "INVALID_LOCAL_TIME");
  }

  // Offsets in effect a day before and after: every offset the wall time can have.
  const DAY = 24 * 60 * 60_000;
  const offsets = new Set([
    tzOffset(timeZone, new Date(wall - DAY)),
    tzOffset(timeZone, new Date(wall + DAY)),
  ]);
  const instants: number[] = [];
  for (const offset of offsets) {
    const utc = wall - offset * 60_000;
    if (tzOffset(timeZone, new Date(utc)) === offset) instants.push(utc);
  }
  const earliest = Math.min(...instants);
  const result = new Date(earliest);

  // Round trip: the instant must read back as the input.
  if (instants.length === 0 || formatLocal(new TZDate(result, timeZone)) !== localDateTime) {
    throw new DomainError("VALIDATION", "NONEXISTENT_LOCAL_TIME");
  }
  return result;
}

/** UTC instant to the "YYYY-MM-DDTHH:mm" wall time in `timeZone`, for edit forms. */
export function utcToLocalInput(date: Date, timeZone: string): string {
  return formatLocal(new TZDate(date, timeZone));
}
