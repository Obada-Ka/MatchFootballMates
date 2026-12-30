"use client";

import { useId, useState } from "react";
import { usePathname } from "@/i18n/navigation";

/**
 * Sticky header frame. Below 768 px the panel (nav and controls, rendered once
 * by the server component `SiteHeader`) collapses behind a menu button.
 */
export function HeaderShell({
  brand,
  menuLabel,
  closeLabel,
  children,
}: {
  brand: React.ReactNode;
  menuLabel: string;
  closeLabel: string;
  children: React.ReactNode;
}) {
  // The panel is open for one pathname only, so navigating closes it.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const panelId = useId();
  const pathname = usePathname();
  const open = openFor === pathname;

  return (
    <header
      style={{ viewTransitionName: "site-header" }}
      className="sticky top-0 z-50 border-b border-border bg-surface"
    >
      <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 px-4">
        {brand}
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border px-3 text-base font-semibold text-text lg:hidden"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpenFor(open ? null : pathname)}
        >
          {open ? closeLabel : menuLabel}
        </button>
        <div
          id={panelId}
          className={`${open ? "flex" : "hidden"} w-full flex-col gap-4 pb-4 lg:flex lg:w-auto lg:flex-row lg:items-center lg:gap-6 lg:pb-0`}
        >
          {children}
        </div>
      </div>
    </header>
  );
}
