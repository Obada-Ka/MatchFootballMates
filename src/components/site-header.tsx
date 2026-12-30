import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ForwardLink } from "./direction-links";
import { HeaderShell } from "./header-shell";
import { LanguageSwitcher } from "./language-switcher";
import { ThemeToggle } from "./theme-toggle";

const NAV_LINK =
  "inline-flex min-h-11 items-center rounded-lg px-3 text-base font-semibold text-text-muted hover:bg-surface-2 hover:text-text";

export async function SiteHeader() {
  const t = await getTranslations("nav");

  return (
    <HeaderShell
      menuLabel={t("menu")}
      closeLabel={t("close")}
      brand={
        <Link
          href="/"
          className="inline-flex min-h-11 min-w-0 items-center font-heading text-xl tracking-wide text-accent-text sm:text-2xl"
        >
          MatchFootballMates
        </Link>
      }
    >
      <nav className="flex flex-col gap-1 lg:flex-row lg:items-center">
        <ForwardLink href="/matches" className={NAV_LINK}>
          {t("matches")}
        </ForwardLink>
        <ForwardLink href="/stats" className={NAV_LINK}>
          {t("stats")}
        </ForwardLink>
      </nav>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <LanguageSwitcher />
        <ThemeToggle />
        {/* TODO(step 3): sign-in / account button goes here. */}
      </div>
    </HeaderShell>
  );
}
