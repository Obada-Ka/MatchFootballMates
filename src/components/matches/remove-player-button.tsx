"use client";

import { useTranslations } from "next-intl";
import { useId, useRef, useState, useTransition } from "react";
import { removeRegistrationAction } from "@/app/[locale]/(public)/matches/actions";

/** Admin control: removes a player after a confirmation dialog. */
export function RemovePlayerButton({
  matchId,
  userId,
  name,
}: {
  matchId: string;
  userId: string;
  name: string;
}) {
  const t = useTranslations("registration");
  const tErrors = useTranslations("errors");
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const titleId = useId();

  function confirm() {
    startTransition(async () => {
      const result = await removeRegistrationAction(matchId, userId);
      if (result.ok) {
        setError(null);
        dialog.current?.close();
      } else {
        setError(tErrors(result.code));
      }
    });
  }

  return (
    <>
      <button
        type="button"
        aria-label={`${t("remove")}: ${name}`}
        onClick={() => dialog.current?.showModal()}
        className="ms-auto inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-warn px-3 text-sm font-semibold text-warn-text hover:bg-surface-2"
      >
        {t("remove")}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-6 text-text backdrop:bg-bg/70 backdrop:backdrop-blur-sm"
      >
        <h2 id={titleId} className="font-heading text-3xl tracking-wide [overflow-wrap:anywhere]">
          {t("removeConfirm", { name })}
        </h2>
        <p className="mt-2 text-base text-text-muted">{t("removeBody")}</p>
        {error ? (
          <p role="alert" className="mt-3 text-base text-warn-text">
            {error}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-base font-semibold hover:bg-surface-2"
          >
            {t("removeKeep")}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={confirm}
            className="inline-flex min-h-11 items-center rounded-lg bg-warn px-4 text-base font-semibold text-on-warn disabled:opacity-60"
          >
            {pending ? t("pending") : t("removeAction")}
          </button>
        </div>
      </dialog>
    </>
  );
}
