import { assertCan, can, type Actor } from "../authz/policy";
import type { Deps } from "../deps";
import { DomainError } from "../errors";
import { scoreWindow, type Position } from "./rules";

export type ScoreRow = {
  userId: string;
  name: string | null;
  noShow: boolean;
  /** Current official score in half points, or null when not scored. */
  score: number | null;
  position: Position | null;
  /** Admin names; this query is admin-only, so they never reach a player. */
  createdByName: string | null;
  updatedByName: string | null;
  /** False for the admin's own row and for no-shows. */
  canScore: boolean;
};

export type MatchScores = { closesAt: Date; open: boolean; rows: ScoreRow[] };

/**
 * Every seated player of a match (no-shows flagged) with the current official
 * score and who entered / last changed it.
 *
 * Permission: `attendance:mark`. The `rating:write` check needs a playerId that
 * is not known yet, and this is a read of the whole roster, so the unconditional
 * admin-level action is the right gate; the per-row self rule is applied with
 * `can("rating:write", { playerId })` into `canScore`.
 */
export async function getMatchScoresForAdmin(
  deps: Deps,
  actor: Actor | null,
  matchId: string,
): Promise<MatchScores> {
  assertCan(actor, "attendance:mark", null);
  const match = await deps.db.match.findUnique({
    where: { id: matchId },
    select: { kickoffAt: true, status: true },
  });
  if (!match) throw new DomainError("NOT_FOUND");
  const { opensAt, closesAt } = scoreWindow(match.kickoffAt);
  const now = deps.clock().getTime();
  const open =
    match.status === "SCHEDULED" && now >= opensAt.getTime() && now <= closesAt.getTime();

  const regs = await deps.db.registration.findMany({
    where: { matchId, status: "SEATED" },
    orderBy: [{ queuedAt: "asc" }, { id: "asc" }],
    select: { userId: true, noShow: true, user: { select: { name: true } } },
  });
  const ratings = await deps.db.rating.findMany({
    where: { matchId, playerId: { in: regs.map((r) => r.userId) } },
    select: {
      playerId: true,
      scoreHalves: true,
      position: true,
      createdBy: { select: { name: true } },
      updatedBy: { select: { name: true } },
    },
  });
  const byPlayer = new Map(ratings.map((r) => [r.playerId, r]));
  const rows = regs.map((r): ScoreRow => {
    const rating = byPlayer.get(r.userId);
    return {
      userId: r.userId,
      name: r.user.name,
      noShow: r.noShow,
      score: rating?.scoreHalves ?? null,
      position: rating?.position ?? null,
      createdByName: rating?.createdBy?.name ?? null,
      updatedByName: rating?.updatedBy?.name ?? null,
      canScore: !r.noShow && can(actor, "rating:write", { playerId: r.userId }),
    };
  });
  return { closesAt, open, rows };
}
