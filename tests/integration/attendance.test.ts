import { describe, expect, it } from "vitest";
import { makeDeps } from "@/server/deps";
import { DomainError } from "@/server/errors";
import { setNoShow } from "@/server/attendance/service";
import { cancelMatch } from "@/server/matches/service";
import { setMatchScore } from "@/server/ratings/service";
import { createMatch, createRegistration, createUser } from "./helpers";
import { testDb } from "./setup";

const T = new Date("2027-01-05T18:00:00Z");
const DAY = 86_400_000;
let current = new Date(T.getTime() + DAY);
const deps = makeDeps(testDb, () => current);
const at = (ms: number) => {
  current = new Date(T.getTime() + ms);
};

type Who = { id: string; role: "PLAYER" | "ADMIN" };
const who = async (role: "PLAYER" | "ADMIN" = "PLAYER"): Promise<Who> => {
  const u = await createUser({ role });
  return { id: u.id, role };
};

async function setup() {
  at(DAY);
  const admin = await who("ADMIN");
  const player = await who();
  const match = await createMatch({ createdById: admin.id, kickoffAt: T });
  await createRegistration({ matchId: match.id, userId: player.id, status: "SEATED", queuedAt: T });
  return { admin, player, match };
}

async function code(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    if (e instanceof DomainError) return e.code;
    throw e;
  }
  return null;
}

const mark = (a: Who | null, matchId: string, userId: string, noShow = true) =>
  setNoShow(deps, a, { matchId, userId, noShow });
const reg = (matchId: string, userId: string) =>
  testDb.registration.findUniqueOrThrow({ where: { matchId_userId: { matchId, userId } } });

describe("setNoShow", () => {
  it("refuses a player", async () => {
    const { player, match } = await setup();
    expect(await code(mark(player, match.id, player.id))).toBe("FORBIDDEN");
    expect((await reg(match.id, player.id)).noShow).toBe(false);
  });

  it("is closed before kickoff and after 7 days, open at exactly T+7d", async () => {
    const { admin, player, match } = await setup();
    at(-1);
    expect(await code(mark(admin, match.id, player.id))).toBe("MATCH_CLOSED");
    at(7 * DAY + 1);
    expect(await code(mark(admin, match.id, player.id))).toBe("RATING_WINDOW_CLOSED");
    at(7 * DAY);
    await mark(admin, match.id, player.id);
    expect((await reg(match.id, player.id)).noShow).toBe(true);
  });

  it("gives NOT_FOUND for an unknown match", async () => {
    const { admin, player } = await setup();
    expect(await code(mark(admin, "nope", player.id))).toBe("NOT_FOUND");
  });

  it("gives NOT_ELIGIBLE for waitlisted, cancelled and unregistered players", async () => {
    const { admin, match } = await setup();
    const waitlisted = await who();
    const cancelled = await who();
    const stranger = await who();
    await createRegistration({ matchId: match.id, userId: waitlisted.id, status: "WAITLISTED", queuedAt: T });
    await createRegistration({ matchId: match.id, userId: cancelled.id, status: "CANCELLED", queuedAt: T });
    for (const p of [waitlisted, cancelled, stranger]) {
      expect(await code(mark(admin, match.id, p.id)), p.id).toBe("NOT_ELIGIBLE");
    }
  });

  it("gives MATCH_CANCELLED for a cancelled match", async () => {
    const { admin, player, match } = await setup();
    await cancelMatch(deps, admin, match.id);
    expect(await code(mark(admin, match.id, player.id))).toBe("MATCH_CANCELLED");
  });

  it("round-trips mark and unmark, stamps updated_at and keeps an existing rating", async () => {
    const { admin, player, match } = await setup();
    await setMatchScore(deps, admin, { matchId: match.id, playerId: player.id, score: 6.5, position: "FORWARD" });
    at(2 * DAY);
    await mark(admin, match.id, player.id, true);
    const marked = await reg(match.id, player.id);
    expect(marked.noShow).toBe(true);
    expect(marked.updatedAt).toEqual(current);
    expect(await testDb.rating.count({ where: { matchId: match.id } })).toBe(1);
    await mark(admin, match.id, player.id, false);
    expect((await reg(match.id, player.id)).noShow).toBe(false);
    expect(await testDb.rating.count({ where: { matchId: match.id } })).toBe(1);
  });
});
