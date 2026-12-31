import { describe, expect, it } from "vitest";
import { formatAverage, formatScore } from "./format";
import {
  currentIsoWeek,
  currentMonth,
  formatIsoWeek,
  formatMonth,
  nextIsoWeek,
  nextMonth,
  parseIsoWeek,
  parseMonth,
  previousIsoWeek,
  previousMonth,
} from "./period";

const TZ = "Europe/Berlin";

describe("parseIsoWeek", () => {
  it("2026-W53 runs from Monday 2026-12-28", () => {
    expect(parseIsoWeek("2026-W53")).toEqual({ year: 2026, week: 53, mondayLocal: "2026-12-28" });
  });

  it("finds the Monday of week 1 and later weeks", () => {
    expect(parseIsoWeek("2027-W01")?.mondayLocal).toBe("2027-01-04");
    expect(parseIsoWeek("2026-W01")?.mondayLocal).toBe("2025-12-29");
    expect(parseIsoWeek("2026-W13")?.mondayLocal).toBe("2026-03-23");
  });

  it("rejects what is not a week", () => {
    for (const bad of ["2027-W53", "2026-W00", "2026-W54", "garbage", "", "2026-W5", "2026-53", undefined, null]) {
      expect(parseIsoWeek(bad), String(bad)).toBeNull();
    }
  });
});

describe("parseMonth", () => {
  it("parses a month", () => {
    expect(parseMonth("2026-12")).toEqual({ year: 2026, month: 12, firstLocal: "2026-12-01" });
  });
  it("rejects invalid months", () => {
    for (const bad of ["2026-13", "2026-00", "2026-1", "x", "", undefined]) {
      expect(parseMonth(bad), String(bad)).toBeNull();
    }
  });
});

describe("current period in the club time zone", () => {
  it("2026-12-31T23:30Z is already 2027-01-01 in Berlin: week 2026-W53, month 2027-01", () => {
    const now = new Date("2026-12-31T23:30:00Z");
    expect(formatIsoWeek(currentIsoWeek(now, TZ))).toBe("2026-W53");
    expect(formatMonth(currentMonth(now, TZ))).toBe("2027-01");
  });

  it("is the previous day in a zone west of UTC", () => {
    expect(formatMonth(currentMonth(new Date("2027-01-01T03:00:00Z"), "America/New_York"))).toBe("2026-12");
  });

  it("splits a week across a DST change at the right midnight", () => {
    // Clocks go forward on Sunday 2026-03-29 (02:00 -> 03:00): Monday starts at 22:00Z the day before.
    expect(formatIsoWeek(currentIsoWeek(new Date("2026-03-29T21:30:00Z"), TZ))).toBe("2026-W13");
    expect(formatIsoWeek(currentIsoWeek(new Date("2026-03-29T22:30:00Z"), TZ))).toBe("2026-W14");
    expect(parseIsoWeek("2026-W13")?.mondayLocal).toBe("2026-03-23");
  });

  it("an ISO week in early January can belong to the previous year", () => {
    expect(formatIsoWeek(currentIsoWeek(new Date("2027-01-01T12:00:00Z"), TZ))).toBe("2026-W53");
    expect(formatIsoWeek(currentIsoWeek(new Date("2027-01-04T12:00:00Z"), TZ))).toBe("2027-W01");
  });
});

describe("previous and next", () => {
  it("steps weeks over the year end", () => {
    const w53 = parseIsoWeek("2026-W53");
    if (!w53) throw new Error("week");
    expect(formatIsoWeek(nextIsoWeek(w53))).toBe("2027-W01");
    expect(formatIsoWeek(previousIsoWeek(w53))).toBe("2026-W52");
    const w1 = parseIsoWeek("2027-W01");
    if (!w1) throw new Error("week");
    expect(formatIsoWeek(previousIsoWeek(w1))).toBe("2026-W53");
  });

  it("steps months over the year end", () => {
    const dec = parseMonth("2026-12");
    const jan = parseMonth("2027-01");
    if (!dec || !jan) throw new Error("month");
    expect(formatMonth(nextMonth(dec))).toBe("2027-01");
    expect(formatMonth(previousMonth(jan))).toBe("2026-12");
  });
});

describe("average formatting", () => {
  it("13.5 over 2 matches is 6.75 (27 halves)", () => {
    expect(formatAverage(27, 2, "en")).toBe("6.75");
    expect(formatAverage(27, 2, "de")).toBe("6,75");
    expect(formatAverage(27, 2, "ar")).toBe("6.75");
  });
  it("always shows 2 decimals and rounds 6.625 up", () => {
    expect(formatAverage(16, 2, "en")).toBe("4.00");
    expect(formatAverage(53, 4, "en")).toBe("6.63");
    expect(formatAverage(43, 3, "en")).toBe("7.17");
  });
  it("totals use the score format", () => {
    expect(formatScore(27, "de")).toBe("13,5");
  });
});
