import { describe, expect, it } from "vitest";
import { safeCallbackUrl } from "./callback-url";

describe("safeCallbackUrl", () => {
  it("keeps a same-origin path with query", () => {
    expect(safeCallbackUrl("/de/me?x=1", "de")).toBe("/de/me?x=1");
    expect(safeCallbackUrl("/en", "de")).toBe("/en");
  });
  it.each([
    ["protocol-relative", "//evil.com"],
    ["absolute", "https://evil.com"],
    ["backslash", "/\\evil"],
    ["encoded-free backslash after path", "/de\\..\\evil"],
    ["javascript", "javascript:alert(1)"],
    ["no leading slash", "de/me"],
    ["control character", "/de/\n/evil"],
    ["empty", ""],
  ])("falls back for %s", (_name, raw) => {
    expect(safeCallbackUrl(raw, "ar")).toBe("/ar");
  });
  it("falls back for null and undefined", () => {
    expect(safeCallbackUrl(null, "en")).toBe("/en");
    expect(safeCallbackUrl(undefined, "en")).toBe("/en");
  });
});
