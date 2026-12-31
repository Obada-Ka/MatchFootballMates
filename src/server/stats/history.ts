import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getClubTimeZone } from "@/lib/env";
import { currentIsoWeek, currentMonth, formatIsoWeek, formatMonth } from "@/lib/period";
import { assertCan, type Actor } from "../authz/policy";
import type { Deps } from "../deps";
import { DomainError } from "../errors";
import { figures, type Figures } from "./queries";
import { countedRatings, periodBounds } from "./sql";

export const WEEKS_PAGE_SIZE = 26;
export const MONTHS_PAGE_SIZE = 24;
export const MATCHES_PAGE_SIZE = 20;

export type PeriodRow = { period: string; matches: number; totalHalves: number };
export type MatchRow = {
  matchId: string;
  kickoffAt: Date;
  position: "GOALKEEPER" | "DEFENDER" | "MIDFIELDER" | "FORWARD";
  scoreHalves: number;
  runningHalves: number;
};
export type Paged<T> = { rows: T[]; total: number; page: number; pageSize: number };

export type PlayerHistory = {
  playerId: string;
  name: string | null;
  allTime: Figures;
  weeks: Paged<PeriodRow>;
  months: Paged<PeriodRow>;
  matches: Paged<MatchRow>;
};

const periodSchema = z.object({
  period: z.string(),
  matches: z.number().int(),
  total: z.number().int(),
  total_rows: z.number().int(),
});

const matchSchema = z.object({
  match_id: z.string(),
  kickoff_at: z.date(),
  position: z.enum(["GOALKEEPER", "DEFENDER", "MIDFIELDER", "FORWARD"]),
  score_halves: z.number().int(),
  running_halves: z.number().int(),
  total_rows: z.number().int(),
});

const allTimeSchema = z.object({ matches: z.number().int(), total: z.number().int().nullable() });

const pageOf = (n: number) => Math.max(1, Math.trunc(n) || 1);

async function periodRows(
  deps: Deps,
  playerId: string,
  pattern: "IYYY-\"W\"IW" | "YYYY-MM",
  pageSize: number,
  page: number,
  timeZone: string,
): Promise<Paged<PeriodRow>> {
  const raw = await deps.db.$queryRaw(Prisma.sql`
    WITH counted AS (${countedRatings(deps.clock())})
    SELECT to_char(c.kickoff_at AT TIME ZONE ${timeZone}, ${pattern}) AS period,
      count(*)::int AS matches,
      (sum(c.score_halves))::int AS total,
      (count(*) OVER ())::int AS total_rows
    FROM counted c
    WHERE c.player_id = ${playerId}
    GROUP BY 1
    ORDER BY 1 DESC
    LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`);
  const parsed = z.array(periodSchema).parse(raw);
  return {
    rows: parsed.map((r) => ({ period: r.period, matches: r.matches, totalHalves: r.total })),
    total: parsed[0]?.total_rows ?? 0,
    page,
    pageSize,
  };
}

/**
 * Full history of one player: all-time figures, every week and month with a
 * counted score (newest first) and the match list with a running total.
 * Nothing about who scored is selected.
 */
export async function getPlayerHistory(
  deps: Deps,
  actor: Actor | null,
  input: { playerId: string; weeksPage?: number; monthsPage?: number; matchesPage?: number },
): Promise<PlayerHistory> {
  assertCan(actor, "history:view", { playerId: input.playerId });
  const { playerId } = input;
  const user = await deps.db.user.findUnique({
    where: { id: playerId },
    select: { id: true, name: true },
  });
  if (!user) throw new DomainError("NOT_FOUND");

  const tz = getClubTimeZone();
  const weeksPage = pageOf(input.weeksPage ?? 1);
  const monthsPage = pageOf(input.monthsPage ?? 1);
  const matchesPage = pageOf(input.matchesPage ?? 1);

  const [allRaw] = await deps.db.$queryRaw<unknown[]>(Prisma.sql`
    WITH counted AS (${countedRatings(deps.clock())})
    SELECT count(*)::int AS matches, (sum(score_halves))::int AS total
    FROM counted WHERE player_id = ${playerId}`);
  const all = allTimeSchema.parse(allRaw);

  const weeks = await periodRows(deps, playerId, 'IYYY-"W"IW', WEEKS_PAGE_SIZE, weeksPage, tz);
  const months = await periodRows(deps, playerId, "YYYY-MM", MONTHS_PAGE_SIZE, monthsPage, tz);

  // The running total is taken over all counted scores, oldest first, and only
  // then paged newest first, so it stays right across pages.
  const matchRaw = await deps.db.$queryRaw(Prisma.sql`
    WITH counted AS (${countedRatings(deps.clock())}),
    running AS (
      SELECT c.match_id, c.kickoff_at, c.position, c.score_halves,
        (sum(c.score_halves) OVER (ORDER BY c.kickoff_at, c.match_id ROWS UNBOUNDED PRECEDING))::int AS running_halves,
        (count(*) OVER ())::int AS total_rows
      FROM counted c
      WHERE c.player_id = ${playerId}
    )
    SELECT * FROM running
    ORDER BY kickoff_at DESC, match_id DESC
    LIMIT ${MATCHES_PAGE_SIZE} OFFSET ${(matchesPage - 1) * MATCHES_PAGE_SIZE}`);
  const matchRows = z.array(matchSchema).parse(matchRaw);

  return {
    playerId,
    name: user.name,
    allTime: figures(all.matches, all.total),
    weeks,
    months,
    matches: {
      rows: matchRows.map((r) => ({
        matchId: r.match_id,
        kickoffAt: r.kickoff_at,
        position: r.position,
        scoreHalves: r.score_halves,
        runningHalves: r.running_halves,
      })),
      total: matchRows[0]?.total_rows ?? 0,
      page: matchesPage,
      pageSize: MATCHES_PAGE_SIZE,
    },
  };
}

export type MySummary = {
  weekPeriod: string;
  monthPeriod: string;
  week: Figures;
  month: Figures;
  allTime: Figures;
};

const summarySchema = z.object({
  week_matches: z.number().int(),
  week_total: z.number().int().nullable(),
  month_matches: z.number().int(),
  month_total: z.number().int().nullable(),
  all_matches: z.number().int(),
  all_total: z.number().int().nullable(),
});

/** The actor's own current week, current month (club time zone, from the clock) and all-time. */
export async function getMySummary(deps: Deps, actor: Actor | null): Promise<MySummary> {
  assertCan(actor, "history:view", { playerId: actor?.id ?? "" });
  const tz = getClubTimeZone();
  const now = deps.clock();
  const w = currentIsoWeek(now, tz);
  const m = currentMonth(now, tz);
  const week = periodBounds(w.mondayLocal, "week", tz);
  const month = periodBounds(m.firstLocal, "month", tz);

  const [raw] = await deps.db.$queryRaw<unknown[]>(Prisma.sql`
    WITH counted AS (${countedRatings(now)})
    SELECT
      (count(*) FILTER (WHERE kickoff_at >= ${week.start} AND kickoff_at < ${week.end}))::int AS week_matches,
      (sum(score_halves) FILTER (WHERE kickoff_at >= ${week.start} AND kickoff_at < ${week.end}))::int AS week_total,
      (count(*) FILTER (WHERE kickoff_at >= ${month.start} AND kickoff_at < ${month.end}))::int AS month_matches,
      (sum(score_halves) FILTER (WHERE kickoff_at >= ${month.start} AND kickoff_at < ${month.end}))::int AS month_total,
      count(*)::int AS all_matches,
      (sum(score_halves))::int AS all_total
    FROM counted WHERE player_id = ${actor.id}`);
  const r = summarySchema.parse(raw);
  return {
    weekPeriod: formatIsoWeek(w),
    monthPeriod: formatMonth(m),
    week: figures(r.week_matches, r.week_total),
    month: figures(r.month_matches, r.month_total),
    allTime: figures(r.all_matches, r.all_total),
  };
}
