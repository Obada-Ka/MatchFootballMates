import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/direction-links";
import { ForbiddenNotice } from "@/components/forbidden-notice";
import { PageTransition } from "@/components/page-transition";
import { routing } from "@/i18n/routing";
import { requireUserOrRedirect } from "@/lib/auth/session";
import { getClubTimeZone } from "@/lib/env";
import { can } from "@/server/authz/policy";
import { MatchForm } from "../match-form";

export default async function NewMatchPage({ params }: PageProps<"/[locale]/admin/matches/new">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const actor = await requireUserOrRedirect(locale);
  const t = await getTranslations("admin.matches");

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
        <BackLink
          href="/admin/matches"
          className="inline-flex min-h-11 w-fit items-center font-semibold text-accent-text underline underline-offset-4"
        >
          {t("back")}
        </BackLink>
        <h1 className="font-heading text-4xl tracking-wide text-accent-text">{t("newTitle")}</h1>
        {can(actor, "match:manage", null) ? (
          <MatchForm
            timeZone={getClubTimeZone()}
            initial={{ kickoff: "", location: "", capacity: 10, notes: "" }}
          />
        ) : (
          <ForbiddenNotice />
        )}
      </main>
    </PageTransition>
  );
}
