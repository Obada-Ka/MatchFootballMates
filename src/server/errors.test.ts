import { describe, expect, it } from "vitest";
import { DomainError, ERROR_CODES, isDomainError } from "./errors";

describe("errors", () => {
  it("lists the codes without duplicates", () => {
    expect(ERROR_CODES).toHaveLength(10);
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
  });

  it("DomainError carries code, details and name", () => {
    const e = new DomainError("NOT_FOUND", "nope", { id: "x" });
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe("DomainError");
    expect(e.code).toBe("NOT_FOUND");
    expect(e.details).toEqual({ id: "x" });
  });

  it("isDomainError tells domain errors from others", () => {
    expect(isDomainError(new DomainError("VALIDATION"))).toBe(true);
    expect(isDomainError(new Error("x"))).toBe(false);
    expect(isDomainError({ code: "VALIDATION" })).toBe(false);
    expect(isDomainError(null)).toBe(false);
  });
});
