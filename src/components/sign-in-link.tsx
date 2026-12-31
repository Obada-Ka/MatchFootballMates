"use client";

import { useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname } from "@/i18n/navigation";
import { ForwardLink } from "@/components/direction-links";

/**
 * Link to the login page that returns to the current page afterwards. It is a
 * client component because the header layout persists across navigations, so the
 * current path cannot be rendered by the server.
 */
export function SignInLink({ label, className }: { label: string; className: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const callbackUrl = `/${locale}${pathname === "/" ? "" : pathname}${search ? `?${search}` : ""}`;

  return (
    <ForwardLink href={{ pathname: "/login", query: { callbackUrl } }} className={className}>
      {label}
    </ForwardLink>
  );
}
