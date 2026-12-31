import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/direction-links";
import { ForbiddenNotice } from "@/components/forbidden-notice";
import { PageTransition } from "@/components/page-transition";
import { Pager } from "@/components/stats/pager";
import { routing, type Locale } from "@/i18n/routing";
import { requireUserOrRedirect } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { formatKickoff } from "@/lib/format";
import { getClubTimeZone } from "@/lib/env";
import { can } from "@/server/authz/policy";
import { makeDeps } from "@/server/deps";
import { listUsers, type UserList } from "@/server/users/queries";
import { RoleForm } from "./role-form";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const HEAD = "px-3 py-2 text-sm font-bold uppercase tracking-wide text-text-subtle text-start";
const BADGE =
  "inline-flex min-h-8 items-center rounded-full border border-border bg-surface-2 px-3 text-sm font-semibold";

export default async function AdminUsersPage({
  params,
  searchParams,
}: PageProps<"/[locale]/admin/users">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const actor = await requireUserOrRedirect(locale);
  const sp = await searchParams;
  const t = await getTranslations("adminUsers");
  const tAdmin = await getTranslations("adminPage");
  const tRoles = await getTranslations("roles");
  const tStats = await getTranslations("stats");

  const q = first(sp.q)?.trim().slice(0, 100) ?? "";
  const pageNum = Number(first(sp.page));
  const page = Number.isInteger(pageNum) && pageNum >= 1 ? pageNum : 1;
  const allowed = can(actor, "user:list", null);
  const list: UserList | null = allowed
    ? await listUsers(makeDeps(getDb()), actor, { page, q })
    : null;
  const timeZone = getClubTimeZone();
  const pages = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1;

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-5xl min-w-0 flex-1 flex-col gap-6 px-4 py-8">
        <BackLink
          href="/admin"
          className="inline-flex min-h-11 w-fit items-center font-semibold text-accent-text underline underline-offset-4"
        >
          {tAdmin("title")}
        </BackLink>
        <header className="flex flex-col gap-1">
          <h1 className="font-heading text-4xl tracking-wide text-accent-text">{t("title")}</h1>
          <p className="text-base text-text-muted">{t("intro")}</p>
        </header>

        {!list ? (
          <ForbiddenNotice />
        ) : (
          <>
            <form method="get" role="search" className="flex flex-col gap-3 sm:flex-row">
              <label htmlFor="user-search" className="sr-only">
                {t("searchLabel")}
              </label>
              <input
                id="user-search"
                name="q"
                type="search"
                defaultValue={q}
                maxLength={100}
                placeholder={t("searchPlaceholder")}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface-2 px-3 text-base text-text"
              />
              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-5 text-base font-semibold text-on-accent"
              >
                {t("search")}
              </button>
            </form>
            <p className="text-base text-text-muted">{t("found", { count: list.total })}</p>

            {list.rows.length === 0 ? (
              <p className="rounded-2xl border border-border bg-surface p-6 text-base text-text-muted">
                {t("empty")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
                <table className="w-full border-collapse text-start max-md:block">
                  <caption className="sr-only">{t("tableLabel")}</caption>
                  <thead className="max-md:sr-only">
                    <tr className="border-b border-border">
                      <th scope="col" className={HEAD}>{t("colName")}</th>
                      <th scope="col" className={HEAD}>{t("colEmail")}</th>
                      <th scope="col" className={HEAD}>{t("colRole")}</th>
                      <th scope="col" className={HEAD}>{t("colJoined")}</th>
                      <th scope="col" className={HEAD}>{t("colChange")}</th>
                    </tr>
                  </thead>
                  <tbody className="max-md:block">
                    {list.rows.map((u) => {
                      const label = u.name?.trim() || u.email;
                      const isSelf = u.id === actor.id;
                      return (
                        <tr
                          key={u.id}
                          className="border-b border-border last:border-b-0 max-md:flex max-md:flex-col max-md:gap-2 max-md:p-4"
                        >
                          <th scope="row" className="px-3 py-2 text-start text-base font-semibold [overflow-wrap:anywhere] md:max-w-48">
                            {u.name?.trim() || t("unnamed")}
                          </th>
                          <td className="px-3 py-2 text-base text-text-muted [overflow-wrap:anywhere] md:max-w-60">
                            <span className="text-sm font-bold uppercase tracking-wide text-text-subtle md:hidden">
                              {t("colEmail")}:{" "}
                            </span>
                            <bdi>{u.email}</bdi>
                          </td>
                          <td className="px-3 py-2">
                            <span className={BADGE}>{tRoles(u.role)}</span>
                          </td>
                          <td className="px-3 py-2 text-base text-text-muted">
                            <span className="text-sm font-bold uppercase tracking-wide text-text-subtle md:hidden">
                              {t("colJoined")}:{" "}
                            </span>
                            <bdi>{formatKickoff(u.createdAt, locale as Locale, timeZone)}</bdi>
                          </td>
                          <td className="px-3 py-2 md:min-w-64">
                            {isSelf ? (
                              <span className="inline-flex min-h-11 items-center text-base font-semibold text-accent-text">
                                {t("thisIsYou")}
                              </span>
                            ) : (
                              <RoleForm userId={u.id} userLabel={label} currentRole={u.role} />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <Pager
              pathname="/admin/users"
              query={q ? { q } : {}}
              param="page"
              page={list.page}
              pages={pages}
              labels={{
                nav: tStats("pagination"),
                previous: tStats("previous"),
                next: tStats("next"),
                pageOf: tStats("pageOf", { page: list.page, pages }),
              }}
            />
          </>
        )}
      </main>
    </PageTransition>
  );
}
