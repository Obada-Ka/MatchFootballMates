import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { makeDeps, type Deps } from "@/server/deps";
import { DomainError } from "@/server/errors";
import { getMatchDetail, viewerStatuses } from "@/server/matches/queries";
import { updateMatch } from "@/server/matches/service";
import {
  cancelRegistration,
  fillFreeSeats,
  joinMatch,
  removeRegistration,
} from "@/server/registrations/service";
import { createMatch as seedMatch, createRegistration, createUser } from "./helpers";
import { testDb } from "./setup";

const T0 = new Date("2027-01-05T12:00:00Z");
let current = T0;
const deps = makeDeps(testDb, () => current);
const HOUR = 3_600_000;
const at = (hours: number) => new Date(T0.getTime() + hours * HOUR);
const tick = (ms = 1000) => {
  current = new Date(current.getTime() + ms);
};

type Player = { id: string; role: "PLAYER" | "ADMIN" };

async function player(role: "PLAYER" | "ADMIN" = "PLAYER"): Promise<Player> {
  const u = await createUser({ role });
  return { id: u.id, role: u.role as Player["role"] };
}

async function players(n: number): Promise<Player[]> {
  const out: Player[] = [];
  for (let i = 0; i < n; i++) out.push(await player());
  return out;
}

async function setup(capacity: number, kickoffInHours = 48) {
  current = T0;
  const admin = await player("ADMIN");
  const match = await seedMatch({ createdById: admin.id, kickoffAt: at(kickoffInHours), capacity });
  return { admin, match };
}

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    if (e instanceof DomainError) return e.code;
    throw e;
  }
  return null;
}

async function counts(matchId: string) {
  const [seated, waitlisted] = await Promise.all([
    testDb.registration.count({ where: { matchId, status: "SEATED" } }),
    testDb.registration.count({ where: { matchId, status: "WAITLISTED" } }),
  ]);
  return { seated, waitlisted };
}

async function waitlistOrder(matchId: string) {
  const rows = await testDb.registration.findMany({
    where: { matchId, status: "WAITLISTED" },
    orderBy: [{ queuedAt: "asc" }, { id: "asc" }],
  });
  return rows.map((r) => r.userId);
}

async function reg(matchId: string, userId: string) {
  return testDb.registration.findUniqueOrThrow({ where: { matchId_userId: { matchId, userId } } });
}

describe("joinMatch", () => {
  it("seats while capacity remains, then waitlists with positions 1, 2, 3", async () => {
    const { match } = await setup(2);
    const [a, b, c, d, e] = await players(5);
    const results = [];
    for (const p of [a, b, c, d, e]) {
      results.push(await joinMatch(deps, p!, { matchId: match.id }));
      tick();
    }
    expect(results.map((r) => r.status)).toEqual(["SEATED", "SEATED", "WAITLISTED", "WAITLISTED", "WAITLISTED"]);
    expect(results.slice(2).map((r) => r.position)).toEqual([1, 2, 3]);
    expect(await counts(match.id)).toEqual({ seated: 2, waitlisted: 3 });
  });

  it("is idempotent: joining twice keeps one row and the queue time", async () => {
    const { match } = await setup(1);
    const [a, b] = await players(2);
    await joinMatch(deps, a!, { matchId: match.id });
    tick();
    const first = await joinMatch(deps, b!, { matchId: match.id });
    const before = await reg(match.id, b!.id);
    tick(60_000);
    const second = await joinMatch(deps, b!, { matchId: match.id });
    expect(second).toEqual(first);
    const after = await reg(match.id, b!.id);
    expect(after.id).toBe(before.id);
    expect(after.queuedAt).toEqual(before.queuedAt);
    expect(await testDb.registration.count({ where: { matchId: match.id } })).toBe(2);
  });

  it("puts a rejoin at the back of the waitlist", async () => {
    const { match } = await setup(1);
    const [a, b, c] = await players(3);
    await joinMatch(deps, a!, { matchId: match.id });
    tick();
    await joinMatch(deps, b!, { matchId: match.id });
    tick();
    await joinMatch(deps, c!, { matchId: match.id });
    tick();
    await cancelRegistration(deps, b!, { matchId: match.id });
    tick();
    const again = await joinMatch(deps, b!, { matchId: match.id });
    expect(again).toEqual({ status: "WAITLISTED", position: 2 });
    expect(await waitlistOrder(match.id)).toEqual([c!.id, b!.id]);
    const row = await reg(match.id, b!.id);
    expect(row.cancelledAt).toBeNull();
    expect(row.seatedAt).toBeNull();
  });

  it("stores the fake clock in queuedAt, seatedAt and cancelledAt", async () => {
    const { match } = await setup(1);
    const [a, b] = await players(2);
    current = at(1);
    await joinMatch(deps, a!, { matchId: match.id });
    const seated = await reg(match.id, a!.id);
    expect(seated.queuedAt).toEqual(at(1));
    expect(seated.seatedAt).toEqual(at(1));
    expect(seated.createdAt).toEqual(at(1));
    current = at(2);
    await joinMatch(deps, b!, { matchId: match.id });
    current = at(3);
    await cancelRegistration(deps, a!, { matchId: match.id });
    const cancelled = await reg(match.id, a!.id);
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.cancelledAt).toEqual(at(3));
    expect(cancelled.seatedAt).toBeNull();
    const promoted = await reg(match.id, b!.id);
    expect(promoted.queuedAt).toEqual(at(2));
    expect(promoted.seatedAt).toEqual(at(3));
    expect(promoted.updatedAt).toEqual(at(3));
  });

  it("returns NOT_FOUND for an unknown match and UNAUTHENTICATED without actor", async () => {
    await setup(2);
    const [a] = await players(1);
    expect(await codeOf(joinMatch(deps, a!, { matchId: "nope" }))).toBe("NOT_FOUND");
    expect(await codeOf(joinMatch(deps, null, { matchId: "nope" }))).toBe("UNAUTHENTICATED");
  });

  it("recovers from a unique violation by re-reading the row (P2002 path)", async () => {
    // The match lock makes a real violation impossible, so the failure is injected
    // into $transaction; the recovery path then runs against the real database.
    const { match } = await setup(2);
    const [a] = await players(1);
    await joinMatch(deps, a!, { matchId: match.id });
    const failing: Deps = {
      clock: deps.clock,
      db: new Proxy(testDb, {
        get(target, prop, receiver) {
          if (prop === "$transaction") {
            return () =>
              Promise.reject(
                new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
                  code: "P2002",
                  clientVersion: "test",
                }),
              );
          }
          return Reflect.get(target, prop, receiver) as unknown;
        },
      }),
    };
    expect(await joinMatch(failing, a!, { matchId: match.id })).toEqual({ status: "SEATED" });
  });
});

describe("cancelRegistration and removeRegistration", () => {
  it("promotes the first waitlisted player when a seated player cancels", async () => {
    const { match } = await setup(2);
    const [a, b, c, d] = await players(4);
    for (const p of [a, b, c, d]) {
      await joinMatch(deps, p!, { matchId: match.id });
      tick();
    }
    const result = await cancelRegistration(deps, a!, { matchId: match.id });
    expect(result.promotedUserIds).toEqual([c!.id]);
    expect((await reg(match.id, c!.id)).status).toBe("SEATED");
    expect(await viewerStatuses(testDb, [match.id], d!.id)).toEqual(
      new Map([[match.id, { status: "WAITLISTED", position: 1 }]]),
    );
  });

  it("is a no-op for a player without an active registration", async () => {
    const { match } = await setup(2);
    const [a] = await players(1);
    expect(await cancelRegistration(deps, a!, { matchId: match.id })).toEqual({ promotedUserIds: [] });
    expect(await testDb.registration.count()).toBe(0);
  });

  it("lets an admin remove a seated player and promotes; a player gets FORBIDDEN", async () => {
    const { match, admin } = await setup(1);
    const [a, b, c] = await players(3);
    await joinMatch(deps, a!, { matchId: match.id });
    tick();
    await joinMatch(deps, b!, { matchId: match.id });
    expect(await codeOf(removeRegistration(deps, c!, { matchId: match.id, userId: a!.id }))).toBe("FORBIDDEN");
    expect((await reg(match.id, a!.id)).status).toBe("SEATED");
    const result = await removeRegistration(deps, admin, { matchId: match.id, userId: a!.id });
    expect(result.promotedUserIds).toEqual([b!.id]);
    expect((await reg(match.id, a!.id)).status).toBe("CANCELLED");
    expect((await reg(match.id, b!.id)).status).toBe("SEATED");
  });

  it("promotes both waitlisted players in order when two seated players cancel in parallel", async () => {
    const { match } = await setup(3);
    const ps = await players(5);
    for (const p of ps) {
      await joinMatch(deps, p, { matchId: match.id });
      tick();
    }
    await Promise.all([
      cancelRegistration(deps, ps[0]!, { matchId: match.id }),
      cancelRegistration(deps, ps[1]!, { matchId: match.id }),
    ]);
    expect(await counts(match.id)).toEqual({ seated: 3, waitlisted: 0 });
    expect((await reg(match.id, ps[3]!.id)).status).toBe("SEATED");
    expect((await reg(match.id, ps[4]!.id)).status).toBe("SEATED");
  });

  it("seats the earlier waitlisted user before a newcomer when a cancel and a join race", async () => {
    const { match } = await setup(2);
    const [a, b, w, newcomer] = await players(4);
    for (const p of [a, b, w]) {
      await joinMatch(deps, p!, { matchId: match.id });
      tick();
    }
    await Promise.all([
      cancelRegistration(deps, a!, { matchId: match.id }),
      joinMatch(deps, newcomer!, { matchId: match.id }),
    ]);
    expect(await counts(match.id)).toEqual({ seated: 2, waitlisted: 1 });
    expect((await reg(match.id, w!.id)).status).toBe("SEATED");
    expect((await reg(match.id, newcomer!.id)).status).toBe("WAITLISTED");
  });
});

describe("closed and cancelled matches", () => {
  it("freezes join, cancel and remove at kickoff", async () => {
    const { match, admin } = await setup(1, 1);
    const [a, b, c] = await players(3);
    await joinMatch(deps, a!, { matchId: match.id });
    await joinMatch(deps, b!, { matchId: match.id });
    current = at(1);
    expect(await codeOf(joinMatch(deps, c!, { matchId: match.id }))).toBe("MATCH_CLOSED");
    expect(await codeOf(cancelRegistration(deps, a!, { matchId: match.id }))).toBe("MATCH_CLOSED");
    expect(await codeOf(removeRegistration(deps, admin, { matchId: match.id, userId: a!.id }))).toBe("MATCH_CLOSED");
    expect(await counts(match.id)).toEqual({ seated: 1, waitlisted: 1 });
    expect(await testDb.registration.count({ where: { userId: c!.id } })).toBe(0);
  });

  it("rejects everything on a cancelled match", async () => {
    const { match, admin } = await setup(2);
    const [a, b] = await players(2);
    await joinMatch(deps, a!, { matchId: match.id });
    await testDb.match.update({ where: { id: match.id }, data: { status: "CANCELLED" } });
    expect(await codeOf(joinMatch(deps, b!, { matchId: match.id }))).toBe("MATCH_CANCELLED");
    expect(await codeOf(cancelRegistration(deps, a!, { matchId: match.id }))).toBe("MATCH_CANCELLED");
    expect(await codeOf(removeRegistration(deps, admin, { matchId: match.id, userId: a!.id }))).toBe("MATCH_CANCELLED");
    expect(await counts(match.id)).toEqual({ seated: 1, waitlisted: 0 });
  });
});

describe("capacity changes", () => {
  it("promotes exactly the free seats when capacity is raised; lowering below seated fails", async () => {
    const { match, admin } = await setup(8);
    const ps = await players(11);
    for (const p of ps) {
      await joinMatch(deps, p, { matchId: match.id });
      tick();
    }
    expect(await counts(match.id)).toEqual({ seated: 8, waitlisted: 3 });
    await updateMatch(deps, admin, match.id, { capacity: 10 });
    expect(await counts(match.id)).toEqual({ seated: 10, waitlisted: 1 });
    expect((await reg(match.id, ps[8]!.id)).status).toBe("SEATED");
    expect((await reg(match.id, ps[9]!.id)).status).toBe("SEATED");
    expect((await reg(match.id, ps[10]!.id)).status).toBe("WAITLISTED");
    expect(await codeOf(updateMatch(deps, admin, match.id, { capacity: 7 }))).toBe("CAPACITY_BELOW_SEATED");
  });

  it("fillFreeSeats never seats more than the free seats", async () => {
    const { match } = await setup(2);
    const ps = await players(3);
    for (const [i, p] of ps.entries()) {
      await createRegistration({ matchId: match.id, userId: p.id, status: "WAITLISTED", queuedAt: at(i) });
    }
    expect(await testDb.$transaction((tx) => fillFreeSeats(tx, match.id, 2, current))).toEqual([ps[0]!.id, ps[1]!.id]);
    expect(await testDb.$transaction((tx) => fillFreeSeats(tx, match.id, 2, current))).toEqual([]);
    expect(await testDb.$transaction((tx) => fillFreeSeats(tx, match.id, 1, current))).toEqual([]);
  });
});

describe("concurrency", () => {
  it("20 parallel joins on 10 seats: 10 seated, 10 waitlisted, positions 1..10 (20 rounds)", async () => {
    const admin = await player("ADMIN");
    const ps = await players(20);
    for (let round = 0; round < 20; round++) {
      current = T0;
      await testDb.registration.deleteMany();
      await testDb.match.deleteMany();
      const match = await seedMatch({ createdById: admin.id, kickoffAt: at(48), capacity: 10 });
      await Promise.all(ps.map((p) => joinMatch(deps, p, { matchId: match.id })));
      expect(await counts(match.id)).toEqual({ seated: 10, waitlisted: 10 });
      // A position returned by join is only a snapshot; the final ones must be gap-free.
      const final = await Promise.all(ps.map((p) => viewerStatuses(testDb, [match.id], p.id)));
      const positions = final
        .map((m) => m.get(match.id))
        .filter((v) => v?.status === "WAITLISTED")
        .map((v) => v?.position ?? 0)
        .sort((x, y) => x - y);
      expect(positions).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    }
  }, 120_000);

  it("a double click (5 parallel joins by one user) gives one row and no error", async () => {
    const { match } = await setup(1);
    const [a, b] = await players(2);
    await joinMatch(deps, a!, { matchId: match.id });
    const results = await Promise.all(Array.from({ length: 5 }, () => joinMatch(deps, b!, { matchId: match.id })));
    expect(new Set(results.map((r) => JSON.stringify(r))).size).toBe(1);
    expect(await testDb.registration.count({ where: { userId: b!.id } })).toBe(1);
    const same = await Promise.all(Array.from({ length: 5 }, () => joinMatch(deps, a!, { matchId: match.id })));
    expect(same.every((r) => r.status === "SEATED")).toBe(true);
  });
});

describe("promotion notice rule", () => {
  it("marks a viewer promoted only when seated_at is later than queued_at", async () => {
    const { match } = await setup(1);
    const [a, b] = await players(2);
    await joinMatch(deps, a!, { matchId: match.id });
    tick();
    await joinMatch(deps, b!, { matchId: match.id });
    expect((await viewerStatuses(testDb, [match.id], a!.id)).get(match.id)).toEqual({ status: "SEATED" });
    tick();
    await cancelRegistration(deps, a!, { matchId: match.id });
    expect((await viewerStatuses(testDb, [match.id], b!.id)).get(match.id)).toEqual({
      status: "SEATED",
      promoted: true,
    });
    const detail = await getMatchDetail(deps, match.id, { viewerId: b!.id, includeNames: true });
    expect(detail?.viewerStatus?.promoted).toBe(true);
  });
});

describe("privacy", () => {
  it("an anonymous detail query has no player data", async () => {
    const { match } = await setup(1);
    const [a, b] = await players(2);
    await joinMatch(deps, a!, { matchId: match.id });
    await joinMatch(deps, b!, { matchId: match.id });
    const detail = await getMatchDetail(deps, match.id, { includeNames: false });
    expect(detail).not.toBeNull();
    expect(Object.keys(detail!)).not.toContain("seatedPlayers");
    expect(Object.keys(detail!)).not.toContain("waitlistedPlayers");
    expect(Object.keys(detail!)).not.toContain("viewerStatus");
    expect(JSON.stringify(detail)).not.toContain(a!.id);
  });
});
