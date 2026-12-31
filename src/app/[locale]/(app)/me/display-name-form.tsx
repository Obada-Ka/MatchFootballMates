"use client";

import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { updateDisplayName } from "./actions";

type Status = { kind: "idle" } | { kind: "saved" } | { kind: "error"; code: string };

export function DisplayNameForm({ initialName }: { initialName: string }) {
  const t = useTranslations("me");
  const tErrors = useTranslations("errors");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [pending, startTransition] = useTransition();
  const id = useId();
  const helpId = `${id}-help`;
  const messageId = `${id}-message`;

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await updateDisplayName(formData);
      setStatus(result.ok ? { kind: "saved" } : { kind: "error", code: result.code });
    });
  }

  const errorKey = status.kind === "error" ? status.code : null;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <label htmlFor={id} className="text-base font-semibold text-text">
        {t("displayName")}
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id={id}
          name="name"
          type="text"
          required
          minLength={2}
          maxLength={40}
          defaultValue={initialName}
          autoComplete="nickname"
          aria-describedby={`${helpId} ${messageId}`}
          aria-invalid={status.kind === "error"}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface-2 px-3 text-base text-text"
        />
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-5 text-base font-semibold text-on-accent disabled:opacity-60"
        >
          {t("save")}
        </button>
      </div>
      <p id={helpId} className="text-sm text-text-muted">
        {t("displayNameHelp")}
      </p>
      <p id={messageId} role="status" className="min-h-6 text-base">
        {status.kind === "saved" ? (
          <span className="text-accent-text">{t("saved")}</span>
        ) : null}
        {errorKey ? (
          <span className="text-warn-text">
            {tErrors(errorKey as Parameters<typeof tErrors>[0])}
          </span>
        ) : null}
      </p>
    </form>
  );
}
