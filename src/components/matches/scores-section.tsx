import { getLocale, getTranslations } from "next-intl/server";
import { getClubTimeZone } from "@/lib/env";
import { formatKickoff } from "@/lib/format";
import type { Locale } from "@/i18n/routing";
import type { Actor } from "@/server/authz/policy";
import type { Deps } from "@/server/deps";
import { getMatchScoresForAdmin } from "@/server/ratings/queries";
import { ScoreRow } from "./score-row";

/** Admin-only scores table. Rendered on the server for admins; players never get this markup. */
export async function ScoresSection({ deps, actor, matchId }: { deps: Deps; actor: Actor; matchId: string }) {
  const t = await getTranslations("scores");
  const tMatches = await getTranslations("matches");
  const locale = (await getLocale()) as Locale;
  const scores = await getMatchScoresForAdmin(deps, actor, matchId);
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5">
      <h2 className="font-heading text-2xl tracking-wide text-accent-text">{t("title")}</h2>
      <p className="text-sm text-text-muted">{t("intro")}</p>
      <p role="status" className="text-base font-semibold">
        {scores.open
          ? t("windowOpenUntil", {
              // LRI ... PDI keep the date and time left to right inside Arabic text.
              date: `\u2068${formatKickoff(scores.closesAt, locale, getClubTimeZone())}\u2069`,
            })
          : t("windowClosed")}
      </p>
      {scores.rows.length === 0 ? (
        <p className="text-base text-text-muted">{t("empty")}</p>
      ) : (
        <ul className="flex list-none flex-col gap-3">
          {scores.rows.map((r) => {
            const names = [r.createdByName, r.updatedByName].filter((n): n is string => !!n);
            const last = r.updatedByName ?? r.createdByName;
            return (
              <ScoreRow
                key={r.userId}
                matchId={matchId}
                editable={scores.open}
                row={{
                  userId: r.userId,
                  name: r.name?.trim() || tMatches("unnamedPlayer"),
                  noShow: r.noShow,
                  score: r.score,
                  position: r.position,
                  canScore: r.canScore,
                  lastChangedBy: names.length > 0 ? last : null,
                }}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}
