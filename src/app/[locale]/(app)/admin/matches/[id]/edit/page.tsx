import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/direction-links";
import { ForbiddenNotice } from "@/components/forbidden-notice";
import { PageTransition } from "@/components/page-transition";
import { routing } from "@/i18n/routing";
import { requireUserOrRedirect } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getClubTimeZone } from "@/lib/env";
import { utcToLocalInput } from "@/lib/time";
import { can } from "@/server/authz/policy";
import { makeDeps } from "@/server/deps";
import { getMatchDetail } from "@/server/matches/queries";
import { MatchForm } from "../../match-form";

export default async function EditMatchPage({
  params,
}: PageProps<"/[locale]/admin/matches/[id]/edit">) {
  const { locale, id } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const actor = await requireUserOrRedirect(locale);
  const t = await getTranslations("admin.matches");
  const tErrors = await getTranslations("errors");
  const allowed = can(actor, "match:manage", null);
  const deps = makeDeps(getDb());
  const match = allowed ? await getMatchDetail(deps, id, { includeNames: false }) : null;
  if (allowed && !match) notFound();
  const timeZone = getClubTimeZone();

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
        <BackLink
          href="/admin/matches"
          className="inline-flex min-h-11 w-fit items-center font-semibold text-accent-text underline underline-offset-4"
        >
          {t("back")}
        </BackLink>
        <h1 className="font-heading text-4xl tracking-wide text-accent-text">{t("editTitle")}</h1>
        {!match ? (
          <ForbiddenNotice />
        ) : match.status === "CANCELLED" ? (
          <p role="alert" className="rounded-lg border border-warn bg-surface-2 px-4 py-3 text-base text-warn-text">
            {tErrors("MATCH_CANCELLED")}
          </p>
        ) : (
          <MatchForm
            timeZone={timeZone}
            matchId={match.id}
            frozen={match.kickoffAt.getTime() <= deps.clock().getTime()}
            initial={{
              kickoff: utcToLocalInput(match.kickoffAt, timeZone),
              location: match.location,
              capacity: match.capacity,
              notes: match.notes ?? "",
            }}
          />
        )}
      </main>
    </PageTransition>
  );
}
