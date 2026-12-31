import { describe, expect, it } from "vitest";
import { DomainError } from "../errors";
import { assertInWindow, parsePosition, parseScore, scoreWindow } from "./rules";

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainError) return e.code;
    throw e;
  }
  return null;
};

describe("parseScore", () => {
  it.each([
    ["1", 2],
    ["1.5", 3],
    ["6.5", 13],
    ["6,5", 13],
    ["10", 20],
    ["10.0", 20],
    [" 7 ", 14],
    [1, 2],
    [6.5, 13],
    [10, 20],
  ])("accepts %j as %i halves", (input, halves) => {
    expect(parseScore(input)).toBe(halves);
  });

  it.each(["0.5", "0", "10.5", "11", "6.25", "abc", "", " ", "-1", "1e1", "6.5.1", "6,5,1", "0x5"])(
    "rejects %j",
    (input) => {
      expect(codeOf(() => parseScore(input))).toBe("VALIDATION");
    },
  );

  it.each([0.5, 10.5, 6.25, 0, -2, Number.NaN, Infinity])("rejects number %s", (input) => {
    expect(codeOf(() => parseScore(input))).toBe("VALIDATION");
  });
});

describe("parsePosition", () => {
  it("accepts the four positions", () => {
    for (const p of ["GOALKEEPER", "DEFENDER", "MIDFIELDER", "FORWARD"]) {
      expect(parsePosition(p)).toBe(p);
    }
  });
  it.each(["", "defender", "COACH", null, undefined, 3])("rejects %j", (input) => {
    expect(codeOf(() => parsePosition(input))).toBe("VALIDATION");
  });
});

describe("scoreWindow / assertInWindow", () => {
  const T = new Date("2027-01-05T18:00:00Z");
  const DAY = 86_400_000;

  it("is kickoff to kickoff + 7 days", () => {
    expect(scoreWindow(T)).toEqual({ opensAt: T, closesAt: new Date(T.getTime() + 7 * DAY) });
  });
  it("is closed before kickoff", () => {
    expect(codeOf(() => assertInWindow(T, new Date(T.getTime() - 1)))).toBe("MATCH_CLOSED");
  });
  it("is open at kickoff, T+1d and exactly T+7d", () => {
    expect(codeOf(() => assertInWindow(T, T))).toBeNull();
    expect(codeOf(() => assertInWindow(T, new Date(T.getTime() + DAY)))).toBeNull();
    expect(codeOf(() => assertInWindow(T, new Date(T.getTime() + 7 * DAY)))).toBeNull();
  });
  it("is closed 1 ms after T+7d", () => {
    expect(codeOf(() => assertInWindow(T, new Date(T.getTime() + 7 * DAY + 1)))).toBe(
      "RATING_WINDOW_CLOSED",
    );
  });
});
