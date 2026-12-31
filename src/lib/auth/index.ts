import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { cookies } from "next/headers";
import type { Role } from "@/generated/prisma/client";
import { isLocale } from "@/i18n/routing";
import { getDb } from "@/lib/db";
import { makeDeps } from "@/server/deps";
import { applyBootstrapRole } from "@/server/users/bootstrap";
import { isAllowedSignIn, mapGoogleProfile } from "./policy";

const THIRTY_DAYS = 30 * 24 * 60 * 60;
const LOCALE_COOKIE = "NEXT_LOCALE";

type AdapterArg = Parameters<typeof PrismaAdapter>[0];

/**
 * Lazy-init form: the config (and with it the Prisma client) is built on the
 * first request, so `next build` works with no database and no env vars.
 */
export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  // The generated Prisma 7 client is structurally what the adapter calls, but
  // its nominal type is not `@prisma/client`'s PrismaClient.
  adapter: PrismaAdapter(getDb() as unknown as AdapterArg),
  session: { strategy: "database", maxAge: THIRTY_DAYS },
  providers: [
    Google({
      profile: (profile) =>
        mapGoogleProfile({
          sub: profile.sub,
          email: profile.email,
          name: profile.name,
          picture: profile.picture,
        }),
    }),
  ],
  // Not localized: next-intl redirects /login to /<locale>/login and keeps the query.
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    signIn: ({ account, profile }) => isAllowedSignIn(account, profile),
    session: ({ session, user }) => {
      // Database sessions hand us the full users row, so the role is always set.
      if (!user.role) throw new Error("Session user has no role");
      session.user.id = user.id;
      session.user.role = user.role;
      session.user.locale = user.locale ?? null;
      session.user.name = user.name ?? null;
      return session;
    },
  },
  events: {
    createUser: async ({ user }) => {
      if (!user.id) return;
      await applyBootstrapRole(
        makeDeps(getDb()),
        user.id,
        user.email,
        process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL,
      );
    },
    // After sign-in, restore the saved language: the proxy cannot read the DB,
    // so it follows the NEXT_LOCALE cookie that next-intl already honours.
    signIn: async ({ user }) => {
      const saved = user.locale;
      if (!isLocale(saved ?? undefined)) return;
      try {
        (await cookies()).set(LOCALE_COOKIE, saved as string, {
          path: "/",
          sameSite: "lax",
          maxAge: 365 * 24 * 60 * 60,
        });
      } catch {
        // Cookies cannot be written outside a request scope; the switcher also saves it.
      }
    },
  },
}));

export type { Role };
