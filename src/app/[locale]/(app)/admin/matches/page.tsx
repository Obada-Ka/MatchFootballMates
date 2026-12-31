import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { BackLink, ForwardLink } from "@/components/direction-links";
import { ForbiddenNotice } from "@/components/forbidden-notice";
import { SeatCount, StatusBadge } from "@/components/matches/parts";
import { PageTransition } from "@/components/page-transition";
import { routing, type Locale } from "@/i18n/routing";
import { requireUserOrRedirect } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getClubTimeZone } from "@/lib/env";
import { formatKickoff } from "@/lib/format";
import { can } from "@/server/authz/policy";
import { makeDeps } from "@/server/deps";
import { matchDisplayStatus } from "@/server/matches/display-status";
import { listAllMatches } from "@/server/matches/queries";
import { CancelMatchButton } from "./cancel-button";

export default async function AdminMatchesPage({ params }: PageProps<"/[locale]/admin/matches">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const actor = await requireUserOrRedirect(locale);
  const t = await getTranslations("admin.matches");
  const tStatus = await getTranslations("matchStatus");
  const tAdmin = await getTranslations("adminPage");
  const allowed = can(actor, "match:manage", null);

  const deps = makeDeps(getDb());
  const matches = allowed ? await listAllMatches(deps) : [];
  const now = deps.clock();
  const timeZone = getClubTimeZone();

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8">
        <BackLink
          href="/admin"
          className="inline-flex min-h-11 w-fit items-center font-semibold text-accent-text underline underline-offset-4"
        >
          {tAdmin("title")}
        </BackLink>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="font-heading text-4xl tracking-wide text-accent-text">{t("title")}</h1>
            <p className="text-base text-text-muted">{t("intro")}</p>
          </div>
          {allowed ? (
            <ForwardLink
              href="/admin/matches/new"
              className="inline-flex min-h-11 items-center rounded-lg bg-accent px-5 text-base font-semibold text-on-accent"
            >
              {t("new")}
            </ForwardLink>
          ) : null}
        </div>

        {!allowed ? (
          <ForbiddenNotice />
        ) : matches.length === 0 ? (
          <p className="rounded-2xl border border-border bg-surface p-6 text-base text-text-muted">{t("empty")}</p>
        ) : (
          <ul className="flex list-none flex-col gap-3">
            {matches.map((m) => {
              const status = matchDisplayStatus(m, m.seated, now);
              return (
                <li
                  key={m.id}
                  className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 md:flex-row md:items-center md:justify-between"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-lg font-semibold">
                      <bdi dir="ltr">{formatKickoff(m.kickoffAt, locale as Locale, timeZone)}</bdi>
                    </span>
                    <span className="text-base text-text-muted [overflow-wrap:anywhere]">{m.location}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm text-text-subtle">
                      {t("colSeats")}: <SeatCount seated={m.seated} capacity={m.capacity} />
                    </span>
                    <StatusBadge status={status} label={tStatus(status)} />
                    {m.status === "SCHEDULED" ? (
                      <>
                        <ForwardLink
                          href={`/admin/matches/${m.id}/edit`}
                          className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-base font-semibold hover:bg-surface-2"
                        >
                          {t("edit")}
                        </ForwardLink>
                        <CancelMatchButton matchId={m.id} />
                      </>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </PageTransition>
  );
}
