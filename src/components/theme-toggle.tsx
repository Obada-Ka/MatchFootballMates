"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { parseTheme, THEME_COOKIE, THEMES, type Theme } from "@/lib/theme";

const ICONS: Record<Theme, React.ReactNode> = {
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  dark: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  system: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
};

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
}

function currentTheme(): Theme {
  return parseTheme(document.documentElement.dataset.theme);
}

function saveTheme(theme: Theme): void {
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
}

function serverTheme(): Theme {
  return "system";
}

export function ThemeToggle() {
  const t = useTranslations("theme");
  // <html data-theme> is the source of truth (rendered from the cookie).
  const active = useSyncExternalStore(subscribe, currentTheme, serverTheme);

  function apply(next: Theme) {
    saveTheme(next);
    const update = () => {
      document.documentElement.setAttribute("data-theme", next);
    };
    if (typeof document.startViewTransition === "function") {
      // Plain cross-fade: no transition types, so no directional slide.
      document.startViewTransition(update);
    } else {
      update();
    }
  }

  return (
    <div
      role="group"
      aria-label={t("label")}
      className="inline-flex rounded-lg border border-border bg-surface-2 p-1"
    >
      {THEMES.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={active === value}
          onClick={() => apply(value)}
          className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-base font-semibold text-text-muted hover:text-text aria-pressed:bg-accent aria-pressed:text-on-accent"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {ICONS[value]}
          </svg>
          {t(value)}
        </button>
      ))}
    </div>
  );
}
