import type { Locale } from "@/i18n/routing";

/** Western digits for Arabic; de and en are used as they are. */
export function intlLocale(locale: Locale): string {
  return locale === "ar" ? "ar-u-nu-latn" : locale;
}

/**
 * Score from half-goals: 13 -> "6.5", 20 -> "10". The locale's own decimal
 * separator is used, so German shows "6,5" and English and Arabic "6.5".
 */
export function formatScore(halves: number, locale: Locale): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(halves / 2);
}

/** Date and 24-hour time in the club time zone. */
export function formatKickoff(
  date: Date,
  locale: Locale,
  timeZone: string,
): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: "medium",
    timeStyle: "short",
    hourCycle: "h23",
    timeZone,
  }).format(date);
}

export interface IsoWeek {
  year: number;
  week: number;
}

/** Translator that can format `week.label`, as returned by `useTranslations()`. */
type WeekTranslator = (
  key: "week.label",
  values: { week: number; year: number },
) => string;

export function weekLabel({ year, week }: IsoWeek, t: WeekTranslator): string {
  return t("week.label", { week, year });
}
