"use server";

import { DEFAULT_LOCALE, isLocale } from "@/i18n/routing";
import { signIn } from "@/lib/auth";
import { safeCallbackUrl } from "@/lib/auth/callback-url";

/** Starts the Google sign-in. The target is validated again here: form fields are user input. */
export async function signInWithGoogle(formData: FormData): Promise<void> {
  const rawLocale = formData.get("locale");
  const locale = typeof rawLocale === "string" && isLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const rawCallback = formData.get("callbackUrl");
  const redirectTo = safeCallbackUrl(typeof rawCallback === "string" ? rawCallback : null, locale);
  await signIn("google", { redirectTo });
}
