import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import {
  hasSessionCookie,
  matchPrivateRoute,
  PATH_HEADER,
} from "@/lib/auth/private-routes";

const handleI18nRouting = createMiddleware(routing);

/**
 * 1. Private routes without an Auth.js session cookie go to the login page.
 *    This is a convenience only (no DB call): layouts and actions do the real check.
 * 2. Everything else goes through next-intl. The current path and query are added
 *    to the request headers first, so next-intl forwards them to server components.
 * The saved language (users.locale) is applied via the NEXT_LOCALE cookie, set
 * after sign-in and by the language switcher; the proxy never reads the DB.
 */
export default function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const pathWithQuery = pathname + search;

  const privateRoute = matchPrivateRoute(pathname);
  if (privateRoute && !hasSessionCookie(request.cookies.getAll().map((c) => c.name))) {
    const login = new URL(`/${privateRoute.locale}/login`, request.url);
    login.searchParams.set("callbackUrl", pathWithQuery);
    return NextResponse.redirect(login);
  }

  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, pathWithQuery);
  // Build next-intl's copy from the URL, not from `request`: a Request built from
  // another one takes over its body, and on Netlify (proxy as edge function) the
  // server action behind it then gets an empty form ("Unexpected end of form").
  // next-intl only reads the URL, headers and cookies.
  return handleI18nRouting(new NextRequest(request.url, { headers, method: request.method }));
}

export const config = {
  // Skip api, _next, _vercel and files with an extension.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
