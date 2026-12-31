"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useId, useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { isLocale, LOCALES } from "@/i18n/routing";
import { saveLocale } from "@/lib/auth/actions";

export function LanguageSwitcher({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("language");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const id = useId();

  function onChange(next: string) {
    if (!isLocale(next)) return;
    const query = Object.fromEntries(searchParams.entries());
    // next-intl sets the NEXT_LOCALE cookie when the locale changes.
    // Signed-in users also save the choice to users.locale. Fire and forget:
    // navigation does not wait for it.
    if (signedIn) void saveLocale(next).catch(() => undefined);
    startTransition(() => {
      router.replace({ pathname, query }, { locale: next });
    });
  }

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-base text-text-muted">
        {t("label")}
      </label>
      <select
        id={id}
        value={locale}
        disabled={pending}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 rounded-lg border border-border bg-surface-2 px-3 text-base text-text"
      >
        {LOCALES.map((l) => (
          <option key={l} value={l} lang={l}>
            {t(l)}
          </option>
        ))}
      </select>
    </div>
  );
}
