"use server";

import { z } from "zod";
import { DEFAULT_LOCALE, LOCALES, isLocale } from "@/i18n/routing";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { getDb } from "@/lib/db";
import { makeDeps } from "@/server/deps";
import { DomainError } from "@/server/errors";
import { setLocale } from "@/server/users/profile";
import { signOut } from "./index";
import { requireActor } from "./session";

/** Saves the preferred language of the signed-in user. Called fire-and-forget. */
export async function saveLocale(locale: string): Promise<ActionResult<{ locale: string }>> {
  return toActionResult(async () => {
    const actor = await requireActor({ allowNoName: true });
    const parsed = z.enum(LOCALES).safeParse(locale);
    if (!parsed.success) throw new DomainError("VALIDATION", "LOCALE_UNSUPPORTED");
    return setLocale(makeDeps(getDb()), actor, parsed.data);
  });
}

/** Signs out and returns to the home page of the posted locale. */
export async function signOutAction(formData: FormData): Promise<void> {
  const raw = formData.get("locale");
  const locale = typeof raw === "string" && isLocale(raw) ? raw : DEFAULT_LOCALE;
  await signOut({ redirectTo: `/${locale}` });
}
