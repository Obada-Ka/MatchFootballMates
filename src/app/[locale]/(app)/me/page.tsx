import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PageTransition } from "@/components/page-transition";
import { isLocale, routing, type Locale } from "@/i18n/routing";
import { requireUserOrRedirect } from "@/lib/auth/session";
import { ForwardLink } from "@/components/direction-links";
import { figureText } from "@/components/stats/figure-text";
import { getDb } from "@/lib/db";
import { makeDeps } from "@/server/deps";
import { getMySummary } from "@/server/stats/history";
import { DisplayNameForm } from "./display-name-form";

export default async function MePage({ params }: PageProps<"/[locale]/me">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const actor = await requireUserOrRedirect(locale);
  const t = await getTranslations("me");
  const tRoles = await getTranslations("roles");
  const tLanguage = await getTranslations("language");
  const summary = await getMySummary(makeDeps(getDb()), actor);
  const periods = [
    { label: t("thisWeek"), f: figureText(summary.week, locale as Locale) },
    { label: t("thisMonth"), f: figureText(summary.month, locale as Locale) },
    { label: t("allTime"), f: figureText(summary.allTime, locale as Locale) },
  ];
  const saved = isLocale(actor.locale ?? undefined) ? actor.locale : null;

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
        <h1 className="font-heading text-4xl tracking-wide text-accent-text">{t("title")}</h1>
        {actor.name?.trim() ? null : (
          <p role="alert" className="rounded-lg border border-warn bg-surface-2 px-4 py-3 text-base text-warn-text">
            {t("nameRequired")}
          </p>
        )}
        <DisplayNameForm initialName={actor.name ?? ""} />
        <section aria-labelledby="my-stats" className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5">
          <h2 id="my-stats" className="font-heading text-2xl tracking-wide">{t("myStats")}</h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <td />
                  <th scope="col" className="px-1 py-2 text-end text-sm font-bold uppercase tracking-wide text-text-subtle">{t("statMatches")}</th>
                  <th scope="col" className="px-1 py-2 text-end text-sm font-bold uppercase tracking-wide text-text-subtle">{t("statTotal")}</th>
                  <th scope="col" className="px-1 py-2 text-end text-sm font-bold uppercase tracking-wide text-text-subtle">{t("statAvg")}</th>
                </tr>
              </thead>
              <tbody>
                {periods.map(({ label, f }) => (
                  <tr key={label} className="border-b border-border last:border-b-0">
                    <th scope="row" className="px-1 py-2 text-start text-base font-semibold">{label}</th>
                    <td className="px-1 py-2 text-end text-base tabular-nums"><bdi dir="ltr">{f.matches}</bdi></td>
                    <td className="px-1 py-2 text-end text-base tabular-nums"><bdi dir="ltr">{f.total}</bdi></td>
                    <td className="px-1 py-2 text-end text-base tabular-nums"><bdi dir="ltr">{f.avg}</bdi></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ForwardLink
            href={`/players/${actor.id}`}
            className="inline-flex min-h-11 w-fit items-center rounded-lg border border-border px-4 font-semibold hover:bg-surface-2"
          >
            {t("fullHistory")}
          </ForwardLink>
        </section>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-base">
          <dt className="text-text-muted">{t("role")}</dt>
          <dd className="text-text">{tRoles(actor.role)}</dd>
          <dt className="text-text-muted">{t("language")}</dt>
          <dd className="text-text">
            {saved ? tLanguage(saved as "de" | "en" | "ar") : t("languageNotSet")}
          </dd>
        </dl>
      </main>
    </PageTransition>
  );
}
