import { Prisma, type Role } from "@/generated/prisma/client";
import { assertCan, type Actor } from "../authz/policy";
import type { Deps } from "../deps";

export const USERS_PAGE_SIZE = 50;

export type UserListRow = {
  id: string;
  name: string | null;
  email: string;
  role: Role;
  createdAt: Date;
};
export type UserList = { rows: UserListRow[]; total: number; page: number; pageSize: number };

/** Escapes LIKE wildcards so the search text is matched literally. */
function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** All users (super admins first, then by name). Super admins only: it exposes emails. */
export async function listUsers(
  deps: Deps,
  actor: Actor | null,
  input: { page: number; q?: string },
): Promise<UserList> {
  assertCan(actor, "user:list", null);
  const page = Number.isInteger(input.page) && input.page >= 1 ? input.page : 1;
  const q = input.q?.trim().slice(0, 100);
  const where = q
    ? Prisma.sql`WHERE name ILIKE ${likePattern(q)} OR email ILIKE ${likePattern(q)}`
    : Prisma.empty;
  const offset = (page - 1) * USERS_PAGE_SIZE;

  const rows = await deps.db.$queryRaw<UserListRow[]>(Prisma.sql`
    SELECT id, name, email, role::text AS role, created_at AS "createdAt"
    FROM users ${where}
    ORDER BY CASE role WHEN 'SUPER_ADMIN' THEN 0 WHEN 'ADMIN' THEN 1 ELSE 2 END,
             lower(name) NULLS LAST, id
    LIMIT ${USERS_PAGE_SIZE} OFFSET ${offset}`);
  const [count] = await deps.db.$queryRaw<{ n: number }[]>(Prisma.sql`
    SELECT count(*)::int AS n FROM users ${where}`);
  return { rows, total: count?.n ?? 0, page, pageSize: USERS_PAGE_SIZE };
}
