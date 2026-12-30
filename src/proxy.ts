import createMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";

const handleI18nRouting = createMiddleware(routing);

export default function proxy(request: Parameters<typeof handleI18nRouting>[0]) {
  // TODO(step 3): when the user is signed in, prefer users.locale over the
  // NEXT_LOCALE cookie and Accept-Language (read the session here).
  // TODO(step 3): redirect unauthenticated users away from private routes.
  return handleI18nRouting(request);
}

export const config = {
  // Skip api, _next, _vercel and files with an extension.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
