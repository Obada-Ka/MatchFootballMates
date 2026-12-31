import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense, ViewTransition } from "react";
import { MatchCard } from "@/components/matches/match-card";
import { PageTransition } from "@/components/page-transition";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getClubTimeZone } from "@/lib/env";
import { makeDeps } from "@/server/deps";
import { listUpcomingMatches } from "@/server/matches/queries";

const PAGE_SIZE = 20;

function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export default async function MatchesPage({
  params,
  searchParams,
}: PageProps<"/[locale]/matches">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const page = parsePage((await searchParams).page);
  const t = await getTranslations("matches");
  const timeZone = getClubTimeZone();

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8">
        <header className="flex flex-col gap-1">
          <h1 className="font-heading text-4xl tracking-wide text-accent-text sm:text-5xl">
            {t("title")}
          </h1>
          <p className="text-base text-text-subtle">{t("timesIn", { zone: timeZone })}</p>
        </header>
        <Suspense
          fallback={
            <ViewTransition exit="slide-down" default="none">
              <MatchListSkeleton />
            </ViewTransition>
          }
        >
          <ViewTransition enter="slide-up" default="none">
            <MatchList locale={locale} page={page} timeZone={timeZone} />
          </ViewTransition>
        </Suspense>
      </main>
    </PageTransition>
  );
}

async function MatchList({
  locale,
  page,
  timeZone,
}: {
  locale: string;
  page: number;
  timeZone: string;
}) {
  const t = await getTranslations("matches");
  const actor = await getActor();
  const deps = makeDeps(getDb());
  const { items, total } = await listUpcomingMatches(deps, {
    page,
    pageSize: PAGE_SIZE,
    viewerId: actor?.id,
  });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (page > pages) redirect(`/${locale}/matches${pages > 1 ? `?page=${pages}` : ""}`);
  const now = deps.clock();

  return (
    <section className="flex flex-col gap-6">
      <p role="status" className="text-lg font-semibold text-text-muted">
        {t("found", { count: total })}
      </p>
      {items.length === 0 ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-8 text-center">
          <h2 className="font-heading text-3xl tracking-wide">{t("emptyTitle")}</h2>
          <p className="text-base text-text-muted">{t("emptyBody")}</p>
        </div>
      ) : (
        <ul className="grid list-none gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((match) => (
            <li key={match.id} className="flex min-w-0 flex-col [&>article]:flex-1">
              <MatchCard match={match} now={now} timeZone={timeZone} signedIn={actor !== null} />
            </li>
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav aria-label={t("pagination")} className="flex flex-wrap items-center justify-between gap-3">
          {page > 1 ? (
            <Link
              href={{ pathname: "/matches", query: { page: page - 1 } }}
              className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold hover:bg-surface-2"
            >
              {t("previous")}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-base text-text-muted">{t("pageOf", { page, pages })}</span>
          {page < pages ? (
            <Link
              href={{ pathname: "/matches", query: { page: page + 1 } }}
              className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold hover:bg-surface-2"
            >
              {t("next")}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </section>
  );
}

function MatchListSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6">
      <div className="h-7 w-48 rounded-lg bg-surface-2" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex h-56 flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
            <div className="h-4 w-24 rounded bg-surface-2" />
            <div className="h-9 w-20 rounded bg-surface-2" />
            <div className="h-4 w-40 rounded bg-surface-2" />
            <div className="mt-auto h-2 w-full rounded-full bg-surface-2" />
          </div>
        ))}
      </div>
    </div>
  );
}
