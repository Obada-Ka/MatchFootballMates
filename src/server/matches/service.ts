import { Prisma, type Match } from "@/generated/prisma/client";
import { z } from "zod";
import { assertCan, type Actor } from "../authz/policy";
import type { Deps } from "../deps";
import { DomainError } from "../errors";
import { fillFreeSeats } from "../registrations/service";
import { withTx } from "../tx";

const location = z.string().trim().min(2).max(120);
const capacity = z.number().int().min(2).max(100);
const notes = z
  .string()
  .max(500)
  .nullable()
  .transform((v) => (v === null || v.trim() === "" ? null : v.trim()));

function parse<T>(schema: z.ZodType<T>, value: unknown, field: string): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new DomainError("VALIDATION", `INVALID_${field.toUpperCase()}`);
  return result.data;
}

function validDate(value: unknown): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new DomainError("VALIDATION", "INVALID_KICKOFF");
  }
  return value;
}

export type CreateMatchInput = {
  kickoffAt: Date;
  location: string;
  capacity: number;
  notes?: string | null;
};

export type UpdateMatchPatch = {
  kickoffAt?: Date;
  location?: string;
  capacity?: number;
  notes?: string | null;
};

export async function createMatch(
  deps: Deps,
  actor: Actor | null,
  input: CreateMatchInput,
): Promise<Match> {
  assertCan(actor, "match:manage", null);
  const kickoffAt = validDate(input.kickoffAt);
  const data = {
    location: parse(location, input.location, "location"),
    capacity: parse(capacity, input.capacity, "capacity"),
    notes: parse(notes, input.notes ?? null, "notes"),
  };
  const now = deps.clock();
  if (kickoffAt.getTime() <= now.getTime()) throw new DomainError("MATCH_CLOSED");
  return deps.db.match.create({
    data: { ...data, kickoffAt, createdById: actor.id, createdAt: now, updatedAt: now },
  });
}

type LockedMatch = {
  id: string;
  kickoffAt: Date;
  location: string;
  capacity: number;
  status: "SCHEDULED" | "CANCELLED";
};

/** Takes the row lock (`SELECT ... FOR UPDATE`); NOT_FOUND when the match does not exist. */
async function lockMatch(tx: Prisma.TransactionClient, matchId: string): Promise<LockedMatch> {
  const rows = await tx.$queryRaw<LockedMatch[]>(Prisma.sql`
    SELECT id, kickoff_at AS "kickoffAt", location, capacity, status::text AS status
    FROM matches WHERE id = ${matchId} FOR UPDATE`);
  const row = rows[0];
  if (!row) throw new DomainError("NOT_FOUND");
  return row;
}

/**
 * Edits a match. After kick-off only the notes may change (a value equal to the
 * current one is accepted, so an unchanged form can be saved).
 */
export async function updateMatch(
  deps: Deps,
  actor: Actor | null,
  matchId: string,
  patch: UpdateMatchPatch,
): Promise<Match> {
  assertCan(actor, "match:manage", null);
  const next = {
    kickoffAt: patch.kickoffAt === undefined ? undefined : validDate(patch.kickoffAt),
    location: patch.location === undefined ? undefined : parse(location, patch.location, "location"),
    capacity: patch.capacity === undefined ? undefined : parse(capacity, patch.capacity, "capacity"),
    notes: patch.notes === undefined ? undefined : parse(notes, patch.notes, "notes"),
  };

  return withTx(deps.db, async (tx) => {
    const current = await lockMatch(tx, matchId);
    if (current.status === "CANCELLED") throw new DomainError("MATCH_CANCELLED");
    const now = deps.clock();

    const kickoffChanged =
      next.kickoffAt !== undefined && next.kickoffAt.getTime() !== current.kickoffAt.getTime();
    const capacityChanged = next.capacity !== undefined && next.capacity !== current.capacity;
    const locationChanged = next.location !== undefined && next.location !== current.location;

    if (current.kickoffAt.getTime() <= now.getTime()) {
      if (kickoffChanged || capacityChanged || locationChanged) {
        throw new DomainError("MATCH_CLOSED");
      }
    } else if (kickoffChanged && next.kickoffAt && next.kickoffAt.getTime() <= now.getTime()) {
      throw new DomainError("MATCH_CLOSED");
    }

    if (capacityChanged && next.capacity !== undefined) {
      const seated = await tx.registration.count({ where: { matchId, status: "SEATED" } });
      if (next.capacity < seated) throw new DomainError("CAPACITY_BELOW_SEATED", undefined, { seated });
    }

    // Raising the capacity seats players from the waitlist, in the same locked transaction.
    if (capacityChanged && next.capacity !== undefined && next.capacity > current.capacity) {
      await fillFreeSeats(tx, matchId, next.capacity, now);
    }

    return tx.match.update({
      where: { id: matchId },
      data: {
        ...(next.kickoffAt !== undefined && { kickoffAt: next.kickoffAt }),
        ...(next.location !== undefined && { location: next.location }),
        ...(next.capacity !== undefined && { capacity: next.capacity }),
        ...(next.notes !== undefined && { notes: next.notes }),
        updatedAt: now,
      },
    });
  });
}

/** Cancels a match, before or after kick-off. Idempotent; seats are never refilled. */
export async function cancelMatch(
  deps: Deps,
  actor: Actor | null,
  matchId: string,
): Promise<{ id: string }> {
  assertCan(actor, "match:manage", null);
  return withTx(deps.db, async (tx) => {
    const current = await lockMatch(tx, matchId);
    if (current.status !== "CANCELLED") {
      await tx.match.update({
        where: { id: matchId },
        data: { status: "CANCELLED", updatedAt: deps.clock() },
      });
    }
    return { id: matchId };
  });
}
