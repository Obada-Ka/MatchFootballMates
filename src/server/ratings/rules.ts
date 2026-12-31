import { DomainError } from "../errors";

export const POSITIONS = ["GOALKEEPER", "DEFENDER", "MIDFIELDER", "FORWARD"] as const;
export type Position = (typeof POSITIONS)[number];

export const SCORE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Official score in half points: 1, 1.5 ... 10 (dot or comma) -> 2 ... 20.
 * Anything else, including 0.5, 10.5, 6.25 and non-numbers, is a VALIDATION error.
 */
export function parseScore(input: string | number): number {
  let value: number;
  if (typeof input === "number") {
    value = input;
  } else {
    const text = input.trim().replace(",", ".");
    if (!/^\d{1,2}(\.\d+)?$/.test(text)) throw new DomainError("VALIDATION", "Invalid score");
    value = Number(text);
  }
  const halves = value * 2;
  if (!Number.isFinite(halves) || !Number.isInteger(halves) || halves < 2 || halves > 20) {
    throw new DomainError("VALIDATION", "Invalid score");
  }
  return halves;
}

export function parsePosition(input: unknown): Position {
  if (typeof input === "string" && (POSITIONS as readonly string[]).includes(input)) {
    return input as Position;
  }
  throw new DomainError("VALIDATION", "Invalid position");
}

export function scoreWindow(kickoffAt: Date): { opensAt: Date; closesAt: Date } {
  return { opensAt: kickoffAt, closesAt: new Date(kickoffAt.getTime() + SCORE_WINDOW_MS) };
}

/** Allowed from kickoff up to and including kickoff + 7 days. */
export function assertInWindow(kickoffAt: Date, now: Date): void {
  const { opensAt, closesAt } = scoreWindow(kickoffAt);
  if (now.getTime() < opensAt.getTime()) throw new DomainError("MATCH_CLOSED");
  if (now.getTime() > closesAt.getTime()) throw new DomainError("RATING_WINDOW_CLOSED");
}
