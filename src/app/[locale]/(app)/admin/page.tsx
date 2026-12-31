import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PageTransition } from "@/components/page-transition";
import { routing } from "@/i18n/routing";
import { requireUserOrRedirect } from "@/lib/auth/session";
import { assertCan } from "@/server/authz/policy";
import { isDomainError } from "@/server/errors";

export default async function AdminPage({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const actor = await requireUserOrRedirect(locale);
  const t = await getTranslations("adminPage");

  let allowed = true;
  try {
    assertCan(actor, "match:manage", null);
  } catch (e) {
    if (!isDomainError(e) || e.code !== "FORBIDDEN") throw e;
    allowed = false;
  }

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-8">
        <h1 className="font-heading text-4xl tracking-wide text-accent-text">{t("title")}</h1>
        {allowed ? (
          <p className="text-lg text-text-muted">{t("comingSoon")}</p>
        ) : (
          <p role="alert" className="rounded-lg border border-warn bg-surface-2 px-4 py-3 text-base text-warn-text">
            {t("forbidden")}
          </p>
        )}
      </main>
    </PageTransition>
  );
}
