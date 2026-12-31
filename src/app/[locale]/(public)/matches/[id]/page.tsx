import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ViewTransition, type ReactNode } from "react";
import { BackLink } from "@/components/direction-links";
import { SeatBar, SeatCount, StatusBadge } from "@/components/matches/parts";
import { RegistrationActions, type RegistrationMode } from "@/components/matches/registration-actions";
import { RemovePlayerButton } from "@/components/matches/remove-player-button";
import { SignInToJoin } from "@/components/matches/sign-in-to-join";
import { ScoresSection } from "@/components/matches/scores-section";
import { PageTransition } from "@/components/page-transition";
import { routing, type Locale } from "@/i18n/routing";
import { getActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getClubTimeZone } from "@/lib/env";
import { formatKickoff } from "@/lib/format";
import { can } from "@/server/authz/policy";
import { makeDeps } from "@/server/deps";
import { matchDisplayStatus } from "@/server/matches/display-status";
import { getMatchDetail, type PlayerEntry } from "@/server/matches/queries";

export default async function MatchPage({ params }: PageProps<"/[locale]/matches/[id]">) {
  const { locale, id } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("matches");
  const tStatus = await getTranslations("matchStatus");
  const tReg = await getTranslations("registration");
  const actor = await getActor();
  const deps = makeDeps(getDb());
  // Names are only read from the database for signed-in viewers, so an
  // anonymous response never contains them (see getMatchDetail).
  const match = await getMatchDetail(deps, id, {
    viewerId: actor?.id,
    includeNames: actor !== null,
  });
  if (!match) notFound();

  const timeZone = getClubTimeZone();
  const status = matchDisplayStatus(match, match.seated, deps.clock());
  const left = Math.max(0, match.capacity - match.seated);
  const open = status === "OPEN" || status === "FULL";
  const viewer = match.viewerStatus;
  const canRemove = open && can(actor, "registration:remove", null);
  // Admin-only, after kick-off. A player's render never includes the scores markup.
  const showScores =
    status !== "CANCELLED" &&
    match.kickoffAt.getTime() <= deps.clock().getTime() &&
    can(actor, "attendance:mark", null);
  const mode: RegistrationMode = viewer
    ? viewer.status === "SEATED"
      ? "leave"
      : "leaveWaitlist"
    : status === "FULL"
      ? "waitlist"
      : "take";
  // A viewer who was promoted from the waitlist is told so until kick-off.
  const viewerLabel = !viewer
    ? null
    : viewer.status === "WAITLISTED"
      ? open
        ? tReg("waitlistPosition", { position: viewer.position ?? 0 })
        : tReg("didntGetSeat")
      : viewer.promoted && open
        ? tReg("youHaveASeat")
        : tReg("youAreIn");
  const statusMessage =
    status === "CANCELLED"
      ? tReg("cancelled")
      : status === "STARTED"
        ? tReg("signupClosed")
        : status === "FULL"
          ? tReg("fullCanWaitlist")
          : null;

  const removeControl = (p: PlayerEntry) =>
    canRemove ? (
      <RemovePlayerButton
        matchId={match.id}
        userId={p.userId}
        name={p.name?.trim() || t("unnamedPlayer")}
      />
    ) : null;

  return (
    <PageTransition>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8">
        <BackLink
          href="/matches"
          className="inline-flex min-h-11 w-fit items-center font-semibold text-accent-text underline underline-offset-4"
        >
          {t("back")}
        </BackLink>

        <ViewTransition name={`match-${match.id}`} share="morph" default="none">
          <header className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-sm font-bold uppercase tracking-wide text-text-subtle">
                  {t("kickoff")}
                </span>
                <h1 className="font-heading text-4xl leading-tight tracking-wide sm:text-5xl">
                  <bdi dir="ltr">{formatKickoff(match.kickoffAt, locale as Locale, timeZone)}</bdi>
                </h1>
                <p className="text-lg text-text-muted [overflow-wrap:anywhere]">
                  <span className="sr-only">{t("location")}: </span>
                  {match.location}
                </p>
              </div>
              <StatusBadge status={status} label={tStatus(status)} />
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3 text-base font-semibold">
                <span>{t("seats")}</span>
                <SeatCount seated={match.seated} capacity={match.capacity} />
              </div>
              <SeatBar seated={match.seated} capacity={match.capacity} status={status} size="lg" />
              <p className="text-sm text-text-subtle">
                {status === "CANCELLED"
                  ? t("cancelledNote")
                  : status === "STARTED"
                    ? t("startedNote")
                    : status === "FULL"
                      ? t("onWaitlist", { count: match.waitlisted })
                      : t("seatsLeft", { count: left })}
              </p>
            </div>
            {match.notes ? (
              <div className="flex flex-col gap-1 border-t border-border pt-4">
                <h2 className="text-sm font-bold uppercase tracking-wide text-text-subtle">
                  {t("notes")}
                </h2>
                {/* User text: plain text, never translated. */}
                <p className="whitespace-pre-line text-base text-text [overflow-wrap:anywhere]">
                  {match.notes}
                </p>
              </div>
            ) : null}
          </header>
        </ViewTransition>

        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5">
          {viewerLabel ? (
            <p className="inline-flex min-h-8 w-fit items-center rounded-full bg-surface-2 px-3 text-sm font-bold text-accent-text">
              {viewerLabel}
            </p>
          ) : null}
          {statusMessage ? (
            <p role="status" className="text-base font-semibold text-text-muted">
              {statusMessage}
            </p>
          ) : null}
          {actor && open ? <RegistrationActions matchId={match.id} mode={mode} /> : null}
          {!actor && open ? (
            <SignInToJoin
              label={t("signInToJoin")}
              callbackPath={`/${locale}/matches/${match.id}`}
              className="w-fit"
            />
          ) : null}
        </div>

        {actor ? (
          <>
            <PlayerList
              heading={t("seatedPlayers")}
              players={match.seatedPlayers ?? []}
              empty={t("nobodyYet")}
              unnamed={t("unnamedPlayer")}
              action={removeControl}
            />
            {match.waitlisted > 0 || (match.waitlistedPlayers?.length ?? 0) > 0 ? (
              <PlayerList
                heading={status === "STARTED" ? tReg("didntGetSeat") : t("waitlistPlayers")}
                players={match.waitlistedPlayers ?? []}
                empty={t("nobodyYet")}
                unnamed={t("unnamedPlayer")}
                numbered
                action={removeControl}
              />
            ) : null}
            {showScores && actor ? (
              <ScoresSection deps={deps} actor={actor} matchId={match.id} />
            ) : null}
          </>
        ) : (
          <div className="flex flex-col gap-1 rounded-2xl border border-border bg-surface-2 p-5">
            <p className="text-base text-text-muted">{t("namesForMembers")}</p>
          </div>
        )}
      </main>
    </PageTransition>
  );
}

function PlayerList({
  heading,
  players,
  empty,
  unnamed,
  numbered = false,
  action,
}: {
  heading: string;
  players: PlayerEntry[];
  empty: string;
  unnamed: string;
  numbered?: boolean;
  action?: (player: PlayerEntry) => ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5">
      <h2 className="font-heading text-2xl tracking-wide text-accent-text">{heading}</h2>
      {players.length === 0 ? (
        <p className="text-base text-text-muted">{empty}</p>
      ) : (
        <ol className="flex list-none flex-col gap-1">
          {players.map((p, i) => (
            <li key={p.userId} className="flex items-center gap-3 text-base">
              <bdi dir="ltr" className="w-8 shrink-0 text-end font-bold text-text-subtle">
                {numbered ? (p.position ?? i + 1) : i + 1}
              </bdi>
              <span className="min-w-0 [overflow-wrap:anywhere]">{p.name?.trim() || unnamed}</span>
              {action?.(p)}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
