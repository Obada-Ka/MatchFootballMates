import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PageTransition } from "@/components/page-transition";
import { isLocale, routing } from "@/i18n/routing";
import { requireUserOrRedirect } from "@/lib/auth/session";
import { DisplayNameForm } from "./display-name-form";

export default async function MePage({ params }: PageProps<"/[locale]/me">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const actor = await requireUserOrRedirect(locale);
  const t = await getTranslations("me");
  const tRoles = await getTranslations("roles");
  const tLanguage = await getTranslations("language");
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
