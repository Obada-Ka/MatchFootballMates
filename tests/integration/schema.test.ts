import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { testDb } from "./setup";
import { createMatch, createRegistration, createUser } from "./helpers";

const T0 = new Date("2027-01-05T18:00:00Z");
const KICKOFF = new Date("2027-01-12T18:00:00Z");

async function seed() {
  const admin = await createUser({ role: "ADMIN" });
  const player = await createUser();
  const match = await createMatch({ createdById: admin.id, kickoffAt: KICKOFF });
  await createRegistration({ matchId: match.id, userId: player.id, status: "SEATED", queuedAt: T0 });
  return { admin, player, match };
}

function rating(
  matchId: string,
  playerId: string,
  extra: Partial<Prisma.RatingUncheckedCreateInput> = {},
) {
  return testDb.rating.create({
    data: {
      matchId,
      playerId,
      scoreHalves: 14,
      position: "DEFENDER",
      createdAt: T0,
      updatedAt: T0,
      ...extra,
    },
  });
}

async function pgError(promise: Promise<unknown>): Promise<Prisma.PrismaClientKnownRequestError> {
  try {
    await promise;
  } catch (e) {
    expect(e).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
    return e as Prisma.PrismaClientKnownRequestError;
  }
  throw new Error("expected the query to fail");
}

describe("check constraints", () => {
  it.each([21, 1])("rejects score_halves %i", async (score) => {
    const { player, match } = await seed();
    const err = await pgError(rating(match.id, player.id, { scoreHalves: score }));
    expect(err.message).toContain("ratings_score_halves_range");
  });

  it.each([2, 20])("accepts score_halves %i", async (score) => {
    const { player, match } = await seed();
    const created = await rating(match.id, player.id, { scoreHalves: score });
    expect(created.scoreHalves).toBe(score);
  });

  it("rejects capacity 0", async () => {
    const admin = await createUser({ role: "ADMIN" });
    const err = await pgError(createMatch({ createdById: admin.id, kickoffAt: KICKOFF, capacity: 0 }));
    expect(err.message).toContain("matches_capacity_positive");
  });

  it("rejects a rating created by the rated player", async () => {
    const { player, match } = await seed();
    const err = await pgError(rating(match.id, player.id, { createdById: player.id }));
    expect(err.message).toContain("ratings_created_by_not_player");
  });

  it("rejects a rating updated by the rated player", async () => {
    const { player, match } = await seed();
    const err = await pgError(rating(match.id, player.id, { updatedById: player.id }));
    expect(err.message).toContain("ratings_updated_by_not_player");
  });
});

describe("uniqueness and foreign keys", () => {
  it("rejects a second registration for the same match and user (P2002)", async () => {
    const { player, match } = await seed();
    const err = await pgError(
      createRegistration({ matchId: match.id, userId: player.id, status: "WAITLISTED", queuedAt: T0 }),
    );
    expect(err.code).toBe("P2002");
  });

  it("rejects a second rating for the same match and player (P2002)", async () => {
    const { player, match } = await seed();
    await rating(match.id, player.id);
    const err = await pgError(rating(match.id, player.id));
    expect(err.code).toBe("P2002");
  });

  it("rejects a rating for a user without a registration (P2003)", async () => {
    const { match } = await seed();
    const stranger = await createUser();
    const err = await pgError(rating(match.id, stranger.id));
    expect(err.code).toBe("P2003");
  });
});

describe("delete behaviour", () => {
  it("cascades a deleted player's registrations and ratings", async () => {
    const { player, match } = await seed();
    await rating(match.id, player.id);
    await testDb.user.delete({ where: { id: player.id } });
    expect(await testDb.registration.count()).toBe(0);
    expect(await testDb.rating.count()).toBe(0);
  });

  it("sets created_by_id and updated_by_id to NULL when the admin is deleted", async () => {
    const { player, match } = await seed();
    const rater = await createUser({ role: "ADMIN" });
    const created = await rating(match.id, player.id, { createdById: rater.id, updatedById: rater.id });
    await testDb.user.delete({ where: { id: rater.id } });
    const after = await testDb.rating.findUniqueOrThrow({ where: { id: created.id } });
    expect(after.createdById).toBeNull();
    expect(after.updatedById).toBeNull();
  });

  it("blocks deleting a user who created a match (P2003)", async () => {
    const { admin } = await seed();
    const err = await pgError(testDb.user.delete({ where: { id: admin.id } }));
    expect(err.code).toBe("P2003");
  });
});
