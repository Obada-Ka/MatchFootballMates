import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getClubTimeZone } from "@/lib/env";
import { assertCan, type Actor } from "../authz/policy";
import type { Deps } from "../deps";
import { countedRatings, periodBounds } from "./sql";

export const STATS_PAGE_SIZE = 50;

/** Matches scored and the sum in half points; null when nothing was scored. */
export type Figures = { matches: number; totalHalves: number } | null;

export type StatsRow = {
  playerId: string;
  name: string | null;
  week: Figures;
  month: Figures;
  allTime: Figures;
};

export type StatsTable = { rows: StatsRow[]; total: number; page: number; pageSize: number };

export function figures(matches: number, totalHalves: number | null): Figures {
  return matches > 0 && totalHalves !== null ? { matches, totalHalves } : null;
}

const rowSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  week_matches: z.number().int(),
  week_total: z.number().int().nullable(),
  month_matches: z.number().int(),
  month_total: z.number().int().nullable(),
  all_matches: z.number().int(),
  all_total: z.number().int().nullable(),
  total_rows: z.number().int(),
});

/**
 * Every participant (seated, not a no-show, in a played match that was not
 * cancelled) with week, month and all-time figures, in one query. Ordered by
 * the month total, then name. `week` and `month` are the local start dates
 * ("2026-12-28", "2026-12-01") in the club time zone.
 */
export async function getStatsTable(
  deps: Deps,
  actor: Actor | null,
  input: { weekStart: string; monthStart: string; page: number },
): Promise<StatsTable> {
  assertCan(actor, "stats:view", null);
  const tz = getClubTimeZone();
  const now = deps.clock();
  const week = periodBounds(input.weekStart, "week", tz);
  const month = periodBounds(input.monthStart, "month", tz);
  const page = Math.max(1, Math.trunc(input.page));
  const offset = (page - 1) * STATS_PAGE_SIZE;

  const raw = await deps.db.$queryRaw(Prisma.sql`
    WITH participants AS (
      SELECT DISTINCT r.user_id
      FROM registrations r
      JOIN matches m ON m.id = r.match_id
      WHERE r.status = 'SEATED' AND r.no_show = false
        AND m.status = 'SCHEDULED' AND m.kickoff_at <= ${now}
    ),
    counted AS (${countedRatings(now)})
    SELECT u.id, u.name,
      (count(c.score_halves) FILTER (WHERE c.kickoff_at >= ${week.start} AND c.kickoff_at < ${week.end}))::int AS week_matches,
      (sum(c.score_halves) FILTER (WHERE c.kickoff_at >= ${week.start} AND c.kickoff_at < ${week.end}))::int AS week_total,
      (count(c.score_halves) FILTER (WHERE c.kickoff_at >= ${month.start} AND c.kickoff_at < ${month.end}))::int AS month_matches,
      (sum(c.score_halves) FILTER (WHERE c.kickoff_at >= ${month.start} AND c.kickoff_at < ${month.end}))::int AS month_total,
      count(c.score_halves)::int AS all_matches,
      (sum(c.score_halves))::int AS all_total,
      (count(*) OVER ())::int AS total_rows
    FROM participants p
    JOIN users u ON u.id = p.user_id
    LEFT JOIN counted c ON c.player_id = p.user_id
    GROUP BY u.id, u.name
    ORDER BY month_total DESC NULLS LAST, u.name ASC NULLS LAST, u.id ASC
    LIMIT ${STATS_PAGE_SIZE} OFFSET ${offset}`);

  const parsed = z.array(rowSchema).parse(raw);
  return {
    rows: parsed.map((r) => ({
      playerId: r.id,
      name: r.name,
      week: figures(r.week_matches, r.week_total),
      month: figures(r.month_matches, r.month_total),
      allTime: figures(r.all_matches, r.all_total),
    })),
    total: parsed[0]?.total_rows ?? 0,
    page,
    pageSize: STATS_PAGE_SIZE,
  };
}
