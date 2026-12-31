import { Prisma, type Role } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db";
import { z } from "zod";
import { assertCan, type Actor } from "../authz/policy";
import type { Deps } from "../deps";
import { DomainError } from "../errors";
import { withTx } from "../tx";

const input = z.object({
  targetUserId: z.string().min(1).max(100),
  newRole: z.enum(["PLAYER", "ADMIN", "SUPER_ADMIN"]),
});

/**
 * Refuses to take the super admin role from the only remaining super admin.
 * `superAdminIds` are the ids of all current super admins.
 */
export function assertNotLastSuperAdmin(
  superAdminIds: readonly string[],
  targetUserId: string,
  newRole: Role,
): void {
  if (newRole === "SUPER_ADMIN") return;
  if (superAdminIds.length === 1 && superAdminIds[0] === targetUserId) {
    throw new DomainError("LAST_SUPER_ADMIN");
  }
}

async function lockSuperAdmins(tx: Tx): Promise<string[]> {
  // Fixed order (by id) so concurrent role changes cannot deadlock.
  const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT id FROM users WHERE role = 'SUPER_ADMIN' ORDER BY id FOR UPDATE`);
  return rows.map((r) => r.id);
}

/** Sets a user's role. Only a super admin may, never on themself, never removing the last super admin. */
export async function setUserRole(
  deps: Deps,
  actor: Actor | null,
  raw: { targetUserId: string; newRole: string },
): Promise<{ userId: string; role: Role }> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) throw new DomainError("VALIDATION");
  const { targetUserId, newRole } = parsed.data;
  assertCan(actor, "role:assign", { targetUserId, newRole });

  return withTx(deps.db, async (tx) => {
    const superAdminIds = await lockSuperAdmins(tx);
    // Re-read inside the transaction: the actor may have been demoted meanwhile.
    if (!superAdminIds.includes(actor.id)) throw new DomainError("FORBIDDEN");

    const rows = await tx.$queryRaw<{ id: string; role: Role }[]>(Prisma.sql`
      SELECT id, role::text AS role FROM users WHERE id = ${targetUserId} FOR UPDATE`);
    const target = rows[0];
    if (!target) throw new DomainError("NOT_FOUND");
    if (target.role === newRole) return { userId: target.id, role: target.role };

    if (target.role === "SUPER_ADMIN") {
      assertNotLastSuperAdmin(superAdminIds, target.id, newRole);
    }
    await tx.user.update({
      where: { id: target.id },
      data: { role: newRole, updatedAt: deps.clock() },
    });
    return { userId: target.id, role: newRole };
  });
}
