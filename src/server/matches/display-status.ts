export type MatchDisplayStatus = "OPEN" | "FULL" | "STARTED" | "CANCELLED";

/**
 * What a visitor sees as the state of a match: cancelled first, then started
 * (kick-off reached), then full (every seat taken), otherwise open.
 */
export function matchDisplayStatus(
  match: { status: "SCHEDULED" | "CANCELLED"; kickoffAt: Date; capacity: number },
  seated: number,
  now: Date,
): MatchDisplayStatus {
  if (match.status === "CANCELLED") return "CANCELLED";
  if (match.kickoffAt.getTime() <= now.getTime()) return "STARTED";
  if (seated >= match.capacity) return "FULL";
  return "OPEN";
}
