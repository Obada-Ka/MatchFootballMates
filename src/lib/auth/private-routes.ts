import { LOCALES } from "@/i18n/routing";

const PRIVATE_SEGMENTS = ["me", "stats", "admin", "players"] as const;

const PRIVATE_ROUTE = new RegExp(
  `^/(${LOCALES.join("|")})/(?:${PRIVATE_SEGMENTS.join("|")})(?:/.*)?$`,
);

/** Returns the locale when `pathname` is a private route (/<locale>/me, /stats, ...). */
export function matchPrivateRoute(pathname: string): { locale: string } | null {
  const match = PRIVATE_ROUTE.exec(pathname);
  const locale = match?.[1];
  return locale ? { locale } : null;
}

const SESSION_COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

/** True when a request cookie name is the Auth.js session cookie (or one of its chunks). */
export function hasSessionCookie(cookieNames: readonly string[]): boolean {
  return cookieNames.some((name) =>
    SESSION_COOKIES.some((base) => name === base || name.startsWith(`${base}.`)),
  );
}

/** Request header the proxy sets with the current path and query for server layouts. */
export const PATH_HEADER = "x-mfm-path";
