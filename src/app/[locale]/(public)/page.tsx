import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ForwardLink } from "@/components/direction-links";
import { MatchCard } from "@/components/matches/match-card";
import { SeatBar, SeatCount, StatusBadge } from "@/components/matches/parts";
import { PageTransition } from "@/components/page-transition";
import { Reveal } from "@/components/reveal";
import { Link } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { getActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getClubTimeZone } from "@/lib/env";
import { formatKickoffParts, formatScore, intlLocale } from "@/lib/format";
import { makeDeps } from "@/server/deps";
import { matchDisplayStatus } from "@/server/matches/display-status";
import { getNextMatches } from "@/server/matches/queries";

const PILL =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-bold transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:transform-none";
const DISPLAY =
  "font-heading leading-[0.95] tracking-wide rtl:font-extrabold rtl:leading-[1.3] rtl:tracking-normal";

/** Pitch outline. `pathLength=1` lets one dash pattern draw every shape. */
function PitchLines() {
  return (
    <svg
      viewBox="0 0 1440 640"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full text-accent-text opacity-20"
    >
      <g fill="none" stroke="currentColor" strokeWidth="2">
        <rect className="pitch-line" pathLength={1} x="120" y="60" width="1200" height="520" rx="4" />
        <line className="pitch-line" pathLength={1} x1="720" y1="60" x2="720" y2="580" />
        <circle className="pitch-line" pathLength={1} cx="720" cy="320" r="92" />
        <rect className="pitch-line" pathLength={1} x="120" y="200" width="150" height="240" />
        <rect className="pitch-line" pathLength={1} x="1170" y="200" width="150" height="240" />
      </g>
    </svg>
  );
}

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("landing");
  const tStatus = await getTranslations("matchStatus");
  const tAuth = await getTranslations("auth");
  const actor = await getActor();
  const deps = makeDeps(getDb());
  const timeZone = getClubTimeZone();
  const now = deps.clock();
  const matches = await getNextMatches(deps, 4);
  const next = matches[0];

  const nextParts = next ? formatKickoffParts(next.kickoffAt, locale as Locale, timeZone) : null;
  const nextStatus = next ? matchDisplayStatus(next, next.seated, now) : null;

  const steps = [
    { n: "01", title: t("step1Title"), body: t("step1Body") },
    { n: "02", title: t("step2Title"), body: t("step2Body") },
    { n: "03", title: t("step3Title"), body: t("step3Body") },
  ];
  const nf = new Intl.NumberFormat(intlLocale(locale as Locale), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  // Made-up sample rows: matches, total in half points.
  const sample = [
    { n: 2, halves: 28 },
    { n: 2, halves: 27 },
    { n: 1, halves: 15 },
  ];

  return (
    <PageTransition>
      <main className="flex flex-1 flex-col">
        <section className="relative overflow-hidden">
          <PitchLines />
          <div className="relative mx-auto flex w-full max-w-6xl flex-wrap items-center gap-12 px-4 py-14 sm:py-20 lg:py-24">
            <div className="flex min-w-0 flex-[1_1_20rem] flex-col items-start gap-6">
              <p
                className="rise inline-flex min-h-9 max-w-full items-center gap-3 rounded-full bg-surface-2 px-4 text-sm font-bold uppercase tracking-wide text-accent-text rtl:tracking-normal"
                style={{ "--i": 1 } as React.CSSProperties}
              >
                <span className="live-dot size-2 shrink-0 rounded-full bg-accent-text" />
                <span className="min-w-0">
                  {nextParts ? (
                    <>
                      {t("badge")} · {nextParts.day} <bdi dir="ltr">{nextParts.time}</bdi>
                    </>
                  ) : (
                    t("badgeNone")
                  )}
                </span>
              </p>
              <h1
                className={`rise ${DISPLAY} text-[clamp(3.25rem,10vw,6.5rem)] rtl:text-[clamp(2.5rem,7vw,4.5rem)]`}
                style={{ "--i": 2 } as React.CSSProperties}
              >
                {t("headlineA")}
                <br />
                <span className="text-accent-text">{t("headlineB")}</span>
              </h1>
              <p
                className="rise max-w-xl text-lg leading-relaxed text-text-muted sm:text-xl"
                style={{ "--i": 3 } as React.CSSProperties}
              >
                {t("lead")}
              </p>
              <div className="rise flex flex-wrap gap-3" style={{ "--i": 4 } as React.CSSProperties}>
                <ForwardLink href="/matches" className={`${PILL} bg-accent text-on-accent`}>
                  {t("ctaMatches")}
                  <Arrow />
                </ForwardLink>
                {actor ? null : (
                  <Link
                    href={{ pathname: "/login", query: { callbackUrl: `/${locale}` } }}
                    className={`${PILL} border border-border bg-surface text-text`}
                  >
                    {tAuth("signInWithGoogle")}
                  </Link>
                )}
              </div>
            </div>

            <div
              className="rise min-w-0 flex-[1_1_20rem] rounded-3xl border border-border bg-linear-to-br from-surface to-surface-2 p-6 shadow-xl sm:max-w-md sm:p-7"
              style={{ "--i": 5 } as React.CSSProperties}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-bold uppercase tracking-wide text-text-subtle rtl:tracking-normal">
                  {t("nextMatch")}
                </span>
                {nextStatus ? <StatusBadge status={nextStatus} label={tStatus(nextStatus)} /> : null}
              </div>
              {next && nextParts && nextStatus ? (
                <>
                  <p className={`${DISPLAY} mt-4 text-4xl sm:text-5xl rtl:text-4xl`}>
                    {nextParts.day} · <bdi dir="ltr">{nextParts.time}</bdi>
                  </p>
                  <p className="mt-1 text-lg text-text-muted [overflow-wrap:anywhere]">{next.location}</p>
                  <div className="mt-6 flex items-center justify-between gap-3 font-bold">
                    <span>{t("seatsTaken")}</span>
                    <span className="text-accent-text">
                      <SeatCount seated={next.seated} capacity={next.capacity} />
                    </span>
                  </div>
                  <div className="mt-2">
                    <SeatBar seated={next.seated} capacity={next.capacity} status={nextStatus} size="lg" />
                  </div>
                  <p className="mt-3 text-sm text-text-subtle">
                    {t("seatsLeft", { count: Math.max(0, next.capacity - next.seated) })} · {t("waitlistHint")}
                  </p>
                </>
              ) : (
                <div className="mt-4 flex flex-col gap-2">
                  <p className={`${DISPLAY} text-3xl`}>{t("nextEmptyTitle")}</p>
                  <p className="text-base text-text-muted">{t("nextEmptyBody")}</p>
                </div>
              )}
            </div>
          </div>
        </section>

        {matches.length > 0 ? (
          <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:py-16">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <h2 className={`${DISPLAY} text-4xl sm:text-5xl rtl:text-4xl`}>{t("matchesTitle")}</h2>
              <ForwardLink
                href="/matches"
                className="inline-flex min-h-11 items-center font-semibold text-accent-text underline underline-offset-4"
              >
                {t("allMatches")}
              </ForwardLink>
            </div>
            <ul className="grid list-none gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {matches.map((match, i) => (
                <li key={match.id} className="min-w-0">
                  <Reveal index={i} className="flex h-full flex-col [&>article]:flex-1">
                    <MatchCard match={match} now={now} timeZone={timeZone} signedIn={actor !== null} />
                  </Reveal>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="border-y border-border bg-surface-2">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:py-16">
            <h2 className={`${DISPLAY} mb-8 text-4xl sm:text-5xl rtl:text-4xl`}>{t("howTitle")}</h2>
            <ol className="grid list-none gap-4 md:grid-cols-3">
              {steps.map((s, i) => (
                <li key={s.n} className="min-w-0">
                  <Reveal index={i} className="h-full">
                    <div className="card-lift h-full rounded-2xl border border-border bg-surface p-6">
                      <p className={`${DISPLAY} text-6xl text-accent-text`}>
                        <bdi dir="ltr">{s.n}</bdi>
                      </p>
                      <h3 className="mt-3 text-xl font-bold">{s.title}</h3>
                      <p className="mt-2 text-base leading-relaxed text-text-muted">{s.body}</p>
                    </div>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:py-16">
          <div className="flex flex-wrap items-center gap-8 lg:gap-12">
            <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-4">
              <h2 className={`${DISPLAY} text-4xl sm:text-5xl rtl:text-4xl`}>{t("statsTitle")}</h2>
              <p className="max-w-lg text-lg leading-relaxed text-text-muted">{t("statsBody")}</p>
              <p className="text-base font-semibold text-text-subtle">{t("statsMembersOnly")}</p>
            </div>
            <Reveal className="min-w-0 flex-[1_1_22rem]">
              <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
                <table className="w-full border-collapse text-base">
                  <caption className="px-5 pt-4 text-start text-sm font-bold uppercase tracking-wide text-text-subtle rtl:tracking-normal">
                    {t("sample")}
                  </caption>
                  <thead>
                    <tr className="text-text-subtle">
                      <th scope="col" className="px-5 py-3 text-start font-semibold">{t("colPlayer")}</th>
                      <th scope="col" className="px-3 py-3 text-end font-semibold">{t("colMatches")}</th>
                      <th scope="col" className="px-3 py-3 text-end font-semibold">{t("colTotal")}</th>
                      <th scope="col" className="px-5 py-3 text-end font-semibold">{t("colAvg")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sample.map((row, i) => (
                      <tr key={i} className="border-t border-border">
                        <td className="px-5 py-3 text-start">{t("samplePlayer", { n: i + 1 })}</td>
                        <td className="px-3 py-3 text-end"><bdi dir="ltr">{row.n}</bdi></td>
                        <td className="px-3 py-3 text-end font-bold text-accent-text">
                          <bdi dir="ltr">{formatScore(row.halves, locale as Locale)}</bdi>
                        </td>
                        <td className="px-5 py-3 text-end">
                          <bdi dir="ltr">{nf.format(row.halves / 2 / row.n)}</bdi>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Reveal>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 pb-12 sm:pb-16">
          <Reveal>
            <div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-accent p-8 text-on-accent sm:p-12">
              <h2 className={`${DISPLAY} min-w-0 text-4xl sm:text-5xl rtl:text-4xl`}>{t("bandTitle")}</h2>
              <ForwardLink href="/matches" className={`${PILL} bg-on-accent text-accent`}>
                {t("bandCta")}
              </ForwardLink>
            </div>
          </Reveal>
        </section>

        <footer className="mt-auto border-t border-border">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-text-subtle">
            <span>
              <bdi dir="ltr" className="font-semibold">MatchFootballMates</bdi>
            </span>
            <span>{t("footer")}</span>
          </div>
        </footer>
      </main>
    </PageTransition>
  );
}

function Arrow() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      aria-hidden="true"
      className="rtl:-scale-x-100"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
