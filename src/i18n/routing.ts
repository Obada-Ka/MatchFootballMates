import { defineRouting } from "next-intl/routing";

export const LOCALES = ["de", "en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "de";

export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "always",
  // Detection order: NEXT_LOCALE cookie, Accept-Language, default locale.
  localeDetection: true,
});

export function isLocale(value: string | undefined): value is Locale {
  return LOCALES.some((l) => l === value);
}

export function localeDir(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}
