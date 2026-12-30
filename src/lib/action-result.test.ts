import { describe, expect, it } from "vitest";
import { toActionResult } from "./action-result";
import { DomainError } from "@/server/errors";

describe("toActionResult", () => {
  it("wraps a value", async () => {
    expect(await toActionResult(async () => 42)).toEqual({ ok: true, data: 42 });
  });

  it("turns a DomainError into a failed result", async () => {
    const r = await toActionResult(async () => {
      throw new DomainError("MATCH_CLOSED", "closed");
    });
    expect(r).toEqual({ ok: false, code: "MATCH_CLOSED", message: "closed" });
  });

  it("falls back to the code as message", async () => {
    const r = await toActionResult(async () => {
      throw new DomainError("FORBIDDEN");
    });
    expect(r).toEqual({ ok: false, code: "FORBIDDEN", message: "FORBIDDEN" });
  });

  it("rethrows other errors", async () => {
    await expect(
      toActionResult(async () => {
        throw new TypeError("boom");
      }),
    ).rejects.toThrow(TypeError);
  });
});
