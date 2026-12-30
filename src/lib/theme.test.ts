import { describe, expect, it } from "vitest";
import { parseTheme, THEMES, THEME_COOKIE } from "./theme";

describe("parseTheme", () => {
  it("accepts every known theme", () => {
    for (const t of THEMES) expect(parseTheme(t)).toBe(t);
  });

  it("falls back to system for anything else", () => {
    for (const v of [undefined, null, "", "DARK", "blue", " dark"]) {
      expect(parseTheme(v)).toBe("system");
    }
  });

  it("uses the theme cookie name", () => {
    expect(THEME_COOKIE).toBe("theme");
  });
});
