import { beforeEach, describe, expect, it } from "vitest";
import { makeDeps } from "@/server/deps";
import { DomainError } from "@/server/errors";
import { getMySummary, getPlayerHistory } from "@/server/stats/history";
import { getStatsTable, type StatsRow } from "@/server/stats/queries";
import { createMatch, createRegistration, createUser } from "./helpers";
import { testDb } from "./setup";

// The club time zone is Europe/Berlin (the default). 19:00 in winter is 18:00Z.
let current = new Date("2027-03-01T12:00:00Z");
const deps = makeDeps(testDb, () => current);

type Who = { id: string; role: "PLAYER" | "ADMIN" };
let admin: Who;
let creator: Who;
let p: Who;

async function who(role: "PLAYER" | "ADMIN" = "PLAYER", name?: string): Promise<Who> {
  const u = await createUser({ role, name });
  return { id: u.id, role };
}

beforeEach(async () => {
  current = new Date("2027-03-01T12:00:00Z");
  admin = await who("ADMIN", "Scorer");
  creator = await who("ADMIN", "Creator");
  p = await who("PLAYER", "P");
});

/** A seated player in a match at `kickoff`, optionally scored by `admin`. */
async function play(
  player: Who,
  kickoff: string,
  halves: number | null,
  opts: { noShow?: boolean; status?: "SCHEDULED" | "CANCELLED"; position?: "DEFENDER" | "FORWARD" } = {},
) {
  const kickoffAt = new Date(kickoff);
  const match = await createMatch({
    createdById: creator.id,
    kickoffAt,
    status: opts.status ?? "SCHEDULED",
  });
  await createRegistration({ matchId: match.id, userId: player.id, status: "SEATED", queuedAt: kickoffAt });
  if (opts.noShow) {
    await testDb.registration.updateMany({ where: { matchId: match.id }, data: { noShow: true } });
  }
  if (halves !== null) {
    await testDb.rating.create({
      data: {
        matchId: match.id,
        playerId: player.id,
        scoreHalves: halves,
        position: opts.position ?? "DEFENDER",
        createdById: admin.id,
        updatedById: admin.id,
        createdAt: kickoffAt,
        updatedAt: kickoffAt,
      },
    });
  }
  return match;
}

const table = (week: string, month: string, page = 1) =>
  getStatsTable(deps, p, { weekStart: week, monthStart: month, page });
const rowOf = (rows: StatsRow[], id: string) => rows.find((r) => r.playerId === id);

async function code(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    if (e instanceof DomainError) return e.code;
    throw e;
  }
  return null;
}

async function seedBasics() {
  await play(p, "2027-01-05T18:00:00Z", 13); // Tue W01, 6.5
  await play(p, "2027-01-07T18:00:00Z", 14); // Thu W01, 7
  await play(p, "2027-01-12T18:00:00Z", 16); // Tue W02, 8
}

describe("getStatsTable figures", () => {
  it("week 2027-W01 and month 2027-01: matches, total, average inputs", async () => {
    await seedBasics();
    const { rows } = await table("2027-01-04", "2027-01-01");
    expect(rowOf(rows, p.id)).toMatchObject({
      week: { matches: 2, totalHalves: 27 }, // 13.5
      month: { matches: 3, totalHalves: 43 }, // 21.5
      allTime: { matches: 3, totalHalves: 43 },
    });
  });

  it("all-time adds a 5 from 2026-12: 4 matches, 26.5", async () => {
    await seedBasics();
    await play(p, "2026-12-15T18:00:00Z", 10);
    const { rows } = await table("2027-01-04", "2027-01-01");
    expect(rowOf(rows, p.id)?.allTime).toEqual({ matches: 4, totalHalves: 53 });
  });

  it("week 53 runs to 2027-01-03: Fri 2027-01-01 counts in 2026-W53 and month 2027-01", async () => {
    await play(p, "2027-01-01T18:00:00Z", 14);
    await play(p, "2026-12-28T18:00:00Z", 13);
    const w53 = await table("2026-12-28", "2027-01-01");
    expect(rowOf(w53.rows, p.id)).toMatchObject({
      week: { matches: 2, totalHalves: 27 },
      month: { matches: 1, totalHalves: 14 },
    });
    const dec = await table("2027-01-04", "2026-12-01");
    expect(rowOf(dec.rows, p.id)).toMatchObject({
      week: null,
      month: { matches: 1, totalHalves: 13 },
    });
  });

  it("uses the club time zone for month borders", async () => {
    await play(p, "2027-01-31T22:30:00Z", 12); // 23:30 Berlin, still January
    await play(p, "2027-01-31T23:30:00Z", 14); // 00:30 Berlin, February
    const jan = rowOf((await table("2027-01-25", "2027-01-01")).rows, p.id);
    const feb = rowOf((await table("2027-01-25", "2027-02-01")).rows, p.id);
    expect(jan?.month).toEqual({ matches: 1, totalHalves: 12 });
    expect(feb?.month).toEqual({ matches: 1, totalHalves: 14 });
    expect(feb?.week).toEqual({ matches: 1, totalHalves: 12 }); // Sunday 2027-01-31 is 2027-W04
    const w05 = rowOf((await table("2027-02-01", "2027-02-01")).rows, p.id);
    expect(w05?.week).toEqual({ matches: 1, totalHalves: 14 }); // Monday 00:30 Berlin starts 2027-W05
  });

  it("handles a week that crosses the spring DST change", async () => {
    // 2026-03-29 is the DST day: Monday 2026-03-30 00:00 Berlin is 22:00Z on the 29th.
    await play(p, "2026-03-29T21:30:00Z", 10); // Sunday 23:30 Berlin, W13
    await play(p, "2026-03-29T22:30:00Z", 12); // Monday 00:30 Berlin, W14
    const w13 = rowOf((await table("2026-03-23", "2026-03-01")).rows, p.id);
    const w14 = rowOf((await table("2026-03-30", "2026-03-01")).rows, p.id);
    expect(w13?.week).toEqual({ matches: 1, totalHalves: 10 });
    expect(w14?.week).toEqual({ matches: 1, totalHalves: 12 });
  });
});

describe("what counts", () => {
  it("leaves out a no-show's score, and brings it back when unmarked", async () => {
    const m = await play(p, "2027-01-05T18:00:00Z", 18, { noShow: true });
    await play(p, "2027-01-07T18:00:00Z", 14);
    const q = await who("PLAYER", "Q");
    await play(q, "2027-01-05T18:00:00Z", 12, { noShow: true });
    const hidden = await table("2027-01-04", "2027-01-01");
    expect(rowOf(hidden.rows, p.id)?.month).toEqual({ matches: 1, totalHalves: 14 });
    expect(rowOf(hidden.rows, q.id)).toBeUndefined(); // a no-show only is no participant

    await testDb.registration.updateMany({ where: { matchId: m.id }, data: { noShow: false } });
    const back = await table("2027-01-04", "2027-01-01");
    expect(rowOf(back.rows, p.id)?.month).toEqual({ matches: 2, totalHalves: 32 });
  });

  it("leaves out a cancelled match", async () => {
    const m = await play(p, "2027-01-05T18:00:00Z", 20);
    await play(p, "2027-01-07T18:00:00Z", 14);
    await testDb.match.update({ where: { id: m.id }, data: { status: "CANCELLED" } });
    const row = rowOf((await table("2027-01-04", "2027-01-01")).rows, p.id);
    expect(row?.allTime).toEqual({ matches: 1, totalHalves: 14 });
  });

  it("lists a seated, played, unrated player with empty figures", async () => {
    const q = await who("PLAYER", "Q");
    await play(q, "2027-01-05T18:00:00Z", null);
    const row = rowOf((await table("2027-01-04", "2027-01-01")).rows, q.id);
    expect(row).toEqual({ playerId: q.id, name: "Q", week: null, month: null, allTime: null });
  });

  it("does not list a waitlisted-only player or a future match", async () => {
    const w = await who("PLAYER", "Waits");
    const m = await createMatch({ createdById: creator.id, kickoffAt: new Date("2027-01-05T18:00:00Z") });
    await createRegistration({ matchId: m.id, userId: w.id, status: "WAITLISTED", queuedAt: new Date("2027-01-01T00:00:00Z") });
    const f = await who("PLAYER", "Future");
    await play(f, "2027-03-02T18:00:00Z", null); // after the clock
    const { rows } = await table("2027-01-04", "2027-01-01");
    expect(rowOf(rows, w.id)).toBeUndefined();
    expect(rowOf(rows, f.id)).toBeUndefined();
  });
});

describe("order and paging", () => {
  it("month total descending, then name, nulls last", async () => {
    const zed = await who("PLAYER", "Zed");
    const amy = await who("PLAYER", "Amy");
    const bob = await who("PLAYER", "Bob");
    const cat = await who("PLAYER", "Cat");
    const unnamed = await createUser({ name: "x" });
    await testDb.user.update({ where: { id: unnamed.id }, data: { name: null } });
    await play(zed, "2027-01-05T18:00:00Z", 20);
    await play(amy, "2027-01-05T18:00:00Z", 10);
    await play(bob, "2027-01-05T18:00:00Z", 10);
    await play(cat, "2027-01-05T18:00:00Z", null);
    await play({ id: unnamed.id, role: "PLAYER" }, "2027-01-05T18:00:00Z", null);
    await testDb.user.delete({ where: { id: p.id } });
    const { rows } = await getStatsTable(deps, admin, { weekStart: "2027-01-04", monthStart: "2027-01-01", page: 1 });
    expect(rows.map((r) => r.name)).toEqual(["Zed", "Amy", "Bob", "Cat", null]);
  });

  it("55 participants give 50 and 5", async () => {
    const m = await createMatch({ createdById: creator.id, kickoffAt: new Date("2027-01-05T18:00:00Z") });
    const t = new Date("2027-01-01T00:00:00Z");
    for (let i = 0; i < 55; i += 1) {
      const u = await createUser({ name: `Player ${String(i).padStart(2, "0")}` });
      await createRegistration({ matchId: m.id, userId: u.id, status: "SEATED", queuedAt: t });
    }
    const one = await table("2027-01-04", "2027-01-01", 1);
    const two = await table("2027-01-04", "2027-01-01", 2);
    expect(one.rows).toHaveLength(50);
    expect(one.total).toBe(55);
    expect(two.rows).toHaveLength(5);
    expect(two.rows.at(-1)?.name).toBe("Player 54");
  });
});

describe("getPlayerHistory", () => {
  it("groups scores by week and by month, newest first", async () => {
    await play(p, "2026-12-29T18:00:00Z", 10); // 2026-W53, Dec
    await play(p, "2027-01-01T18:00:00Z", 12); // 2026-W53, Jan
    await play(p, "2027-01-05T18:00:00Z", 13); // 2027-W01
    await play(p, "2027-01-12T18:00:00Z", 16); // 2027-W02
    const h = await getPlayerHistory(deps, p, { playerId: p.id });
    expect(h.weeks.rows).toEqual([
      { period: "2027-W02", matches: 1, totalHalves: 16 },
      { period: "2027-W01", matches: 1, totalHalves: 13 },
      { period: "2026-W53", matches: 2, totalHalves: 22 },
    ]);
    expect(h.months.rows).toEqual([
      { period: "2027-01", matches: 3, totalHalves: 41 },
      { period: "2026-12", matches: 1, totalHalves: 10 },
    ]);
    expect(h.allTime).toEqual({ matches: 4, totalHalves: 51 });
    expect(h.matches.rows.map((r) => [r.scoreHalves, r.runningHalves, r.position])).toEqual([
      [16, 51, "DEFENDER"],
      [13, 35, "DEFENDER"],
      [12, 22, "DEFENDER"],
      [10, 10, "DEFENDER"],
    ]);
    expect(h.matches.rows[0]?.kickoffAt).toEqual(new Date("2027-01-12T18:00:00Z"));
  });

  it("keeps the running total right on page 2 of 25 matches", async () => {
    for (let i = 0; i < 25; i += 1) {
      const day = new Date(Date.UTC(2026, 10, 1 + i, 18));
      await play(p, day.toISOString(), 10);
    }
    const one = await getPlayerHistory(deps, p, { playerId: p.id, matchesPage: 1 });
    const two = await getPlayerHistory(deps, p, { playerId: p.id, matchesPage: 2 });
    expect(one.matches.total).toBe(25);
    expect(one.matches.rows).toHaveLength(20);
    expect(one.matches.rows[0]?.runningHalves).toBe(250);
    expect(two.matches.rows.map((r) => r.runningHalves)).toEqual([50, 40, 30, 20, 10]);
  });

  it("keeps 18 months of history", async () => {
    for (let i = 0; i < 18; i += 1) {
      const d = new Date(Date.UTC(2025, 6 + i, 15, 18));
      await play(p, d.toISOString(), 12);
    }
    const h = await getPlayerHistory(deps, p, { playerId: p.id });
    expect(h.months.total).toBe(18);
    expect(h.months.rows).toHaveLength(18);
    expect(h.months.rows.at(-1)?.period).toBe("2025-07");
    expect(h.weeks.rows).toHaveLength(18);
  });

  it("leaves out no-show and cancelled scores", async () => {
    await play(p, "2027-01-05T18:00:00Z", 18, { noShow: true });
    await play(p, "2027-01-07T18:00:00Z", 20, { status: "CANCELLED" });
    await play(p, "2027-01-12T18:00:00Z", 14);
    const h = await getPlayerHistory(deps, p, { playerId: p.id });
    expect(h.allTime).toEqual({ matches: 1, totalHalves: 14 });
    expect(h.matches.rows).toHaveLength(1);
  });

  it("selects nothing about who scored", async () => {
    await play(p, "2027-01-05T18:00:00Z", 14);
    const h = await getPlayerHistory(deps, p, { playerId: p.id });
    expect(JSON.stringify(h)).not.toContain(admin.id);
    expect(Object.keys(h.matches.rows[0] ?? {}).sort()).toEqual(
      ["kickoffAt", "matchId", "position", "runningHalves", "scoreHalves"],
    );
  });
});

describe("account deletion", () => {
  it("deleting the player removes their scores from the stats", async () => {
    const q = await who("PLAYER", "Q");
    await play(p, "2027-01-05T18:00:00Z", 14);
    await play(q, "2027-01-05T18:00:00Z", 12);
    await testDb.user.delete({ where: { id: p.id } });
    const { rows } = await getStatsTable(deps, admin, { weekStart: "2027-01-04", monthStart: "2027-01-01", page: 1 });
    expect(rows.map((r) => r.playerId)).toEqual([q.id]);
    expect(await code(getPlayerHistory(deps, admin, { playerId: p.id }))).toBe("NOT_FOUND");
  });

  it("deleting the scoring admin keeps the scores and clears created_by / updated_by", async () => {
    await play(p, "2027-01-05T18:00:00Z", 14);
    const before = rowOf((await table("2027-01-04", "2027-01-01")).rows, p.id);
    await testDb.user.delete({ where: { id: admin.id } });
    const after = rowOf((await table("2027-01-04", "2027-01-01")).rows, p.id);
    expect(after).toEqual(before);
    expect(after?.month).toEqual({ matches: 1, totalHalves: 14 });
    const rating = await testDb.rating.findFirstOrThrow({ where: { playerId: p.id } });
    expect(rating.createdById).toBeNull();
    expect(rating.updatedById).toBeNull();
  });
});

describe("permissions", () => {
  it("rejects a null actor", async () => {
    expect(await code(getStatsTable(deps, null, { weekStart: "2027-01-04", monthStart: "2027-01-01", page: 1 }))).toBe("UNAUTHENTICATED");
    expect(await code(getPlayerHistory(deps, null, { playerId: p.id }))).toBe("UNAUTHENTICATED");
    expect(await code(getMySummary(deps, null))).toBe("UNAUTHENTICATED");
  });

  it("lets a player see the stats and another player's history", async () => {
    const q = await who("PLAYER", "Q");
    await play(q, "2027-01-05T18:00:00Z", 14);
    const h = await getPlayerHistory(deps, p, { playerId: q.id });
    expect(h.name).toBe("Q");
    expect(h.allTime).toEqual({ matches: 1, totalHalves: 14 });
  });

  it("gives NOT_FOUND for an unknown player", async () => {
    expect(await code(getPlayerHistory(deps, p, { playerId: "nobody" }))).toBe("NOT_FOUND");
  });
});

describe("getMySummary", () => {
  it("follows the fake clock in the club time zone", async () => {
    await play(p, "2026-12-28T18:00:00Z", 13); // 2026-W53, Dec
    await play(p, "2027-01-05T18:00:00Z", 14); // 2027-W01, Jan

    current = new Date("2027-01-06T12:00:00Z");
    const a = await getMySummary(deps, p);
    expect(a).toEqual({
      weekPeriod: "2027-W01",
      monthPeriod: "2027-01",
      week: { matches: 1, totalHalves: 14 },
      month: { matches: 1, totalHalves: 14 },
      allTime: { matches: 2, totalHalves: 27 },
    });

    // 2026-12-31 23:30Z is already 2027-01-01 in Berlin: week 2026-W53, month 2027-01.
    current = new Date("2026-12-31T23:30:00Z");
    const b = await getMySummary(deps, p);
    expect(b.weekPeriod).toBe("2026-W53");
    expect(b.monthPeriod).toBe("2027-01");
    expect(b.week).toEqual({ matches: 1, totalHalves: 13 });
    expect(b.month).toBeNull();
    expect(b.allTime).toEqual({ matches: 1, totalHalves: 13 }); // the January match is still in the future
  });
});
