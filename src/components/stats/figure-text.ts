import { formatAverage, formatScore } from "@/lib/format";
import type { Locale } from "@/i18n/routing";
import type { Figures } from "@/server/stats/queries";

export const NONE = "–";

/** Display strings for one period; every part is "–" when nothing was scored. */
export function figureText(f: Figures, locale: Locale) {
  if (!f) return { matches: NONE, total: NONE, avg: NONE };
  return {
    matches: String(f.matches),
    total: formatScore(f.totalHalves, locale),
    avg: formatAverage(f.totalHalves, f.matches, locale),
  };
}
