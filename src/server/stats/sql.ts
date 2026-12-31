import { Prisma } from "@/generated/prisma/client";

/** Local period bounds: [start, end) as instants. Local-time arithmetic, so DST is handled. */
export function periodBounds(localStart: string, unit: "week" | "month", timeZone: string) {
  const interval = unit === "week" ? Prisma.sql`interval '1 week'` : Prisma.sql`interval '1 month'`;
  return {
    start: Prisma.sql`(${localStart}::date)::timestamp AT TIME ZONE ${timeZone}`,
    end: Prisma.sql`((${localStart}::date)::timestamp + ${interval}) AT TIME ZONE ${timeZone}`,
  };
}

/**
 * Ratings that count: the rating's registration is not a no-show and the match
 * is played and not cancelled. Computed live, so unmarking a no-show brings the
 * score back. Selects only what stats need; never who scored.
 */
export function countedRatings(now: Date): Prisma.Sql {
  return Prisma.sql`
    SELECT ra.match_id, ra.player_id, ra.score_halves, ra.position::text AS position, m.kickoff_at
    FROM ratings ra
    JOIN registrations r ON r.match_id = ra.match_id AND r.user_id = ra.player_id
    JOIN matches m ON m.id = ra.match_id
    WHERE r.no_show = false
      AND m.status = 'SCHEDULED'
      AND m.kickoff_at <= ${now}`;
}
