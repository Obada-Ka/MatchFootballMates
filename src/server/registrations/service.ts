import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db";
import { assertCan, type Actor } from "../authz/policy";
import type { Deps } from "../deps";
import { DomainError } from "../errors";
import { viewerStatuses, type ViewerStatus } from "../matches/queries";
import { withTx } from "../tx";

/*
 * ADR-0010: every mutation first takes `SELECT ... FOR UPDATE` on the match row.
 * All registrations of one match are therefore changed one transaction at a time
 * (READ COMMITTED is enough), so seats can never be over-assigned and the queue
 * order is the order in which transactions obtained the lock.
 */

type LockedMatch = { id: string; capacity: number; status: string; kickoffAt: Date };

/** Locks the match row, then rejects a missing, cancelled or started match. */
async function lockOpenMatch(tx: Tx, matchId: string, now: Date): Promise<LockedMatch> {
  const rows = await tx.$queryRaw<LockedMatch[]>(Prisma.sql`
    SELECT id, capacity, status::text AS status, kickoff_at AS "kickoffAt"
    FROM matches WHERE id = ${matchId} FOR UPDATE`);
  const match = rows[0];
  if (!match) throw new DomainError("NOT_FOUND");
  if (match.status === "CANCELLED") throw new DomainError("MATCH_CANCELLED");
  if (match.kickoffAt.getTime() <= now.getTime()) throw new DomainError("MATCH_CLOSED");
  return match;
}

/**
 * Seats the first `capacity - seated` waitlisted players, in queue order
 * (`queued_at, id`). The only place where a waitlisted row becomes seated.
 * The caller must hold the match lock. Returns the promoted user ids in queue order.
 */
export async function fillFreeSeats(
  tx: Tx,
  matchId: string,
  capacity: number,
  now: Date,
): Promise<string[]> {
  const rows = await tx.$queryRaw<{ userId: string; queuedAt: Date; id: string }[]>(Prisma.sql`
    UPDATE registrations
    SET status = 'SEATED'::registration_status, seated_at = ${now}::timestamptz, updated_at = ${now}::timestamptz
    WHERE id IN (
      SELECT id FROM registrations
      WHERE match_id = ${matchId} AND status = 'WAITLISTED'::registration_status
      ORDER BY queued_at, id
      LIMIT GREATEST(
        ${capacity}::int - (
          SELECT count(*)::int FROM registrations
          WHERE match_id = ${matchId} AND status = 'SEATED'::registration_status
        ),
        0
      )
    )
    RETURNING user_id AS "userId", queued_at AS "queuedAt", id`);
  return rows
    .sort((a, b) => a.queuedAt.getTime() - b.queuedAt.getTime() || a.id.localeCompare(b.id))
    .map((r) => r.userId);
}

export type JoinResult = ViewerStatus;

function isUniqueViolation(e: unknown): boolean {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError)) return false;
  return e.code === "P2002" || (e.code === "P2010" && (e.meta as { code?: unknown } | undefined)?.code === "23505");
}

async function currentStatus(db: Deps["db"], matchId: string, userId: string): Promise<JoinResult> {
  const status = (await viewerStatuses(db, [matchId], userId)).get(matchId);
  if (!status) throw new DomainError("NOT_FOUND");
  return status;
}

/**
 * Joins a match: a seat while seats are free, otherwise the back of the waitlist.
 * Idempotent: a user who is already seated or waitlisted gets that state back.
 * A rejoin after a cancel goes to the back of the queue.
 */
export async function joinMatch(
  deps: Deps,
  actor: Actor | null,
  input: { matchId: string },
): Promise<JoinResult> {
  assertCan(actor, "registration:join", null);
  const { matchId } = input;
  try {
    return await withTx(deps.db, async (tx) => {
      const now = deps.clock();
      const match = await lockOpenMatch(tx, matchId, now);
      const existing = await tx.registration.findUnique({
        where: { matchId_userId: { matchId, userId: actor.id } },
        select: { status: true },
      });
      if (existing && existing.status !== "CANCELLED") return currentStatus(tx, matchId, actor.id);

      await tx.$executeRaw(Prisma.sql`
        INSERT INTO registrations (id, match_id, user_id, status, queued_at, seated_at, cancelled_at, no_show, created_at, updated_at)
        VALUES (${randomUUID()}, ${matchId}, ${actor.id}, 'WAITLISTED'::registration_status,
                ${now}::timestamptz, NULL, NULL, false, ${now}::timestamptz, ${now}::timestamptz)
        ON CONFLICT (match_id, user_id) DO UPDATE SET
          status = 'WAITLISTED'::registration_status, queued_at = ${now}::timestamptz,
          seated_at = NULL, cancelled_at = NULL, no_show = false, updated_at = ${now}::timestamptz`);
      await fillFreeSeats(tx, matchId, match.capacity, now);
      return currentStatus(tx, matchId, actor.id);
    });
  } catch (e) {
    // The match lock makes this unreachable in practice. A unique violation
    // aborts the Postgres transaction, so the re-read runs outside of it.
    if (!isUniqueViolation(e)) throw e;
    return currentStatus(deps.db, matchId, actor.id);
  }
}

/** Cancels the user's active registration (a no-op without one) and refills freed seats. */
async function release(
  deps: Deps,
  matchId: string,
  userId: string,
): Promise<{ promotedUserIds: string[] }> {
  return withTx(deps.db, async (tx) => {
    const now = deps.clock();
    const match = await lockOpenMatch(tx, matchId, now);
    const changed = await tx.registration.updateMany({
      where: { matchId, userId, status: { in: ["SEATED", "WAITLISTED"] } },
      data: { status: "CANCELLED", cancelledAt: now, seatedAt: null, updatedAt: now },
    });
    if (changed.count === 0) return { promotedUserIds: [] };
    return { promotedUserIds: await fillFreeSeats(tx, matchId, match.capacity, now) };
  });
}

/** The player leaves a match. Idempotent. The promoted ids are for a later notification. */
export async function cancelRegistration(
  deps: Deps,
  actor: Actor | null,
  input: { matchId: string },
): Promise<{ promotedUserIds: string[] }> {
  assertCan(actor, "registration:cancelOwn", { userId: actor?.id ?? "" });
  return release(deps, input.matchId, actor.id);
}

/** An admin removes any player's registration. Idempotent. */
export async function removeRegistration(
  deps: Deps,
  actor: Actor | null,
  input: { matchId: string; userId: string },
): Promise<{ promotedUserIds: string[] }> {
  assertCan(actor, "registration:remove", null);
  return release(deps, input.matchId, input.userId);
}
