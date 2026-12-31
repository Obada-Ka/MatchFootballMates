import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { PageTransition } from "@/components/page-transition";
import { routing } from "@/i18n/routing";
import { safeCallbackUrl } from "@/lib/auth/callback-url";
import { getActor } from "@/lib/auth/session";
import { signInWithGoogle } from "./actions";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({
  params,
  searchParams,
}: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const query = await searchParams;
  const callbackUrl = safeCallbackUrl(first(query.callbackUrl), locale);
  if (await getActor()) redirect(callbackUrl);

  const t = await getTranslations("auth");
  const error = first(query.error);

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12">
        <h1 className="font-heading text-4xl tracking-wide text-accent-text">
          {t("loginTitle")}
        </h1>
        <p className="text-lg text-text-muted">{t("loginIntro")}</p>
        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-warn bg-surface-2 px-4 py-3 text-base text-warn-text"
          >
            {error === "AccessDenied" ? t("accessDenied") : t("genericError")}
          </p>
        ) : null}
        <form action={signInWithGoogle} className="flex">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
          <button
            type="submit"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-accent px-5 text-base font-semibold text-on-accent"
          >
            {t("signInWithGoogle")}
          </button>
        </form>
      </main>
    </PageTransition>
  );
}
