import { LOCALES } from "@/i18n/routing";
import { DomainError } from "../errors";
import type { Actor } from "../authz/policy";
import type { Deps } from "../deps";

export const NAME_MIN = 2;
export const NAME_MAX = 40;

/** Trims and collapses whitespace runs; returns null when the length is out of range. */
export function normalizeDisplayName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, " ");
  const length = [...name].length;
  return length >= NAME_MIN && length <= NAME_MAX ? name : null;
}

/** Sets the display name of the actor. Names do not have to be unique. */
export async function updateDisplayName(
  deps: Deps,
  actor: Actor | null,
  rawName: string,
): Promise<{ name: string }> {
  if (!actor) throw new DomainError("UNAUTHENTICATED");
  const name = normalizeDisplayName(rawName);
  if (name === null) {
    throw new DomainError("VALIDATION", "NAME_LENGTH", { min: NAME_MIN, max: NAME_MAX });
  }
  await deps.db.user.update({ where: { id: actor.id }, data: { name } });
  return { name };
}

/** Saves the preferred language of the actor. */
export async function setLocale(
  deps: Deps,
  actor: Actor | null,
  locale: string,
): Promise<{ locale: string }> {
  if (!actor) throw new DomainError("UNAUTHENTICATED");
  if (!LOCALES.some((l) => l === locale)) {
    throw new DomainError("VALIDATION", "LOCALE_UNSUPPORTED");
  }
  await deps.db.user.update({ where: { id: actor.id }, data: { locale } });
  return { locale };
}
