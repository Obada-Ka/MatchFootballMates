import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { signOutAction } from "@/lib/auth/actions";
import { getActor } from "@/lib/auth/session";
import { can } from "@/server/authz/policy";
import { ForwardLink } from "./direction-links";
import { HeaderShell } from "./header-shell";
import { LanguageSwitcher } from "./language-switcher";
import { SignInLink } from "./sign-in-link";
import { ThemeToggle } from "./theme-toggle";

const NAV_BASE = "inline-flex min-h-11 items-center rounded-lg px-3 text-base font-semibold";
const NAV_LINK = `${NAV_BASE} text-text-muted hover:bg-surface-2 hover:text-text`;
/** Call to action: its own colours only, so NAV_LINK's grey text and hover cannot override them. */
const NAV_CTA = `${NAV_BASE} justify-center bg-accent text-on-accent shadow-sm transition-[filter,box-shadow] hover:brightness-95 hover:shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text`;

export async function SiteHeader() {
  const t = await getTranslations("nav");
  const tAuth = await getTranslations("auth");
  const locale = await getLocale();
  const actor = await getActor();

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
        {can(actor, "match:manage", null) ? (
          <ForwardLink href="/admin" className={NAV_LINK}>
            {t("admin")}
          </ForwardLink>
        ) : null}
      </nav>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <LanguageSwitcher signedIn={actor !== null} />
        <ThemeToggle />
        {actor ? (
          <div className="flex flex-col gap-1 lg:flex-row lg:items-center">
            <ForwardLink
              href="/me"
              aria-label={tAuth("signedInAs", { name: actor.name?.trim() || t("me") })}
              className={`${NAV_LINK} min-w-0 max-w-full lg:max-w-48`}
            >
              <span className="truncate">{actor.name?.trim() || t("me")}</span>
            </ForwardLink>
            <form action={signOutAction} className="flex">
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className={`${NAV_LINK} w-full`}>
                {tAuth("signOut")}
              </button>
            </form>
          </div>
        ) : (
          <SignInLink label={tAuth("signInWithGoogle")} className={NAV_CTA} />
        )}
      </div>
    </HeaderShell>
  );
}
