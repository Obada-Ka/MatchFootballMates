import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense, ViewTransition } from "react";
import { ForwardLink } from "@/components/direction-links";
import { PageTransition } from "@/components/page-transition";
import { figureText } from "@/components/stats/figure-text";
import { Pager } from "@/components/stats/pager";
import { PeriodPicker } from "@/components/stats/period-picker";
import { routing, type Locale } from "@/i18n/routing";
import { requireUserOrRedirect } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getClubTimeZone } from "@/lib/env";
import { formatMonthLabel, weekLabel } from "@/lib/format";
import {
  currentIsoWeek,
  currentMonth,
  formatIsoWeek,
  formatMonth,
  monthOrDefault,
  nextIsoWeek,
  nextMonth,
  previousIsoWeek,
  previousMonth,
  weekOrDefault,
} from "@/lib/period";
import type { Actor } from "@/server/authz/policy";
import { makeDeps } from "@/server/deps";
import { getStatsTable } from "@/server/stats/queries";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parsePage(value: string | undefined): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

const HEAD = "px-3 py-2 text-sm font-bold uppercase tracking-wide text-text-subtle";
const CELL = "px-3 py-2 text-base";

export default async function StatsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/stats">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const actor = await requireUserOrRedirect(locale);
  const sp = await searchParams;
  const t = await getTranslations("stats");
  const tRoot = await getTranslations();

  const timeZone = getClubTimeZone();
  const deps = makeDeps(getDb());
  const now = deps.clock();
  // An invalid parameter falls back to the current week / month.
  const week = weekOrDefault(first(sp.week), currentIsoWeek(now, timeZone));
  const month = monthOrDefault(first(sp.month), currentMonth(now, timeZone));
  const page = parsePage(first(sp.page));

  const weekKey = formatIsoWeek(week);
  const monthKey = formatMonth(month);
  const target = (w: string, m: string) => ({
    pathname: "/stats",
    query: { week: w, month: m },
  });

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-6xl min-w-0 flex-1 flex-col gap-6 px-4 py-8">
        <header className="flex flex-col gap-2">
          <h1 className="font-heading text-4xl tracking-wide text-accent-text sm:text-5xl">{t("title")}</h1>
          <p className="max-w-prose text-base text-text-muted">{t("intro")}</p>
        </header>
        <div className="grid gap-4 sm:grid-cols-2">
          <PeriodPicker
            heading={t("weekPicker")}
            label={weekLabel(week, tRoot)}
            previous={target(formatIsoWeek(previousIsoWeek(week)), monthKey)}
            next={target(formatIsoWeek(nextIsoWeek(week)), monthKey)}
            previousLabel={t("previousWeek")}
            nextLabel={t("nextWeek")}
          />
          <PeriodPicker
            heading={t("monthPicker")}
            label={formatMonthLabel(month.year, month.month, locale as Locale)}
            previous={target(weekKey, formatMonth(previousMonth(month)))}
            next={target(weekKey, formatMonth(nextMonth(month)))}
            previousLabel={t("previousMonth")}
            nextLabel={t("nextMonth")}
          />
        </div>
        <Suspense
          fallback={
            <ViewTransition exit="slide-down" default="none">
              <div aria-hidden="true" className="h-64 rounded-2xl border border-border bg-surface" />
            </ViewTransition>
          }
        >
          <ViewTransition enter="slide-up" default="none">
            <StatsTable
              locale={locale as Locale}
              actor={actor}
              weekStart={week.mondayLocal}
              monthStart={month.firstLocal}
              weekKey={weekKey}
              monthKey={monthKey}
              page={page}
              timeZone={timeZone}
            />
          </ViewTransition>
        </Suspense>
      </main>
    </PageTransition>
  );
}

async function StatsTable({
  locale,
  actor,
  weekStart,
  monthStart,
  weekKey,
  monthKey,
  page,
  timeZone,
}: {
  locale: Locale;
  actor: Actor;
  weekStart: string;
  monthStart: string;
  weekKey: string;
  monthKey: string;
  page: number;
  timeZone: string;
}) {
  const t = await getTranslations("stats");
  const table = await getStatsTable(makeDeps(getDb()), actor, { weekStart, monthStart, page });
  const pages = Math.max(1, Math.ceil(table.total / table.pageSize));
  if (table.rows.length === 0 && page > 1) {
    redirect(`/${locale}/stats?week=${weekKey}&month=${monthKey}`);
  }

  if (table.rows.length === 0) {
    return (
      <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-8 text-center">
        <h2 className="font-heading text-3xl tracking-wide">{t("emptyTitle")}</h2>
        <p className="text-base text-text-muted">{t("emptyBody")}</p>
      </div>
    );
  }

  const offset = (page - 1) * table.pageSize;
  const num = "text-end tabular-nums";
  const groupHead = `${HEAD} border-s border-border text-center`;

  return (
    <section className="flex flex-col gap-4">
      {/* The table scrolls inside its own box; the first two columns stay put. */}
      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full min-w-[50rem] border-collapse text-start">
          <caption className="sr-only">{t("tableLabel")}</caption>
          <thead>
            <tr className="border-b border-border">
              <th rowSpan={2} scope="col" className={`${HEAD} sticky start-0 z-10 w-10 min-w-10 max-w-10 bg-surface text-start`}>
                {t("colRank")}
              </th>
              <th rowSpan={2} scope="col" className={`${HEAD} sticky start-10 z-10 min-w-32 bg-surface text-start`}>
                {t("colPlayer")}
              </th>
              <th colSpan={3} scope="colgroup" className={groupHead}>
                {t("groupWeek")}
              </th>
              <th colSpan={3} scope="colgroup" className={groupHead}>
                {t("groupMonth")}
              </th>
              <th colSpan={3} scope="colgroup" className={groupHead}>
                {t("groupAllTime")}
              </th>
            </tr>
            <tr className="border-b border-border">
              {[0, 1, 2].map((g) => (
                <GroupHeads key={g} t={t} />
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, i) => {
              const w = figureText(row.week, locale);
              const m = figureText(row.month, locale);
              const a = figureText(row.allTime, locale);
              const name = row.name?.trim() || t("unnamed");
              return (
                <tr key={row.playerId} className="border-b border-border last:border-b-0">
                  <td className="px-2 py-2 text-base sticky start-0 z-10 bg-surface text-text-subtle">
                    <bdi dir="ltr">{offset + i + 1}</bdi>
                  </td>
                  <th scope="row" className={`${CELL} sticky start-10 z-10 min-w-32 bg-surface text-start font-semibold`}>
                    <ForwardLink
                      href={`/players/${row.playerId}`}
                      aria-label={t("openHistory", { name })}
                      className="inline-flex min-h-11 items-center text-accent-text [overflow-wrap:anywhere] hover:underline"
                    >
                      <ViewTransition name={`player-${row.playerId}`} share="morph" default="none">
                        <span>{name}</span>
                      </ViewTransition>
                    </ForwardLink>
                  </th>
                  <td className={`${CELL} ${num} border-s border-border`}><bdi dir="ltr">{w.matches}</bdi></td>
                  <td className={`${CELL} ${num}`}><bdi dir="ltr">{w.total}</bdi></td>
                  <td className={`${CELL} ${num}`}><bdi dir="ltr">{w.avg}</bdi></td>
                  <td className={`${CELL} ${num} border-s border-border`}><bdi dir="ltr">{m.matches}</bdi></td>
                  <td className={`${CELL} ${num}`}><bdi dir="ltr">{m.total}</bdi></td>
                  <td className={`${CELL} ${num}`}><bdi dir="ltr">{m.avg}</bdi></td>
                  <td className={`${CELL} ${num} border-s border-border`}><bdi dir="ltr">{a.matches}</bdi></td>
                  <td className={`${CELL} ${num}`}><bdi dir="ltr">{a.total}</bdi></td>
                  <td className={`${CELL} ${num}`}><bdi dir="ltr">{a.avg}</bdi></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager
        pathname="/stats"
        query={{ week: weekKey, month: monthKey }}
        param="page"
        page={page}
        pages={pages}
        labels={{
          nav: t("pagination"),
          previous: t("previous"),
          next: t("next"),
          pageOf: t("pageOf", { page, pages }),
        }}
      />
      <p className="text-sm text-text-subtle">{t("sample", { zone: timeZone })}</p>
    </section>
  );
}

function GroupHeads({
  t,
}: {
  t: Awaited<ReturnType<typeof getTranslations<"stats">>>;
}) {
  return (
    <>
      <th scope="col" className={`${HEAD} border-s border-border text-end`}>{t("colMatches")}</th>
      <th scope="col" className={`${HEAD} text-end`}>{t("colTotal")}</th>
      <th scope="col" className={`${HEAD} text-end`}>{t("colAvg")}</th>
    </>
  );
}
