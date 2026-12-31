import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { DomainError } from "@/server/errors";
import type { Actor } from "@/server/authz/policy";
import { auth } from "./index";
import { PATH_HEADER } from "./private-routes";

export type SessionActor = Actor & { name: string | null; locale: string | null };

/** The signed-in user for this request, or null. Cached per request. */
export const getActor = cache(async (): Promise<SessionActor | null> => {
  // Opt out of prerendering first: building the Auth.js config creates the
  // Prisma client, which reads random values.
  await connection();
  const session = await auth();
  const user = session?.user;
  if (!user?.id) return null;
  return { id: user.id, role: user.role, name: user.name, locale: user.locale };
});

/**
 * For server actions: the signed-in actor, or a DomainError.
 * `allowNoName` lets users without a display name through (profile and language).
 */
export async function requireActor(
  { allowNoName = false }: { allowNoName?: boolean } = {},
): Promise<SessionActor> {
  const actor = await getActor();
  if (!actor) throw new DomainError("UNAUTHENTICATED");
  if (!allowNoName && !actor.name?.trim()) {
    throw new DomainError("VALIDATION", "NAME_REQUIRED");
  }
  return actor;
}

/** The current path and query as set by the proxy, or the locale home page. */
export async function currentPath(locale: string): Promise<string> {
  return (await headers()).get(PATH_HEADER) ?? `/${locale}`;
}

/** For pages and layouts: the actor, or a redirect to the login page. */
export async function requireUserOrRedirect(locale: string): Promise<SessionActor> {
  const actor = await getActor();
  if (!actor) {
    const target = await currentPath(locale);
    redirect(`/${locale}/login?callbackUrl=${encodeURIComponent(target)}`);
  }
  return actor;
}
