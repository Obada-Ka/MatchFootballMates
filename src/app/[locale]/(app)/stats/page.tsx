import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PageTransition } from "@/components/page-transition";
import { routing } from "@/i18n/routing";

export default async function StatsPage({ params }: PageProps<"/[locale]/stats">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("statsPage");

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-8">
        <h1 className="font-heading text-4xl tracking-wide text-accent-text">{t("title")}</h1>
        <p className="text-lg text-text-muted">{t("comingSoon")}</p>
      </main>
    </PageTransition>
  );
}
