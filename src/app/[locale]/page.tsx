import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PageTransition } from "@/components/page-transition";
import { routing } from "@/i18n/routing";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("home");

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-4 px-4 py-12 text-center">
        <h1 className="max-w-full font-heading text-[clamp(2rem,9vw,4.5rem)] leading-tight tracking-wide text-accent-text [overflow-wrap:anywhere]">
          {t("title")}
        </h1>
        <p className="text-lg text-text-muted">{t("subtitle")}</p>
      </main>
    </PageTransition>
  );
}
