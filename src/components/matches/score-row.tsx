"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  setMatchScoreAction,
  setNoShowAction,
} from "@/app/[locale]/(public)/matches/actions";
import type { ActionResult } from "@/lib/action-result";
import { formatScore } from "@/lib/format";
import type { Locale } from "@/i18n/routing";
import { POSITIONS, type Position } from "@/server/ratings/rules";

export type ScoreRowData = {
  userId: string;
  name: string;
  noShow: boolean;
  score: number | null;
  position: Position | null;
  canScore: boolean;
  /** Only ever provided to admins (the section is not rendered for players). */
  lastChangedBy: string | null;
};

const btn =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-4 text-base font-semibold disabled:opacity-60";

function SaveButton() {
  const { pending } = useFormStatus();
  const t = useTranslations("scores");
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={`${btn} bg-accent text-on-accent`}>
      {pending ? t("saving") : t("save")}
    </button>
  );
}

function NoShowButton({ noShow }: { noShow: boolean }) {
  const { pending } = useFormStatus();
  const t = useTranslations("scores");
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className={`${btn} border border-border hover:bg-surface-2`}
    >
      {pending ? t("saving") : noShow ? t("undoNoShow") : t("markNoShow")}
    </button>
  );
}

/** One player's row: score form and no-show toggle, each saved on its own. */
export function ScoreRow({
  matchId,
  row,
  editable,
}: {
  matchId: string;
  row: ScoreRowData;
  editable: boolean;
}) {
  const t = useTranslations("scores");
  const tPos = useTranslations("position");
  const tErrors = useTranslations("errors");
  const locale = useLocale() as Locale;

  const [scoreResult, scoreAction] = useActionState(
    async (_prev: ActionResult<unknown> | null, form: FormData): Promise<ActionResult<unknown>> =>
      setMatchScoreAction({
        matchId,
        playerId: row.userId,
        score: String(form.get("score") ?? ""),
        position: String(form.get("position") ?? ""),
      }),
    null,
  );
  const [noShowResult, noShowAction] = useActionState(
    async (): Promise<ActionResult<unknown>> => setNoShowAction(matchId, row.userId, !row.noShow),
    null,
  );
  const failed = [scoreResult, noShowResult].find((r) => r && !r.ok);
  const error = failed && !failed.ok ? tErrors(failed.code) : null;
  const saved = scoreResult?.ok === true;
  const current =
    row.score !== null && row.position !== null
      ? t("current", { score: formatScore(row.score, locale), position: tPos(row.position) })
      : null;
  const inputId = `score-${row.userId}`;
  const posId = `pos-${row.userId}`;
  const field =
    "min-h-11 rounded-lg border border-border bg-bg px-3 text-base text-text";

  return (
    <li
      className={`flex flex-col gap-3 rounded-xl border border-border p-4 md:flex-row md:flex-wrap md:items-center ${
        row.noShow ? "bg-surface-2 opacity-70" : "bg-surface"
      }`}
    >
      <div className="flex min-w-0 flex-col gap-1 md:w-48">
        <span className="text-base font-bold [overflow-wrap:anywhere]">{row.name}</span>
        {row.noShow ? (
          <span className="text-sm font-semibold text-warn-text">{t("noShow")}</span>
        ) : current ? (
          <bdi dir="ltr" className="w-fit text-sm text-text-muted">
            {current}
          </bdi>
        ) : (
          <span className="text-sm text-text-subtle">{t("notScored")}</span>
        )}
      </div>

      {!editable ? null : row.noShow ? (
        <p className="text-sm text-text-muted">{t("noShowNote")}</p>
      ) : !row.canScore ? (
        <p className="text-sm text-text-muted">{t("cantScoreSelf")}</p>
      ) : (
        <form action={scoreAction} className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor={inputId} className="text-sm font-semibold text-text-subtle">
              {t("scoreLabel")}
            </label>
            <input
              id={inputId}
              name="score"
              type="number"
              step="0.5"
              min="1"
              max="10"
              inputMode="decimal"
              dir="ltr"
              required
              defaultValue={row.score !== null ? row.score / 2 : ""}
              aria-describedby={`${inputId}-help`}
              className={`${field} w-24 text-center`}
            />
            <span id={`${inputId}-help`} className="sr-only">
              {t("scoreHelp")}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={posId} className="text-sm font-semibold text-text-subtle">
              {t("positionLabel")}
            </label>
            <select id={posId} name="position" required defaultValue={row.position ?? ""} className={`${field} w-44`}>
              <option value="" disabled>
                {t("choosePosition")}
              </option>
              {POSITIONS.map((p) => (
                <option key={p} value={p}>
                  {tPos(p)}
                </option>
              ))}
            </select>
          </div>
          <SaveButton />
          {saved ? (
            <span role="status" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text">
              {t("saved")}
            </span>
          ) : null}
        </form>
      )}

      {editable ? (
        <form action={noShowAction} className="md:ms-auto">
          <NoShowButton noShow={row.noShow} />
        </form>
      ) : null}

      {error ? (
        <p role="alert" className="w-full text-base text-warn-text">
          {error}
        </p>
      ) : null}
      {row.lastChangedBy ? (
        <p className="w-full text-xs text-text-subtle [overflow-wrap:anywhere]">
          {t("lastChangedBy", { name: row.lastChangedBy })}
        </p>
      ) : null}
    </li>
  );
}
