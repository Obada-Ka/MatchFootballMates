/**
 * Stats periods in the club time zone: ISO weeks (Monday start, the ISO year
 * can differ from the calendar year) and calendar months. Pure functions; the
 * SQL receives the local start date as text ("2026-12-28") and the zone.
 */

export interface ParsedWeek {
  year: number;
  week: number;
  /** Local Monday of the week, "YYYY-MM-DD". */
  mondayLocal: string;
}

export interface ParsedMonth {
  year: number;
  month: number;
  /** Local first day of the month, "YYYY-MM-DD". */
  firstLocal: string;
}

const DAY_MS = 86_400_000;

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** Calendar date as a UTC midnight timestamp, for plain day arithmetic. */
function utcDay(y: number, m: number, d: number): number {
  return Date.UTC(y, m - 1, d);
}

function isoDate(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Monday (UTC-midnight ms) of ISO week 1: the week containing 4 January. */
function mondayOfWeek1(year: number): number {
  const jan4 = utcDay(year, 1, 4);
  const dow = (new Date(jan4).getUTCDay() + 6) % 7; // Monday = 0
  return jan4 - dow * DAY_MS;
}

/** ISO week of a calendar date, by the Thursday rule. */
function isoWeekOfDate(y: number, m: number, d: number): { year: number; week: number } {
  const date = utcDay(y, m, d);
  const dow = (new Date(date).getUTCDay() + 6) % 7;
  const thursday = new Date(date - dow * DAY_MS + 3 * DAY_MS);
  const year = thursday.getUTCFullYear();
  const dayOfYear = Math.round((thursday.getTime() - utcDay(year, 1, 1)) / DAY_MS);
  return { year, week: Math.floor(dayOfYear / 7) + 1 };
}

/** 52 or 53. */
function weeksInYear(year: number): number {
  return isoWeekOfDate(year, 12, 28).week;
}

export function parseIsoWeek(value: string | undefined | null): ParsedWeek | null {
  const m = /^(\d{4})-W(\d{2})$/.exec(value ?? "");
  if (!m) return null;
  const year = Number(m[1]);
  const week = Number(m[2]);
  if (week < 1 || week > weeksInYear(year)) return null;
  return { year, week, mondayLocal: isoDate(mondayOfWeek1(year) + (week - 1) * 7 * DAY_MS) };
}

export function parseMonth(value: string | undefined | null): ParsedMonth | null {
  const m = /^(\d{4})-(\d{2})$/.exec(value ?? "");
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return { year, month, firstLocal: `${pad(year, 4)}-${pad(month)}-01` };
}

export function formatIsoWeek({ year, week }: { year: number; week: number }): string {
  return `${pad(year, 4)}-W${pad(week)}`;
}

export function formatMonth({ year, month }: { year: number; month: number }): string {
  return `${pad(year, 4)}-${pad(month)}`;
}

/** The local calendar date of an instant in `timeZone`. */
function localDate(now: Date, timeZone: string): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

export function currentIsoWeek(now: Date, timeZone: string): ParsedWeek {
  const { y, m, d } = localDate(now, timeZone);
  const { year, week } = isoWeekOfDate(y, m, d);
  return parseIsoWeek(formatIsoWeek({ year, week })) as ParsedWeek;
}

export function currentMonth(now: Date, timeZone: string): ParsedMonth {
  const { y, m } = localDate(now, timeZone);
  return parseMonth(formatMonth({ year: y, month: m })) as ParsedMonth;
}

export function shiftIsoWeek(week: ParsedWeek, delta: number): ParsedWeek {
  const [y, m, d] = week.mondayLocal.split("-").map(Number) as [number, number, number];
  const { year, week: w } = isoWeekOfDate(...dateParts(utcDay(y, m, d) + delta * 7 * DAY_MS));
  return parseIsoWeek(formatIsoWeek({ year, week: w })) as ParsedWeek;
}

function dateParts(ms: number): [number, number, number] {
  const d = new Date(ms);
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
}

export function shiftMonth(month: ParsedMonth, delta: number): ParsedMonth {
  const index = month.year * 12 + (month.month - 1) + delta;
  return parseMonth(formatMonth({ year: Math.floor(index / 12), month: (index % 12) + 1 })) as ParsedMonth;
}

export const previousIsoWeek = (w: ParsedWeek) => shiftIsoWeek(w, -1);
export const nextIsoWeek = (w: ParsedWeek) => shiftIsoWeek(w, 1);
export const previousMonth = (m: ParsedMonth) => shiftMonth(m, -1);
export const nextMonth = (m: ParsedMonth) => shiftMonth(m, 1);

/** "2026-W53" to its ParsedWeek; the caller's fallback is used for invalid input. */
export function weekOrDefault(value: string | undefined, fallback: ParsedWeek): ParsedWeek {
  return parseIsoWeek(value) ?? fallback;
}

export function monthOrDefault(value: string | undefined, fallback: ParsedMonth): ParsedMonth {
  return parseMonth(value) ?? fallback;
}
