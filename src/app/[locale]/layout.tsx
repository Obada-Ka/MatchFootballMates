import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Bebas_Neue, Cairo, Source_Sans_3 } from "next/font/google";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { localeDir, routing } from "@/i18n/routing";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import "../globals.css";

const bebas = Bebas_Neue({
  subsets: ["latin"],
  weight: "400",
  variable: "--f-bebas",
});
const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--f-source-sans",
});
const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "600", "800", "900"],
  variable: "--f-cairo",
});

/**
 * `<html data-theme>` is rendered from the `theme` cookie, so there is no flash.
 * Under Cache Components, reading `cookies()` in the root layout makes every
 * route below it a blocking, per-request render (no static shell). The
 * documented opt-in for that is `instant = false`. See the README.
 */
export const instant = false;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("title"), description: t("description") };
}

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const fonts =
    locale === "ar" ? cairo.variable : `${bebas.variable} ${sourceSans.variable}`;

  return (
    <html
      lang={locale}
      dir={localeDir(locale)}
      data-theme={theme}
      className={`${fonts} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-bg text-text">
        <NextIntlClientProvider>
          <SiteHeader />
          <div className="flex flex-1 flex-col">{children}</div>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
