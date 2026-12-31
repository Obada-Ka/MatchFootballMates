import { getLocale, getTranslations } from "next-intl/server";
import { ViewTransition } from "react";
import { ForwardLink } from "@/components/direction-links";
import type { Locale } from "@/i18n/routing";
import { formatKickoffParts } from "@/lib/format";
import { matchDisplayStatus } from "@/server/matches/display-status";
import type { MatchListItem } from "@/server/matches/queries";
import { SeatBar, SeatCount, StatusBadge } from "./parts";
import { SignInToJoin } from "./sign-in-to-join";

/** One match as a card. `signedIn` decides between own status and the sign-in link. */
export async function MatchCard({
  match,
  now,
  timeZone,
  signedIn,
  lift = true,
}: {
  match: MatchListItem;
  now: Date;
  timeZone: string;
  signedIn: boolean;
  lift?: boolean;
}) {
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("matches");
  const tStatus = await getTranslations("matchStatus");
  const status = matchDisplayStatus(match, match.seated, now);
  const { day, time } = formatKickoffParts(match.kickoffAt, locale, timeZone);
  const left = Math.max(0, match.capacity - match.seated);

  const note =
    status === "CANCELLED"
      ? t("cancelledNote")
      : status === "STARTED"
        ? t("startedNote")
        : status === "FULL"
          ? t("onWaitlist", { count: match.waitlisted })
          : t("seatsLeft", { count: left });

  const viewer = match.viewerStatus;
  const tReg = await getTranslations("registration");

  return (
    <article
      className={`${lift ? "card-lift " : ""}relative flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-surface p-5 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring`}
    >
      <div className="flex items-start justify-between gap-3">
        <ForwardLink
          href={`/matches/${match.id}`}
          aria-label={`${t("viewDetails")}: ${day} ${time}, ${match.location}`}
          className="min-w-0 outline-none after:absolute after:inset-0 after:rounded-2xl"
        >
          <ViewTransition name={`match-${match.id}`} share="morph" default="none">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-sm font-bold uppercase tracking-wide text-text-subtle">{day}</span>
              <span className="font-heading text-4xl leading-none tracking-wide">
                <bdi dir="ltr">{time}</bdi>
              </span>
              <span className="text-base text-text-muted [overflow-wrap:anywhere]">{match.location}</span>
            </div>
          </ViewTransition>
        </ForwardLink>
        <StatusBadge status={status} label={tStatus(status)} />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3 text-base font-semibold">
          <span>{t("seats")}</span>
          <SeatCount seated={match.seated} capacity={match.capacity} />
        </div>
        <SeatBar seated={match.seated} capacity={match.capacity} status={status} />
        <p className="text-sm text-text-subtle">{note}</p>
      </div>

      {signedIn ? (
        viewer ? (
          <p className="inline-flex min-h-8 w-fit items-center rounded-full bg-surface-2 px-3 text-sm font-bold text-accent-text">
            {viewer.status === "SEATED"
              ? viewer.promoted && (status === "OPEN" || status === "FULL")
                ? tReg("youHaveASeat")
                : t("viewerSeated")
              : t("viewerWaitlist", { position: viewer.position ?? 0 })}
          </p>
        ) : null
      ) : status === "OPEN" || status === "FULL" ? (
        <SignInToJoin
          label={t("signInToJoin")}
          callbackPath={`/${locale}/matches/${match.id}`}
          className="relative z-10 w-fit"
        />
      ) : null}
    </article>
  );
}
