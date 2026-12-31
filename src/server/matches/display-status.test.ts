import { describe, expect, it } from "vitest";
import { matchDisplayStatus } from "./display-status";

const now = new Date("2027-01-05T18:00:00Z");
const future = new Date("2027-01-05T19:00:00Z");
const past = new Date("2027-01-05T17:00:00Z");

describe("matchDisplayStatus", () => {
  it("is OPEN with free seats before kick-off", () => {
    expect(matchDisplayStatus({ status: "SCHEDULED", kickoffAt: future, capacity: 10 }, 9, now)).toBe("OPEN");
  });
  it("is FULL when seated reaches capacity", () => {
    expect(matchDisplayStatus({ status: "SCHEDULED", kickoffAt: future, capacity: 10 }, 10, now)).toBe("FULL");
  });
  it("is STARTED at and after kick-off, even when full", () => {
    expect(matchDisplayStatus({ status: "SCHEDULED", kickoffAt: now, capacity: 10 }, 3, now)).toBe("STARTED");
    expect(matchDisplayStatus({ status: "SCHEDULED", kickoffAt: past, capacity: 10 }, 10, now)).toBe("STARTED");
  });
  it("is CANCELLED whatever else is true", () => {
    expect(matchDisplayStatus({ status: "CANCELLED", kickoffAt: past, capacity: 10 }, 10, now)).toBe("CANCELLED");
    expect(matchDisplayStatus({ status: "CANCELLED", kickoffAt: future, capacity: 10 }, 0, now)).toBe("CANCELLED");
  });
});
