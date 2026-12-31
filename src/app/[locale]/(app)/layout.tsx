import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { routing } from "@/i18n/routing";
import { currentPath, requireUserOrRedirect } from "@/lib/auth/session";

/** Private area: a signed-in user with a display name. Pages here are never public. */
export default async function AppLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const actor = await requireUserOrRedirect(locale);
  if (!actor.name?.trim()) {
    const path = (await currentPath(locale)).split("?")[0];
    if (path !== `/${locale}/me`) redirect(`/${locale}/me`);
  }
  return children;
}
