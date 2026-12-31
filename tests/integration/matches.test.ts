import { describe, expect, it } from "vitest";
import { makeDeps } from "@/server/deps";
import { DomainError } from "@/server/errors";
import { matchDisplayStatus } from "@/server/matches/display-status";
import {
  getMatchDetail,
  getNextMatches,
  listAllMatches,
  listUpcomingMatches,
} from "@/server/matches/queries";
import { cancelMatch, createMatch, updateMatch } from "@/server/matches/service";
import { createMatch as seedMatch, createRegistration, createUser } from "./helpers";
import { testDb } from "./setup";

const NOW = new Date("2027-01-05T12:00:00Z");
const deps = makeDeps(testDb, () => NOW);
const HOUR = 3_600_000;
const at = (hours: number) => new Date(NOW.getTime() + hours * HOUR);

async function actorFor(role: "PLAYER" | "ADMIN" = "ADMIN") {
  const user = await createUser({ role });
  return { id: user.id, role: user.role };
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

const valid = { kickoffAt: at(48), location: "Sportpark", capacity: 10 };

async function row(id: string) {
  return testDb.match.findUniqueOrThrow({ where: { id } });
}

describe("createMatch", () => {
  it("is forbidden for a player and unauthenticated without actor", async () => {
    const player = await actorFor("PLAYER");
    expect(await codeOf(createMatch(deps, player, valid))).toBe("FORBIDDEN");
    expect(await codeOf(createMatch(deps, null, valid))).toBe("UNAUTHENTICATED");
    expect(await testDb.match.count()).toBe(0);
  });

  it("creates with clock timestamps and the actor as creator", async () => {
    const admin = await actorFor();
    const m = await createMatch(deps, admin, { ...valid, location: "  Sportpark  ", notes: " bring bibs " });
    const saved = await row(m.id);
    expect(saved.location).toBe("Sportpark");
    expect(saved.notes).toBe("bring bibs");
    expect(saved.status).toBe("SCHEDULED");
    expect(saved.createdById).toBe(admin.id);
    expect(saved.createdAt).toEqual(NOW);
    expect(saved.updatedAt).toEqual(NOW);
  });

  it("rejects a kickoff that is not in the future", async () => {
    const admin = await actorFor();
    expect(await codeOf(createMatch(deps, admin, { ...valid, kickoffAt: at(-1) }))).toBe("MATCH_CLOSED");
    expect(await codeOf(createMatch(deps, admin, { ...valid, kickoffAt: NOW }))).toBe("MATCH_CLOSED");
  });

  it("validates location, capacity and notes", async () => {
    const admin = await actorFor();
    const bad = [
      { location: "a" },
      { location: "   " },
      { location: "x".repeat(121) },
      { capacity: 1 },
      { capacity: 101 },
      { capacity: 5.5 },
      { notes: "n".repeat(501) },
    ];
    for (const patch of bad) {
      expect(await codeOf(createMatch(deps, admin, { ...valid, ...patch })), JSON.stringify(patch).slice(0, 40)).toBe(
        "VALIDATION",
      );
    }
    expect(await testDb.match.count()).toBe(0);
    await createMatch(deps, admin, { ...valid, location: "ab", capacity: 2, notes: "n".repeat(500) });
    await createMatch(deps, admin, { ...valid, location: "x".repeat(120), capacity: 100 });
    expect(await testDb.match.count()).toBe(2);
  });
});

describe("updateMatch", () => {
  it("is forbidden for a player", async () => {
    const admin = await actorFor();
    const player = await actorFor("PLAYER");
    const m = await createMatch(deps, admin, valid);
    expect(await codeOf(updateMatch(deps, player, m.id, { location: "Elsewhere" }))).toBe("FORBIDDEN");
  });

  it("reports an unknown match", async () => {
    const admin = await actorFor();
    expect(await codeOf(updateMatch(deps, admin, "nope", { notes: "x" }))).toBe("NOT_FOUND");
  });

  it("updates fields and stamps updatedAt from the clock", async () => {
    const admin = await actorFor();
    const later = makeDeps(testDb, () => at(1));
    const m = await createMatch(deps, admin, valid);
    await updateMatch(later, admin, m.id, { location: "New Pitch", capacity: 12, kickoffAt: at(72), notes: "hi" });
    const saved = await row(m.id);
    expect(saved).toMatchObject({ location: "New Pitch", capacity: 12, notes: "hi" });
    expect(saved.kickoffAt).toEqual(at(72));
    expect(saved.createdAt).toEqual(NOW);
    expect(saved.updatedAt).toEqual(at(1));
  });

  it("can clear notes", async () => {
    const admin = await actorFor();
    const m = await createMatch(deps, admin, { ...valid, notes: "x" });
    await updateMatch(deps, admin, m.id, { notes: null });
    expect((await row(m.id)).notes).toBeNull();
  });

  it("rejects moving the kickoff into the past", async () => {
    const admin = await actorFor();
    const m = await createMatch(deps, admin, valid);
    expect(await codeOf(updateMatch(deps, admin, m.id, { kickoffAt: at(-2) }))).toBe("MATCH_CLOSED");
    expect((await row(m.id)).kickoffAt).toEqual(valid.kickoffAt);
  });

  it("freezes kickoff, capacity and location after kickoff, but not notes", async () => {
    const admin = await actorFor();
    const started = await seedMatch({ createdById: admin.id, kickoffAt: at(-1), capacity: 10 });
    for (const patch of [{ kickoffAt: at(5) }, { capacity: 20 }, { location: "Other" }]) {
      expect(await codeOf(updateMatch(deps, admin, started.id, patch))).toBe("MATCH_CLOSED");
    }
    const after = await row(started.id);
    expect(after.capacity).toBe(10);
    expect(after.location).toBe("Test Pitch");
    expect(after.kickoffAt).toEqual(at(-1));
    await updateMatch(deps, admin, started.id, { notes: "Final: 3-2" });
    expect((await row(started.id)).notes).toBe("Final: 3-2");
  });

  it("refuses to lower capacity below the seated count; raising works and promotes the waitlist (step 5)", async () => {
    const admin = await actorFor();
    const m = await seedMatch({ createdById: admin.id, kickoffAt: at(24), capacity: 3 });
    const users = await Promise.all([createUser(), createUser(), createUser(), createUser()]);
    for (const [i, u] of users.entries()) {
      await createRegistration({
        matchId: m.id,
        userId: u.id,
        status: i < 3 ? "SEATED" : "WAITLISTED",
        queuedAt: at(-10 + i),
      });
    }
    expect(await codeOf(updateMatch(deps, admin, m.id, { capacity: 2 }))).toBe("CAPACITY_BELOW_SEATED");
    expect((await row(m.id)).capacity).toBe(3);
    await updateMatch(deps, admin, m.id, { capacity: 6 });
    expect((await row(m.id)).capacity).toBe(6);
    expect(await testDb.registration.count({ where: { matchId: m.id, status: "SEATED" } })).toBe(4);
    expect(await testDb.registration.count({ where: { matchId: m.id, status: "WAITLISTED" } })).toBe(0);
  });

  it("rejects edits to a cancelled match", async () => {
    const admin = await actorFor();
    const m = await createMatch(deps, admin, valid);
    await cancelMatch(deps, admin, m.id);
    expect(await codeOf(updateMatch(deps, admin, m.id, { notes: "x" }))).toBe("MATCH_CANCELLED");
  });

  it("validates location, capacity and notes", async () => {
    const admin = await actorFor();
    const m = await createMatch(deps, admin, valid);
    for (const patch of [{ location: "a" }, { capacity: 1 }, { capacity: 101 }, { notes: "n".repeat(501) }]) {
      expect(await codeOf(updateMatch(deps, admin, m.id, patch))).toBe("VALIDATION");
    }
  });
});

describe("cancelMatch", () => {
  it("is forbidden for a player", async () => {
    const admin = await actorFor();
    const player = await actorFor("PLAYER");
    const m = await createMatch(deps, admin, valid);
    expect(await codeOf(cancelMatch(deps, player, m.id))).toBe("FORBIDDEN");
    expect((await row(m.id)).status).toBe("SCHEDULED");
  });

  it("works before and after kickoff and is idempotent", async () => {
    const admin = await actorFor();
    const before = await createMatch(deps, admin, valid);
    const after = await seedMatch({ createdById: admin.id, kickoffAt: at(-3) });
    await cancelMatch(deps, admin, before.id);
    await cancelMatch(deps, admin, after.id);
    expect((await row(before.id)).status).toBe("CANCELLED");
    expect((await row(after.id)).status).toBe("CANCELLED");

    const later = makeDeps(testDb, () => at(5));
    await cancelMatch(later, admin, before.id);
    expect((await row(before.id)).status).toBe("CANCELLED");
    expect((await row(before.id)).updatedAt).toEqual(NOW);
  });

  it("reports an unknown match and never touches registrations", async () => {
    const admin = await actorFor();
    expect(await codeOf(cancelMatch(deps, admin, "nope"))).toBe("NOT_FOUND");
    const m = await seedMatch({ createdById: admin.id, kickoffAt: at(5), capacity: 1 });
    const [a, b] = await Promise.all([createUser(), createUser()]);
    await createRegistration({ matchId: m.id, userId: a.id, status: "SEATED", queuedAt: at(-3) });
    await createRegistration({ matchId: m.id, userId: b.id, status: "WAITLISTED", queuedAt: at(-2) });
    await cancelMatch(deps, admin, m.id);
    expect(await testDb.registration.count({ where: { matchId: m.id, status: "WAITLISTED" } })).toBe(1);
  });
});

describe("listUpcomingMatches", () => {
  it("lists in kickoff order from two hours before now, with total", async () => {
    const admin = await actorFor();
    const old = await seedMatch({ createdById: admin.id, kickoffAt: at(-2.5) });
    const justStarted = await seedMatch({ createdById: admin.id, kickoffAt: at(-1.5) });
    const soon = await seedMatch({ createdById: admin.id, kickoffAt: at(1) });
    const later = await seedMatch({ createdById: admin.id, kickoffAt: at(30), status: "CANCELLED" });
    const { items, total } = await listUpcomingMatches(deps, { page: 1 });
    expect(items.map((i) => i.id)).toEqual([justStarted.id, soon.id, later.id]);
    expect(items.map((i) => i.id)).not.toContain(old.id);
    expect(total).toBe(3);
  });

  it("paginates 25 matches into 20 and 5", async () => {
    const admin = await actorFor();
    for (let i = 0; i < 25; i++) await seedMatch({ createdById: admin.id, kickoffAt: at(1 + i) });
    const p1 = await listUpcomingMatches(deps, { page: 1 });
    const p2 = await listUpcomingMatches(deps, { page: 2 });
    expect(p1.items).toHaveLength(20);
    expect(p2.items).toHaveLength(5);
    expect(p1.total).toBe(25);
    expect(p2.total).toBe(25);
    expect(p2.items[0]?.kickoffAt).toEqual(at(21));
  });

  it("counts seated and waitlisted, ignores cancelled registrations, derives the viewer position", async () => {
    const admin = await actorFor();
    const m = await seedMatch({ createdById: admin.id, kickoffAt: at(5), capacity: 2 });
    const other = await seedMatch({ createdById: admin.id, kickoffAt: at(6), capacity: 2 });
    const users = await Promise.all(Array.from({ length: 7 }, () => createUser()));
    const [s1, s2, w1, w2, w3, c1, seatedElsewhere] = users as [
      (typeof users)[number],
      (typeof users)[number],
      (typeof users)[number],
      (typeof users)[number],
      (typeof users)[number],
      (typeof users)[number],
      (typeof users)[number],
    ];
    await createRegistration({ matchId: m.id, userId: s1.id, status: "SEATED", queuedAt: at(-9) });
    await createRegistration({ matchId: m.id, userId: s2.id, status: "SEATED", queuedAt: at(-8) });
    await createRegistration({ matchId: m.id, userId: w1.id, status: "WAITLISTED", queuedAt: at(-7) });
    await createRegistration({ matchId: m.id, userId: w3.id, status: "WAITLISTED", queuedAt: at(-5) });
    await createRegistration({ matchId: m.id, userId: w2.id, status: "WAITLISTED", queuedAt: at(-6) });
    await createRegistration({ matchId: m.id, userId: c1.id, status: "CANCELLED", queuedAt: at(-4) });
    await createRegistration({ matchId: other.id, userId: seatedElsewhere.id, status: "SEATED", queuedAt: at(-4) });

    const anon = await listUpcomingMatches(deps, { page: 1 });
    const item = anon.items.find((i) => i.id === m.id);
    expect(item).toMatchObject({ seated: 2, waitlisted: 3 });
    expect(item).not.toHaveProperty("viewerStatus");
    expect(anon.items.find((i) => i.id === other.id)).toMatchObject({ seated: 1, waitlisted: 0 });

    // w2 queued second of three waitlisted -> position 2
    const viewer = await listUpcomingMatches(deps, { page: 1, viewerId: w2.id });
    expect(viewer.items.find((i) => i.id === m.id)?.viewerStatus).toEqual({ status: "WAITLISTED", position: 2 });
    expect(viewer.items.find((i) => i.id === other.id)).not.toHaveProperty("viewerStatus");
    const seated = await listUpcomingMatches(deps, { page: 1, viewerId: s1.id });
    expect(seated.items.find((i) => i.id === m.id)?.viewerStatus).toEqual({ status: "SEATED" });
    const cancelled = await listUpcomingMatches(deps, { page: 1, viewerId: c1.id });
    expect(cancelled.items.find((i) => i.id === m.id)).not.toHaveProperty("viewerStatus");
  });

  it("gives the right display status for open, full, started and cancelled matches", async () => {
    const admin = await actorFor();
    const open = await seedMatch({ createdById: admin.id, kickoffAt: at(3), capacity: 2 });
    const full = await seedMatch({ createdById: admin.id, kickoffAt: at(4), capacity: 1 });
    const started = await seedMatch({ createdById: admin.id, kickoffAt: at(-1), capacity: 5 });
    const cancelled = await seedMatch({ createdById: admin.id, kickoffAt: at(6), status: "CANCELLED" });
    const u = await createUser();
    await createRegistration({ matchId: full.id, userId: u.id, status: "SEATED", queuedAt: at(-1) });
    const { items } = await listUpcomingMatches(deps, { page: 1 });
    const statusOf = (id: string) => {
      const i = items.find((x) => x.id === id);
      if (!i) throw new Error("missing");
      return matchDisplayStatus(i, i.seated, NOW);
    };
    expect(statusOf(open.id)).toBe("OPEN");
    expect(statusOf(full.id)).toBe("FULL");
    expect(statusOf(started.id)).toBe("STARTED");
    expect(statusOf(cancelled.id)).toBe("CANCELLED");
  });
});

describe("getMatchDetail", () => {
  async function setup() {
    const admin = await actorFor();
    const m = await seedMatch({ createdById: admin.id, kickoffAt: at(5), capacity: 2 });
    const a = await createUser({ name: "Alice Seated" });
    const b = await createUser({ name: "Bob Seated" });
    const c = await createUser({ name: "Cara Waiting" });
    const d = await createUser({ name: "Dan Waiting" });
    await createRegistration({ matchId: m.id, userId: b.id, status: "SEATED", queuedAt: at(-8) });
    await createRegistration({ matchId: m.id, userId: a.id, status: "SEATED", queuedAt: at(-9) });
    await createRegistration({ matchId: m.id, userId: d.id, status: "WAITLISTED", queuedAt: at(-6) });
    await createRegistration({ matchId: m.id, userId: c.id, status: "WAITLISTED", queuedAt: at(-7) });
    return { m, a, b, c, d };
  }

  it("has no player keys at all without includeNames", async () => {
    const { m } = await setup();
    const detail = await getMatchDetail(deps, m.id, { includeNames: false });
    expect(detail).not.toBeNull();
    expect(Object.keys(detail ?? {}).sort()).toEqual(
      ["capacity", "id", "kickoffAt", "location", "notes", "seated", "status", "waitlisted"].sort(),
    );
    expect(detail).toMatchObject({ seated: 2, waitlisted: 2 });
    expect(JSON.stringify(detail)).not.toMatch(/Alice|Bob|Cara|Dan/);
  });

  it("has names in queue order with includeNames", async () => {
    const { m, a, b, c, d } = await setup();
    const detail = await getMatchDetail(deps, m.id, { includeNames: true, viewerId: d.id });
    expect(detail?.seatedPlayers).toEqual([
      { userId: a.id, name: "Alice Seated" },
      { userId: b.id, name: "Bob Seated" },
    ]);
    expect(detail?.waitlistedPlayers).toEqual([
      { userId: c.id, name: "Cara Waiting", position: 1 },
      { userId: d.id, name: "Dan Waiting", position: 2 },
    ]);
    expect(detail?.viewerStatus).toEqual({ status: "WAITLISTED", position: 2 });
  });

  it("returns null for an unknown id", async () => {
    expect(await getMatchDetail(deps, "nope", { includeNames: false })).toBeNull();
  });
});

describe("getNextMatches and listAllMatches", () => {
  it("returns the next n scheduled, not-started matches", async () => {
    const admin = await actorFor();
    await seedMatch({ createdById: admin.id, kickoffAt: at(-1) });
    await seedMatch({ createdById: admin.id, kickoffAt: at(2), status: "CANCELLED" });
    const a = await seedMatch({ createdById: admin.id, kickoffAt: at(3) });
    const b = await seedMatch({ createdById: admin.id, kickoffAt: at(4) });
    await seedMatch({ createdById: admin.id, kickoffAt: at(5) });
    const next = await getNextMatches(deps, 2);
    expect(next.map((m) => m.id)).toEqual([a.id, b.id]);
    expect(next[0]).toMatchObject({ seated: 0, waitlisted: 0 });
  });

  it("lists all matches newest first", async () => {
    const admin = await actorFor();
    const old = await seedMatch({ createdById: admin.id, kickoffAt: at(-100) });
    const future = await seedMatch({ createdById: admin.id, kickoffAt: at(100), status: "CANCELLED" });
    expect((await listAllMatches(deps)).map((m) => m.id)).toEqual([future.id, old.id]);
  });
});
