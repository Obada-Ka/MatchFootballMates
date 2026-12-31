import type { Deps } from "../deps";

/**
 * Makes a newly created user SUPER_ADMIN when their email equals the configured
 * bootstrap email (case-insensitive). Returns true when the role was changed.
 */
export async function applyBootstrapRole(
  deps: Deps,
  userId: string,
  email: string | null | undefined,
  bootstrapEmail: string | null | undefined,
): Promise<boolean> {
  const wanted = bootstrapEmail?.trim().toLowerCase();
  if (!wanted || !email || email.trim().toLowerCase() !== wanted) return false;
  await deps.db.user.update({ where: { id: userId }, data: { role: "SUPER_ADMIN" } });
  return true;
}
