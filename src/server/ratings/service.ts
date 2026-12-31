import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db";
import { lockScorableMatch } from "../attendance/service";
import { assertCan, type Actor } from "../authz/policy";
import type { Deps } from "../deps";
import { DomainError } from "../errors";
import { withTx } from "../tx";
import { parsePosition, parseScore, type Position } from "./rules";

/** Share-locks the registration (serialises against setNoShow's FOR UPDATE); it must be a seated non-no-show. */
async function assertScorable(tx: Tx, matchId: string, playerId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ status: string; noShow: boolean }[]>(Prisma.sql`
    SELECT status::text AS status, no_show AS "noShow" FROM registrations
    WHERE match_id = ${matchId} AND user_id = ${playerId} FOR SHARE`);
  const reg = rows[0];
  if (!reg || reg.status !== "SEATED" || reg.noShow) throw new DomainError("NOT_ELIGIBLE");
}

/**
 * Enters or corrects the one official score of a player in a match.
 * Concurrent saves are safe: the unique key makes it one row, the last save wins.
 */
export async function setMatchScore(
  deps: Deps,
  actor: Actor | null,
  input: { matchId: string; playerId: string; score: string | number; position: unknown },
): Promise<{ score: number; position: Position }> {
  assertCan(actor, "rating:write", { playerId: input.playerId });
  const halves = parseScore(input.score);
  const position = parsePosition(input.position);
  const { matchId, playerId } = input;
  return withTx(deps.db, async (tx) => {
    const now = deps.clock();
    await lockScorableMatch(tx, matchId, now);
    await assertScorable(tx, matchId, playerId);
    await tx.$executeRaw(Prisma.sql`
      INSERT INTO ratings (id, match_id, player_id, score_halves, "position", created_by_id, updated_by_id, created_at, updated_at)
      VALUES (${randomUUID()}, ${matchId}, ${playerId}, ${halves}::int, ${position}::"position",
              ${actor.id}, ${actor.id}, ${now}::timestamptz, ${now}::timestamptz)
      ON CONFLICT (match_id, player_id) DO UPDATE SET
        score_halves = EXCLUDED.score_halves, "position" = EXCLUDED."position",
        updated_by_id = EXCLUDED.updated_by_id, updated_at = EXCLUDED.updated_at`);
    return { score: halves, position };
  });
}

/** Deletes a wrongly entered score, under the same rules as saving one. Idempotent. */
export async function clearMatchScore(
  deps: Deps,
  actor: Actor | null,
  input: { matchId: string; playerId: string },
): Promise<void> {
  assertCan(actor, "rating:write", { playerId: input.playerId });
  const { matchId, playerId } = input;
  await withTx(deps.db, async (tx) => {
    await lockScorableMatch(tx, matchId, deps.clock());
    await assertScorable(tx, matchId, playerId);
    await tx.$executeRaw(Prisma.sql`
      DELETE FROM ratings WHERE match_id = ${matchId} AND player_id = ${playerId}`);
  });
}
