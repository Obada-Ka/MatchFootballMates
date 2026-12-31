import { describe, expect, it } from "vitest";
import { parsePoolMax } from "./db";

describe("parsePoolMax", () => {
  it("keeps the pg default when unset or empty", () => {
    expect(parsePoolMax(undefined)).toBeUndefined();
    expect(parsePoolMax("  ")).toBeUndefined();
  });
  it("accepts whole numbers from 1 to 100", () => {
    expect(parsePoolMax("1")).toBe(1);
    expect(parsePoolMax("20")).toBe(20);
  });
  it("ignores invalid values", () => {
    for (const v of ["0", "-1", "1.5", "abc", "101"]) expect(parsePoolMax(v)).toBeUndefined();
  });
});
