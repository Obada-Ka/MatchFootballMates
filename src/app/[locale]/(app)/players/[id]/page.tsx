import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ViewTransition, type ReactNode } from "react";
import { BackLink } from "@/components/direction-links";
import { PageTransition } from "@/components/page-transition";
import { figureText } from "@/components/stats/figure-text";
import { Pager } from "@/components/stats/pager";
import { routing, type Locale } from "@/i18n/routing";
import { requireUserOrRedirect } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getClubTimeZone } from "@/lib/env";
import { formatKickoff, formatMonthLabel, formatScore, weekLabel } from "@/lib/format";
import { parseIsoWeek, parseMonth } from "@/lib/period";
import { makeDeps } from "@/server/deps";
import { isDomainError } from "@/server/errors";
import {
  getPlayerHistory,
  MATCHES_PAGE_SIZE,
  MONTHS_PAGE_SIZE,
  WEEKS_PAGE_SIZE,
  type PeriodRow,
  type PlayerHistory,
} from "@/server/stats/history";

function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

const HEAD = "px-3 py-2 text-sm font-bold uppercase tracking-wide text-text-subtle text-end";
const CELL = "px-3 py-2 text-base text-end tabular-nums";

export default async function PlayerHistoryPage({
  params,
  searchParams,
}: PageProps<"/[locale]/players/[id]">) {
  const { locale, id } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const actor = await requireUserOrRedirect(locale);
  const sp = await searchParams;
  const pages = {
    weeksPage: parsePage(sp.weeksPage),
    monthsPage: parsePage(sp.monthsPage),
    matchesPage: parsePage(sp.matchesPage),
  };

  let history: PlayerHistory;
  try {
    history = await getPlayerHistory(makeDeps(getDb()), actor, { playerId: id, ...pages });
  } catch (e) {
    if (isDomainError(e) && e.code === "NOT_FOUND") notFound();
    throw e;
  }

  const t = await getTranslations("history");
  const tStats = await getTranslations("stats");
  const tRoot = await getTranslations();
  const tPos = await getTranslations("position");
  const l = locale as Locale;
  const timeZone = getClubTimeZone();
  const name = history.name?.trim() || tStats("unnamed");
  const all = figureText(history.allTime, l);
  const query = {
    weeksPage: String(pages.weeksPage),
    monthsPage: String(pages.monthsPage),
    matchesPage: String(pages.matchesPage),
  };
  const pathname = `/players/${id}`;
  const without = (param: string) => {
    const q: Record<string, string> = {};
    for (const [k, v] of Object.entries(query)) if (k !== param && v !== "1") q[k] = v;
    return q;
  };
  const pagerLabels = (page: number, total: number, size: number) => ({
    nav: t("pagination"),
    previous: t("previous"),
    next: t("next"),
    pageOf: t("pageOf", { page, pages: Math.max(1, Math.ceil(total / size)) }),
  });
  const pageCount = (total: number, size: number) => Math.max(1, Math.ceil(total / size));

  const periodLabel = (kind: "week" | "month", key: string) => {
    if (kind === "week") {
      const w = parseIsoWeek(key);
      return w ? weekLabel(w, tRoot) : key;
    }
    const m = parseMonth(key);
    return m ? formatMonthLabel(m.year, m.month, l) : key;
  };

  const periodTable = (kind: "week" | "month", title: string, rows: PeriodRow[], paging: ReactNode) => (
    <section className="flex flex-col gap-3">
      <h2 className="font-heading text-2xl tracking-wide">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-base text-text-muted">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
          <table className="w-full min-w-[19rem] border-collapse">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className={`${HEAD} text-start`}>
                  {kind === "week" ? t("colWeek") : t("colMonth")}
                </th>
                <th scope="col" className={HEAD}>{t("colMatches")}</th>
                <th scope="col" className={HEAD}>{t("colTotal")}</th>
                <th scope="col" className={HEAD}>{t("colAvg")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const f = figureText({ matches: r.matches, totalHalves: r.totalHalves }, l);
                return (
                  <tr key={r.period} className="border-b border-border last:border-b-0">
                    <th scope="row" className="px-3 py-2 text-start text-base font-semibold">
                      <bdi>{periodLabel(kind, r.period)}</bdi>
                    </th>
                    <td className={CELL}><bdi dir="ltr">{f.matches}</bdi></td>
                    <td className={CELL}><bdi dir="ltr">{f.total}</bdi></td>
                    <td className={CELL}><bdi dir="ltr">{f.avg}</bdi></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {paging}
    </section>
  );

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-4xl min-w-0 flex-1 flex-col gap-8 px-4 py-8">
        <div className="flex flex-col gap-3">
          <BackLink
            href="/stats"
            className="inline-flex min-h-11 w-fit items-center rounded-lg px-1 font-semibold text-text-muted hover:text-text"
          >
            <span aria-hidden="true" className="me-2 rtl:rotate-180">‹</span>
            {t("back")}
          </BackLink>
          <h1 className="font-heading text-4xl tracking-wide text-accent-text [overflow-wrap:anywhere] sm:text-5xl">
            <ViewTransition name={`player-${id}`} share="morph" default="none">
              <span>{name}</span>
            </ViewTransition>
          </h1>
          <p className="text-base text-text-subtle">{t("sample")}</p>
        </div>

        <section aria-label={t("allTime")} className="flex flex-col gap-3">
          <h2 className="font-heading text-2xl tracking-wide">{t("allTime")}</h2>
          <dl className="grid grid-cols-3 gap-3">
            {(
              [
                [t("matches"), all.matches],
                [t("total"), all.total],
                [t("average"), all.avg],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col gap-1 rounded-2xl border border-border bg-surface p-4">
                <dt className="text-sm font-bold uppercase tracking-wide text-text-subtle">{label}</dt>
                <dd className="font-heading text-3xl tracking-wide">
                  <bdi dir="ltr">{value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
          {history.allTime ? (
            <p className="text-base text-text-muted">{t("matchesCount", { count: history.allTime.matches })}</p>
          ) : null}
        </section>

        {periodTable(
          "week",
          t("weeksTitle"),
          history.weeks.rows,
          <Pager
            pathname={pathname}
            query={without("weeksPage")}
            param="weeksPage"
            page={pages.weeksPage}
            pages={pageCount(history.weeks.total, WEEKS_PAGE_SIZE)}
            labels={pagerLabels(pages.weeksPage, history.weeks.total, WEEKS_PAGE_SIZE)}
          />,
        )}
        {periodTable(
          "month",
          t("monthsTitle"),
          history.months.rows,
          <Pager
            pathname={pathname}
            query={without("monthsPage")}
            param="monthsPage"
            page={pages.monthsPage}
            pages={pageCount(history.months.total, MONTHS_PAGE_SIZE)}
            labels={pagerLabels(pages.monthsPage, history.months.total, MONTHS_PAGE_SIZE)}
          />,
        )}

        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-2xl tracking-wide">{t("matchesTitle")}</h2>
          {history.matches.rows.length === 0 ? (
            <p className="text-base text-text-muted">{t("empty")}</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
              <table className="w-full min-w-[26rem] border-collapse">
                <caption className="sr-only">{t("matchesTitle")}</caption>
                <thead>
                  <tr className="border-b border-border">
                    <th scope="col" className={`${HEAD} text-start`}>{t("colDate")}</th>
                    <th scope="col" className={`${HEAD} text-start`}>{t("colPosition")}</th>
                    <th scope="col" className={HEAD}>{t("colScore")}</th>
                    <th scope="col" className={HEAD}>{t("colRunning")}</th>
                  </tr>
                </thead>
                <tbody>
                  {history.matches.rows.map((r) => (
                    <tr key={r.matchId} className="border-b border-border last:border-b-0">
                      <th scope="row" className="px-3 py-2 text-start text-base font-semibold">
                        <bdi>{formatKickoff(r.kickoffAt, l, timeZone)}</bdi>
                      </th>
                      <td className="px-3 py-2 text-start text-base">{tPos(r.position)}</td>
                      <td className={CELL}><bdi dir="ltr">{formatScore(r.scoreHalves, l)}</bdi></td>
                      <td className={CELL}><bdi dir="ltr">{formatScore(r.runningHalves, l)}</bdi></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager
            pathname={pathname}
            query={without("matchesPage")}
            param="matchesPage"
            page={pages.matchesPage}
            pages={pageCount(history.matches.total, MATCHES_PAGE_SIZE)}
            labels={pagerLabels(pages.matchesPage, history.matches.total, MATCHES_PAGE_SIZE)}
          />
        </section>
      </main>
    </PageTransition>
  );
}
