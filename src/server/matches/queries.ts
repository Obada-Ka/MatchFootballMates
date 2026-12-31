import { Prisma } from "@/generated/prisma/client";
import type { DbOrTx } from "@/lib/db";
import type { Deps } from "../deps";

/** Matches whose kick-off was at most this long ago still count as upcoming ("Started"). */
export const STARTED_GRACE_MS = 2 * 60 * 60_000;

/**
 * The viewer's own registration. `position` is the waitlist position (1-based).
 * `promoted` is true for a SEATED viewer who was moved up from the waitlist,
 * i.e. `seated_at > queued_at`; someone seated on joining has equal timestamps
 * (join uses a single clock reading). The UI shows "You have a seat" for a
 * promoted viewer until kick-off, and "You're in" otherwise.
 */
export type ViewerStatus = { status: "SEATED" | "WAITLISTED"; position?: number; promoted?: boolean };

export type MatchListItem = {
  id: string;
  kickoffAt: Date;
  location: string;
  capacity: number;
  status: "SCHEDULED" | "CANCELLED";
  seated: number;
  waitlisted: number;
  viewerStatus?: ViewerStatus;
};

type Counts = { seated: number; waitlisted: number };

async function countsFor(db: DbOrTx, matchIds: string[]): Promise<Map<string, Counts>> {
  const out = new Map<string, Counts>();
  if (matchIds.length === 0) return out;
  const rows = await db.registration.groupBy({
    by: ["matchId", "status"],
    where: { matchId: { in: matchIds }, status: { in: ["SEATED", "WAITLISTED"] } },
    _count: { _all: true },
  });
  for (const row of rows) {
    const entry = out.get(row.matchId) ?? { seated: 0, waitlisted: 0 };
    if (row.status === "SEATED") entry.seated = row._count._all;
    else entry.waitlisted = row._count._all;
    out.set(row.matchId, entry);
  }
  return out;
}

/** The viewer's own SEATED or WAITLISTED registration per match; the waitlist position is derived. */
export async function viewerStatuses(
  db: DbOrTx,
  matchIds: string[],
  viewerId: string,
): Promise<Map<string, ViewerStatus>> {
  const out = new Map<string, ViewerStatus>();
  if (matchIds.length === 0) return out;
  const seated = await db.registration.findMany({
    where: { matchId: { in: matchIds }, userId: viewerId, status: "SEATED" },
    select: { matchId: true, queuedAt: true, seatedAt: true },
  });
  for (const r of seated) {
    const promoted = r.seatedAt !== null && r.seatedAt.getTime() > r.queuedAt.getTime();
    out.set(r.matchId, { status: "SEATED", ...(promoted && { promoted }) });
  }
  const waiting = await db.$queryRaw<{ matchId: string; position: number }[]>(Prisma.sql`
    SELECT match_id AS "matchId", position FROM (
      SELECT match_id, user_id,
             (ROW_NUMBER() OVER (PARTITION BY match_id ORDER BY queued_at, id))::int AS position
      FROM registrations
      WHERE status = 'WAITLISTED' AND match_id IN (${Prisma.join(matchIds)})
    ) q WHERE user_id = ${viewerId}`);
  for (const r of waiting) out.set(r.matchId, { status: "WAITLISTED", position: r.position });
  return out;
}

/**
 * Upcoming list rule: every match (scheduled or cancelled) with
 * `kickoffAt >= clock() - 2h`, oldest kick-off first. A match that started less
 * than two hours ago therefore still shows (as "Started"), and a cancelled
 * match stays visible, marked "Cancelled", until that window has passed.
 */
export async function listUpcomingMatches(
  deps: Deps,
  opts: { page: number; pageSize?: number; viewerId?: string },
): Promise<{ items: MatchListItem[]; total: number }> {
  const pageSize = opts.pageSize ?? 20;
  const page = Math.max(1, Math.trunc(opts.page) || 1);
  const since = new Date(deps.clock().getTime() - STARTED_GRACE_MS);
  const where = { kickoffAt: { gte: since } };
  const [rows, total] = await Promise.all([
    deps.db.match.findMany({
      where,
      orderBy: [{ kickoffAt: "asc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: { id: true, kickoffAt: true, location: true, capacity: true, status: true },
    }),
    deps.db.match.count({ where }),
  ]);
  const ids = rows.map((r) => r.id);
  const [counts, viewer] = await Promise.all([
    countsFor(deps.db, ids),
    opts.viewerId ? viewerStatuses(deps.db, ids, opts.viewerId) : Promise.resolve(new Map<string, ViewerStatus>()),
  ]);
  const items = rows.map((r): MatchListItem => {
    const c = counts.get(r.id);
    const v = viewer.get(r.id);
    return { ...r, seated: c?.seated ?? 0, waitlisted: c?.waitlisted ?? 0, ...(v && { viewerStatus: v }) };
  });
  return { items, total };
}

export type PlayerEntry = { userId: string; name: string | null; position?: number };

export type MatchDetail = {
  id: string;
  kickoffAt: Date;
  location: string;
  capacity: number;
  status: "SCHEDULED" | "CANCELLED";
  notes: string | null;
  seated: number;
  waitlisted: number;
  viewerStatus?: ViewerStatus;
  /** Present only when `includeNames` was true. */
  seatedPlayers?: PlayerEntry[];
  /** Present only when `includeNames` was true. */
  waitlistedPlayers?: PlayerEntry[];
};

/** `null` for an unknown id. Player names are only read and returned when `includeNames` is true. */
export async function getMatchDetail(
  deps: Deps,
  matchId: string,
  opts: { viewerId?: string; includeNames: boolean },
): Promise<MatchDetail | null> {
  const match = await deps.db.match.findUnique({
    where: { id: matchId },
    select: { id: true, kickoffAt: true, location: true, capacity: true, status: true, notes: true },
  });
  if (!match) return null;
  const [counts, viewer] = await Promise.all([
    countsFor(deps.db, [matchId]),
    opts.viewerId ? viewerStatuses(deps.db, [matchId], opts.viewerId) : Promise.resolve(new Map<string, ViewerStatus>()),
  ]);
  const c = counts.get(matchId);
  const v = viewer.get(matchId);
  const detail: MatchDetail = {
    ...match,
    seated: c?.seated ?? 0,
    waitlisted: c?.waitlisted ?? 0,
    ...(v && { viewerStatus: v }),
  };
  if (!opts.includeNames) return detail;

  const regs = await deps.db.registration.findMany({
    where: { matchId, status: { in: ["SEATED", "WAITLISTED"] } },
    orderBy: [{ queuedAt: "asc" }, { id: "asc" }],
    select: { userId: true, status: true, user: { select: { name: true } } },
  });
  detail.seatedPlayers = regs
    .filter((r) => r.status === "SEATED")
    .map((r) => ({ userId: r.userId, name: r.user.name }));
  detail.waitlistedPlayers = regs
    .filter((r) => r.status === "WAITLISTED")
    .map((r, i) => ({ userId: r.userId, name: r.user.name, position: i + 1 }));
  return detail;
}

export type NextMatch = Omit<MatchListItem, "viewerStatus">;

/** The next `n` scheduled matches that have not started yet, with counts. For the landing page. */
export async function getNextMatches(deps: Deps, n: number): Promise<NextMatch[]> {
  const rows = await deps.db.match.findMany({
    where: { status: "SCHEDULED", kickoffAt: { gt: deps.clock() } },
    orderBy: [{ kickoffAt: "asc" }, { id: "asc" }],
    take: n,
    select: { id: true, kickoffAt: true, location: true, capacity: true, status: true },
  });
  const counts = await countsFor(deps.db, rows.map((r) => r.id));
  return rows.map((r) => {
    const c = counts.get(r.id);
    return { ...r, seated: c?.seated ?? 0, waitlisted: c?.waitlisted ?? 0 };
  });
}

/** Every match, newest kick-off first, for the admin list. */
export async function listAllMatches(deps: Deps): Promise<NextMatch[]> {
  const rows = await deps.db.match.findMany({
    orderBy: [{ kickoffAt: "desc" }, { id: "asc" }],
    select: { id: true, kickoffAt: true, location: true, capacity: true, status: true },
  });
  const counts = await countsFor(deps.db, rows.map((r) => r.id));
  return rows.map((r) => {
    const c = counts.get(r.id);
    return { ...r, seated: c?.seated ?? 0, waitlisted: c?.waitlisted ?? 0 };
  });
}
