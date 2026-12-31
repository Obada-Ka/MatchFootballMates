import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ForwardLink } from "@/components/direction-links";
import { ForbiddenNotice } from "@/components/forbidden-notice";
import { PageTransition } from "@/components/page-transition";
import { routing } from "@/i18n/routing";
import { requireUserOrRedirect } from "@/lib/auth/session";
import { can } from "@/server/authz/policy";

export default async function AdminPage({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const actor = await requireUserOrRedirect(locale);
  const t = await getTranslations("adminPage");
  const tMatches = await getTranslations("admin.matches");
  const tUsers = await getTranslations("adminUsers");
  const linkClass =
    "flex min-h-11 w-fit items-center rounded-lg border border-border bg-surface px-5 text-base font-semibold hover:bg-surface-2";

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-8">
        <h1 className="font-heading text-4xl tracking-wide text-accent-text">{t("title")}</h1>
        {can(actor, "match:manage", null) ? (
          <ForwardLink href="/admin/matches" className={linkClass}>
            {tMatches("link")}
          </ForwardLink>
        ) : (
          <ForbiddenNotice />
        )}
        {can(actor, "user:list", null) ? (
          <ForwardLink href="/admin/users" className={linkClass}>
            {tUsers("link")}
          </ForwardLink>
        ) : null}
      </main>
    </PageTransition>
  );
}
