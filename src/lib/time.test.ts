import { describe, expect, it } from "vitest";
import { DomainError } from "@/server/errors";
import { localToUtc, utcToLocalInput } from "./time";

const BERLIN = "Europe/Berlin";

function errorOf(fn: () => unknown): DomainError {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainError) return e;
    throw e;
  }
  throw new Error("did not throw");
}

describe("localToUtc", () => {
  it("converts winter time (UTC+1)", () => {
    expect(localToUtc("2027-01-05T19:00", BERLIN).toISOString()).toBe("2027-01-05T18:00:00.000Z");
  });

  it("converts summer time (UTC+2)", () => {
    expect(localToUtc("2027-07-05T19:00", BERLIN).toISOString()).toBe("2027-07-05T17:00:00.000Z");
  });

  it("rejects a time that does not exist (spring-forward gap)", () => {
    const e = errorOf(() => localToUtc("2027-03-28T02:30", BERLIN));
    expect(e.code).toBe("VALIDATION");
    expect(e.message).toBe("NONEXISTENT_LOCAL_TIME");
  });

  it("accepts the minutes just outside the gap", () => {
    expect(localToUtc("2027-03-28T01:59", BERLIN).toISOString()).toBe("2027-03-28T00:59:00.000Z");
    expect(localToUtc("2027-03-28T03:00", BERLIN).toISOString()).toBe("2027-03-28T01:00:00.000Z");
  });

  it("takes the earlier instant for an ambiguous time (autumn hour)", () => {
    expect(localToUtc("2027-10-31T02:30", BERLIN).toISOString()).toBe("2027-10-31T00:30:00.000Z");
  });

  it("works in a zone behind UTC", () => {
    expect(localToUtc("2027-01-05T12:00", "America/New_York").toISOString()).toBe(
      "2027-01-05T17:00:00.000Z",
    );
  });

  it.each(["", "2027-01-05", "2027-01-05 19:00", "2027-01-05T19:00:00", "nope", "2027-13-01T10:00", "2027-02-30T10:00", "2027-01-05T24:00"])(
    "rejects malformed input %j",
    (input) => {
      const e = errorOf(() => localToUtc(input, BERLIN));
      expect(e.code).toBe("VALIDATION");
    },
  );
});

describe("utcToLocalInput", () => {
  it("formats the club wall time", () => {
    expect(utcToLocalInput(new Date("2027-01-05T18:00:00Z"), BERLIN)).toBe("2027-01-05T19:00");
    expect(utcToLocalInput(new Date("2027-07-05T17:00:00Z"), BERLIN)).toBe("2027-07-05T19:00");
  });

  it("round-trips with localToUtc", () => {
    for (const input of ["2027-01-05T19:00", "2027-07-05T19:45", "2027-12-31T23:59", "2027-03-28T03:00"]) {
      expect(utcToLocalInput(localToUtc(input, BERLIN), BERLIN)).toBe(input);
    }
  });
});
