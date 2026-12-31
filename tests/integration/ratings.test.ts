import { describe, expect, it } from "vitest";
import { makeDeps } from "@/server/deps";
import { DomainError } from "@/server/errors";
import { cancelMatch } from "@/server/matches/service";
import { setNoShow } from "@/server/attendance/service";
import { getMatchScoresForAdmin } from "@/server/ratings/queries";
import { clearMatchScore, setMatchScore } from "@/server/ratings/service";
import { createMatch, createRegistration, createUser } from "./helpers";
import { testDb } from "./setup";

// Kickoff T; the clock is moved around it. The CHECK constraints (self-rating,
// score range) are covered in schema.test.ts and not repeated here.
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
  const admin2 = await who("ADMIN");
  const player = await who();
  const match = await createMatch({ createdById: admin.id, kickoffAt: T });
  for (const u of [admin, player]) {
    await createRegistration({ matchId: match.id, userId: u.id, status: "SEATED", queuedAt: T });
  }
  return { admin, admin2, player, match };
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

const rows = (matchId: string, playerId?: string) =>
  testDb.rating.findMany({ where: { matchId, ...(playerId && { playerId }) } });
const score = (a: Who | null, matchId: string, playerId: string, s: string | number, position: unknown = "DEFENDER") =>
  setMatchScore(deps, a, { matchId, playerId, score: s, position });

describe("setMatchScore", () => {
  it("stores 6.5 / DEFENDER with actor ids and clock timestamps", async () => {
    const { admin, player, match } = await setup();
    const res = await score(admin, match.id, player.id, "6.5");
    expect(res).toEqual({ score: 13, position: "DEFENDER" });
    const [r] = await rows(match.id, player.id);
    expect(r).toMatchObject({ scoreHalves: 13, position: "DEFENDER", createdById: admin.id, updatedById: admin.id });
    expect(r?.createdAt).toEqual(current);
    expect(r?.updatedAt).toEqual(current);
  });

  it("lets another admin correct it: one row, created_by kept", async () => {
    const { admin, admin2, player, match } = await setup();
    await score(admin, match.id, player.id, 6);
    const first = current;
    at(2 * DAY);
    await score(admin2, match.id, player.id, "6,5", "MIDFIELDER");
    const all = await rows(match.id, player.id);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      scoreHalves: 13,
      position: "MIDFIELDER",
      createdById: admin.id,
      updatedById: admin2.id,
    });
    expect(all[0]?.createdAt).toEqual(first);
    expect(all[0]?.updatedAt).toEqual(current);
  });

  it("refuses self-scoring with FORBIDDEN and writes nothing", async () => {
    const { admin, match } = await setup();
    expect(await code(score(admin, match.id, admin.id, 5))).toBe("FORBIDDEN");
    expect(await rows(match.id)).toHaveLength(0);
  });

  it("refuses a player scoring someone, and no actor", async () => {
    const { admin, player, match } = await setup();
    expect(await code(score(player, match.id, admin.id, 5))).toBe("FORBIDDEN");
    expect(await code(score(null, match.id, player.id, 5))).toBe("UNAUTHENTICATED");
  });

  it("stores the bounds and rejects invalid scores and positions", async () => {
    const { admin, player, match } = await setup();
    for (const [input, halves] of [["1", 2], ["6.5", 13], ["10", 20]] as const) {
      expect((await score(admin, match.id, player.id, input)).score).toBe(halves);
      expect((await rows(match.id, player.id))[0]?.scoreHalves).toBe(halves);
    }
    for (const bad of ["0.5", "10.5", "6.25", "abc", ""]) {
      expect(await code(score(admin, match.id, player.id, bad)), bad).toBe("VALIDATION");
    }
    const missing = setMatchScore(deps, admin, { matchId: match.id, playerId: player.id, score: 5, position: undefined });
    expect(await code(missing)).toBe("VALIDATION");
    expect(await code(score(admin, match.id, player.id, 5, "COACH"))).toBe("VALIDATION");
  });

  it("honours the window: T+1d ok, exactly T+7d ok, T+7d+1ms closed, before kickoff closed", async () => {
    const { admin, player, match } = await setup();
    at(DAY);
    await score(admin, match.id, player.id, 6);
    at(7 * DAY);
    await score(admin, match.id, player.id, 7);
    expect((await rows(match.id, player.id))[0]?.scoreHalves).toBe(14);
    at(7 * DAY + 1);
    expect(await code(score(admin, match.id, player.id, 8))).toBe("RATING_WINDOW_CLOSED");
    expect((await rows(match.id, player.id))[0]?.scoreHalves).toBe(14);
    at(-1);
    expect(await code(score(admin, match.id, player.id, 8))).toBe("MATCH_CLOSED");
  });

  it("gives NOT_FOUND for an unknown match", async () => {
    const { admin, player } = await setup();
    expect(await code(score(admin, "nope", player.id, 5))).toBe("NOT_FOUND");
  });

  it("gives NOT_ELIGIBLE for waitlisted, cancelled, unregistered and no-show players", async () => {
    const { admin, player, match } = await setup();
    const waitlisted = await who();
    const cancelled = await who();
    const stranger = await who();
    await createRegistration({ matchId: match.id, userId: waitlisted.id, status: "WAITLISTED", queuedAt: T });
    await createRegistration({ matchId: match.id, userId: cancelled.id, status: "CANCELLED", queuedAt: T });
    for (const p of [waitlisted, cancelled, stranger]) {
      expect(await code(score(admin, match.id, p.id, 5)), p.id).toBe("NOT_ELIGIBLE");
    }
    await setNoShow(deps, admin, { matchId: match.id, userId: player.id, noShow: true });
    expect(await code(score(admin, match.id, player.id, 5))).toBe("NOT_ELIGIBLE");
    expect(await rows(match.id)).toHaveLength(0);
  });

  it("keeps the rating of a cancelled match and refuses further writes", async () => {
    const { admin, player, match } = await setup();
    await score(admin, match.id, player.id, 6);
    await cancelMatch(deps, admin, match.id);
    expect(await rows(match.id, player.id)).toHaveLength(1);
    expect(await code(score(admin, match.id, player.id, 7))).toBe("MATCH_CANCELLED");
    expect(await code(setNoShow(deps, admin, { matchId: match.id, userId: player.id, noShow: true }))).toBe(
      "MATCH_CANCELLED",
    );
    expect((await rows(match.id, player.id))[0]?.scoreHalves).toBe(12);
  });

  it("two admins saving at once: one row, one of the two values, no error (10 rounds)", async () => {
    const { admin, admin2, player, match } = await setup();
    for (let i = 0; i < 10; i++) {
      await testDb.rating.deleteMany({ where: { matchId: match.id } });
      const results = await Promise.allSettled([
        score(admin, match.id, player.id, 4, "DEFENDER"),
        score(admin2, match.id, player.id, 9, "FORWARD"),
      ]);
      expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
      const all = await rows(match.id, player.id);
      expect(all).toHaveLength(1);
      expect([8, 18]).toContain(all[0]?.scoreHalves);
      expect(all[0]?.position).toBe(all[0]?.scoreHalves === 8 ? "DEFENDER" : "FORWARD");
      expect(all[0]?.updatedById).toBe(all[0]?.scoreHalves === 8 ? admin.id : admin2.id);
    }
  });

  it("clearMatchScore deletes a score under the same rules", async () => {
    const { admin, player, match } = await setup();
    await score(admin, match.id, player.id, 6);
    expect(await code(clearMatchScore(deps, player, { matchId: match.id, playerId: admin.id }))).toBe("FORBIDDEN");
    expect(await code(clearMatchScore(deps, admin, { matchId: match.id, playerId: admin.id }))).toBe("FORBIDDEN");
    await clearMatchScore(deps, admin, { matchId: match.id, playerId: player.id });
    expect(await rows(match.id)).toHaveLength(0);
    await clearMatchScore(deps, admin, { matchId: match.id, playerId: player.id });
    at(7 * DAY + 1);
    expect(await code(clearMatchScore(deps, admin, { matchId: match.id, playerId: player.id }))).toBe(
      "RATING_WINDOW_CLOSED",
    );
  });
});

describe("mark-and-rate serialisation", () => {
  const sleep = (ms: number) => new Promise<"timeout">((r) => setTimeout(() => r("timeout"), ms));

  it("a score in flight holds the registration, so the mark waits and lands after it", async () => {
    const { admin, admin2, player, match } = await setup();
    const opened = Promise.withResolvers<void>();
    const gate = Promise.withResolvers<void>();
    const txDone = testDb.$transaction(async (tx) => {
      await setMatchScore(makeDeps(tx, () => current), admin, {
        matchId: match.id, playerId: player.id, score: 7, position: "FORWARD",
      });
      opened.resolve();
      await gate.promise;
    });
    await opened.promise;
    const mark = setNoShow(deps, admin2, { matchId: match.id, userId: player.id, noShow: true });
    expect(await Promise.race([mark.then(() => "done"), sleep(400)])).toBe("timeout");
    gate.resolve();
    await txDone;
    await mark;
    const reg = await testDb.registration.findUniqueOrThrow({
      where: { matchId_userId: { matchId: match.id, userId: player.id } },
    });
    expect(reg.noShow).toBe(true);
    expect((await rows(match.id, player.id))[0]?.scoreHalves).toBe(14);
  });

  it("a mark in flight holds the registration, so the score waits and is refused", async () => {
    const { admin, admin2, player, match } = await setup();
    const opened = Promise.withResolvers<void>();
    const gate = Promise.withResolvers<void>();
    const txDone = testDb.$transaction(async (tx) => {
      await setNoShow(makeDeps(tx, () => current), admin, { matchId: match.id, userId: player.id, noShow: true });
      opened.resolve();
      await gate.promise;
    });
    await opened.promise;
    const scoring = code(score(admin2, match.id, player.id, 7));
    expect(await Promise.race([scoring.then(() => "done"), sleep(400)])).toBe("timeout");
    gate.resolve();
    await txDone;
    expect(await scoring).toBe("NOT_ELIGIBLE");
    expect(await rows(match.id)).toHaveLength(0);
  });

  it("random race (20 rounds): the final state is always consistent", async () => {
    const { admin, admin2, player, match } = await setup();
    const regKey = { matchId_userId: { matchId: match.id, userId: player.id } };
    let scoredFirst = 0;
    let markedFirst = 0;
    for (let i = 0; i < 20; i++) {
      await testDb.rating.deleteMany({ where: { matchId: match.id } });
      await testDb.registration.update({ where: regKey, data: { noShow: false } });
      const [mark, scoring] = await Promise.allSettled([
        setNoShow(deps, admin, { matchId: match.id, userId: player.id, noShow: true }),
        score(admin2, match.id, player.id, 6.5),
      ]);
      expect(mark.status).toBe("fulfilled");
      const reg = await testDb.registration.findUniqueOrThrow({ where: regKey });
      expect(reg.noShow).toBe(true);
      const all = await rows(match.id, player.id);
      if (scoring.status === "fulfilled") {
        // Saved first, mark came after: the rating is kept, the mark does not delete it.
        expect(all).toHaveLength(1);
        scoredFirst++;
      } else {
        // Mark first: the score was refused and nothing was written after the mark.
        expect(scoring.reason).toBeInstanceOf(DomainError);
        expect((scoring.reason as DomainError).code).toBe("NOT_ELIGIBLE");
        expect(all).toHaveLength(0);
        markedFirst++;
      }
    }
    expect(scoredFirst + markedFirst).toBe(20);
  });
});

describe("getMatchScoresForAdmin", () => {
  it("refuses a player and no actor", async () => {
    const { player, match } = await setup();
    expect(await code(getMatchScoresForAdmin(deps, player, match.id))).toBe("FORBIDDEN");
    expect(await code(getMatchScoresForAdmin(deps, null, match.id))).toBe("UNAUTHENTICATED");
  });

  it("lists seated players with scores, audit names and canScore flags", async () => {
    const { admin, admin2, player, match } = await setup();
    const noShowPlayer = await who();
    await createRegistration({ matchId: match.id, userId: noShowPlayer.id, status: "SEATED", queuedAt: T });
    await createRegistration({ matchId: match.id, userId: (await who()).id, status: "WAITLISTED", queuedAt: T });
    await score(admin, match.id, player.id, 6.5, "GOALKEEPER");
    await score(admin2, match.id, player.id, 7, "GOALKEEPER");
    await setNoShow(deps, admin, { matchId: match.id, userId: noShowPlayer.id, noShow: true });

    const res = await getMatchScoresForAdmin(deps, admin, match.id);
    expect(res.open).toBe(true);
    expect(res.closesAt).toEqual(new Date(T.getTime() + 7 * DAY));
    expect(res.rows).toHaveLength(3);
    const byId = new Map(res.rows.map((r) => [r.userId, r]));
    expect(byId.get(admin.id)?.canScore).toBe(false);
    expect(byId.get(noShowPlayer.id)).toMatchObject({ canScore: false, noShow: true, score: null });
    const p = byId.get(player.id);
    expect(p).toMatchObject({ canScore: true, score: 14, position: "GOALKEEPER", noShow: false });
    expect(p?.createdByName).not.toBeNull();
    expect(p?.updatedByName).not.toBeNull();
    at(8 * DAY);
    expect((await getMatchScoresForAdmin(deps, admin, match.id)).open).toBe(false);
  });
});
