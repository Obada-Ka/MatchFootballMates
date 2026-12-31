import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import de from "../../messages/de.json";
import en from "../../messages/en.json";
import ar from "../../messages/ar.json";
import { formatKickoff, formatKickoffParts, formatScore, intlLocale, weekLabel } from "./format";

describe("intlLocale", () => {
  it("uses Western digits for Arabic and keeps de and en", () => {
    expect(intlLocale("ar")).toBe("ar-u-nu-latn");
    expect(intlLocale("de")).toBe("de");
    expect(intlLocale("en")).toBe("en");
  });
});

describe("formatScore", () => {
  it("shows half goals with the locale's decimal separator", () => {
    expect(formatScore(13, "en")).toBe("6.5");
    expect(formatScore(13, "de")).toBe("6,5");
    expect(formatScore(13, "ar")).toBe("6.5");
  });

  it("shows whole goals without decimals", () => {
    for (const l of ["de", "en", "ar"] as const) {
      expect(formatScore(20, l)).toBe("10");
      expect(formatScore(0, l)).toBe("0");
    }
  });

  it("never uses Arabic-Indic digits or separators", () => {
    expect(formatScore(13, "ar")).not.toMatch(/[٠-٩٫٬]/);
  });
});

describe("formatKickoff", () => {
  // 19:00 in Berlin in winter (UTC+1) is 18:00 UTC.
  const winter = new Date("2026-01-15T18:00:00Z");
  // 19:00 in Berlin in summer (UTC+2) is 17:00 UTC.
  const summer = new Date("2026-07-15T17:00:00Z");

  it("renders the club time zone in 24-hour time", () => {
    expect(formatKickoff(winter, "en", "Europe/Berlin")).toContain("19:00");
    expect(formatKickoff(winter, "de", "Europe/Berlin")).toContain("19:00");
    expect(formatKickoff(summer, "de", "Europe/Berlin")).toContain("19:00");
  });

  it("uses Western digits for Arabic", () => {
    const out = formatKickoff(winter, "ar", "Europe/Berlin");
    expect(out).toContain("19:00");
    expect(out).not.toMatch(/[٠-٩]/);
  });

  it("does not show a 12-hour clock", () => {
    expect(formatKickoff(winter, "en", "Europe/Berlin")).not.toMatch(/[AP]M/);
  });

  it("depends on the given time zone", () => {
    expect(formatKickoff(winter, "en", "UTC")).toContain("18:00");
  });
});

describe("weekLabel", () => {
  const week = { year: 2026, week: 53 };
  const translators = {
    de: createTranslator({ locale: "de", messages: de }),
    en: createTranslator({ locale: "en", messages: en }),
    ar: createTranslator({ locale: "ar", messages: ar }),
  };

  it("formats 2026-W53 in all three languages", () => {
    expect(weekLabel(week, translators.de)).toBe("KW 53 · 2026");
    expect(weekLabel(week, translators.en)).toBe("Week 53, 2026");
    expect(weekLabel(week, translators.ar)).toBe("الأسبوع 53، 2026");
  });
});

describe("formatKickoffParts", () => {
  it("splits day and 24-hour time in the club zone", () => {
    const d = new Date("2027-01-05T18:00:00Z");
    expect(formatKickoffParts(d, "en", "Europe/Berlin").time).toBe("19:00");
    expect(formatKickoffParts(d, "de", "Europe/Berlin").day).toContain("5");
    expect(formatKickoffParts(d, "ar", "Europe/Berlin").time).toBe("19:00");
  });
});
