import { getTranslations } from "next-intl/server";
import { BackLink } from "@/components/direction-links";
import { PageTransition } from "@/components/page-transition";

export default async function NotFound() {
  const t = await getTranslations("notFound");

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-4 px-4 py-12 text-center">
        <h1 className="font-heading text-4xl tracking-wide text-text sm:text-6xl">
          {t("title")}
        </h1>
        <p className="text-lg text-text-muted">{t("body")}</p>
        <BackLink
          href="/"
          className="inline-flex min-h-11 items-center rounded-lg bg-accent px-5 text-base font-semibold text-on-accent"
        >
          {t("home")}
        </BackLink>
      </main>
    </PageTransition>
  );
}
