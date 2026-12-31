import { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db";
import { assertCan, type Actor } from "../authz/policy";
import type { Deps } from "../deps";
import { DomainError } from "../errors";
import { assertInWindow } from "../ratings/rules";
import { withTx } from "../tx";

/**
 * Locks the match row `FOR SHARE` and checks it exists, is not cancelled and is
 * inside the scoring window. Shared by attendance and score writes.
 */
export async function lockScorableMatch(tx: Tx, matchId: string, now: Date): Promise<{ kickoffAt: Date }> {
  const rows = await tx.$queryRaw<{ id: string; status: string; kickoffAt: Date }[]>(Prisma.sql`
    SELECT id, status::text AS status, kickoff_at AS "kickoffAt"
    FROM matches WHERE id = ${matchId} FOR SHARE`);
  const match = rows[0];
  if (!match) throw new DomainError("NOT_FOUND");
  if (match.status === "CANCELLED") throw new DomainError("MATCH_CANCELLED");
  assertInWindow(match.kickoffAt, now);
  return { kickoffAt: match.kickoffAt };
}

/**
 * Marks or unmarks a seated player as a no-show, from kickoff to kickoff + 7 days.
 * An existing rating is kept: the stats leave out ratings of no-shows (step 7),
 * and unmarking brings them back.
 */
export async function setNoShow(
  deps: Deps,
  actor: Actor | null,
  input: { matchId: string; userId: string; noShow: boolean },
): Promise<{ noShow: boolean }> {
  assertCan(actor, "attendance:mark", null);
  const { matchId, userId, noShow } = input;
  return withTx(deps.db, async (tx) => {
    const now = deps.clock();
    await lockScorableMatch(tx, matchId, now);
    const rows = await tx.$queryRaw<{ status: string }[]>(Prisma.sql`
      SELECT status::text AS status FROM registrations
      WHERE match_id = ${matchId} AND user_id = ${userId} FOR UPDATE`);
    if (rows[0]?.status !== "SEATED") throw new DomainError("NOT_ELIGIBLE");
    await tx.$executeRaw(Prisma.sql`
      UPDATE registrations SET no_show = ${noShow}, updated_at = ${now}::timestamptz
      WHERE match_id = ${matchId} AND user_id = ${userId}`);
    return { noShow };
  });
}
