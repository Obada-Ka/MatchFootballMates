"use client";

import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { createMatchAction, updateMatchAction } from "./actions";
import { errorMessageKey } from "./error-message";

export type MatchFormValues = {
  kickoff: string;
  location: string;
  capacity: number;
  notes: string;
};

type Status = { kind: "idle" } | { kind: "saved" } | { kind: "error"; text: string };

const FIELD =
  "min-h-11 w-full min-w-0 rounded-lg border border-border bg-surface-2 px-3 text-base text-text disabled:opacity-60";

export function MatchForm({
  timeZone,
  matchId,
  initial,
  frozen = false,
}: {
  timeZone: string;
  /** Set when editing. */
  matchId?: string;
  initial: MatchFormValues;
  /** The match has started: only the notes can change. */
  frozen?: boolean;
}) {
  const t = useTranslations("admin.matches");
  const tErrors = useTranslations("errors");
  const tFormErrors = useTranslations("admin.matches.errors");
  const router = useRouter();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [pending, startTransition] = useTransition();
  const id = useId();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = matchId
        ? await updateMatchAction(matchId, formData)
        : await createMatchAction(formData);
      if (result.ok) {
        if (matchId) setStatus({ kind: "saved" });
        else router.push("/admin/matches");
        return;
      }
      const { ns, key } = errorMessageKey(result.code, result.message);
      setStatus({
        kind: "error",
        text:
          ns === "admin.matches.errors"
            ? tFormErrors(key as "NONEXISTENT_LOCAL_TIME" | "INVALID_LOCAL_TIME")
            : tErrors(key as Parameters<typeof tErrors>[0]),
      });
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      {frozen ? (
        <p className="rounded-lg border border-border bg-surface-2 px-4 py-3 text-base text-text-muted">
          {t("frozen")}
        </p>
      ) : null}

      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-kickoff`} className="text-base font-semibold">{t("kickoff")}</label>
        <input
          id={`${id}-kickoff`}
          name="kickoff"
          type="datetime-local"
          required
          disabled={frozen}
          defaultValue={initial.kickoff}
          aria-describedby={`${id}-kickoff-help`}
          dir="ltr"
          className={`${FIELD} text-start`}
        />
        <p id={`${id}-kickoff-help`} className="text-sm text-text-muted">
          {t("kickoffHelp", { zone: timeZone })}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-location`} className="text-base font-semibold">{t("location")}</label>
        <input
          id={`${id}-location`}
          name="location"
          type="text"
          required
          minLength={2}
          maxLength={120}
          disabled={frozen}
          defaultValue={initial.location}
          className={FIELD}
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-capacity`} className="text-base font-semibold">{t("capacity")}</label>
        <input
          id={`${id}-capacity`}
          name="capacity"
          type="number"
          inputMode="numeric"
          required
          min={2}
          max={100}
          step={1}
          disabled={frozen}
          defaultValue={initial.capacity}
          aria-describedby={`${id}-capacity-help`}
          dir="ltr"
          className={`${FIELD} text-start sm:max-w-40`}
        />
        <p id={`${id}-capacity-help`} className="text-sm text-text-muted">{t("capacityHelp")}</p>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-notes`} className="text-base font-semibold">{t("notes")}</label>
        <textarea
          id={`${id}-notes`}
          name="notes"
          rows={4}
          maxLength={500}
          defaultValue={initial.notes}
          aria-describedby={`${id}-notes-help`}
          className={`${FIELD} py-2`}
        />
        <p id={`${id}-notes-help`} className="text-sm text-text-muted">{t("notesHelp")}</p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-5 text-base font-semibold text-on-accent disabled:opacity-60"
        >
          {matchId ? t("save") : t("create")}
        </button>
        <p role="status" className="min-h-6 text-base">
          {status.kind === "saved" ? <span className="text-accent-text">{t("saved")}</span> : null}
          {status.kind === "error" ? <span className="text-warn-text">{status.text}</span> : null}
        </p>
      </div>
    </form>
  );
}
