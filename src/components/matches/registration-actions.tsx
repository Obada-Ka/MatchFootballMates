"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  cancelRegistrationAction,
  joinMatchAction,
} from "@/app/[locale]/(public)/matches/actions";
import type { ActionResult } from "@/lib/action-result";

export type RegistrationMode = "take" | "waitlist" | "leave" | "leaveWaitlist";

function SubmitButton({ label, variant }: { label: string; variant: "primary" | "outline" }) {
  const { pending } = useFormStatus();
  const t = useTranslations("registration");
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className={`inline-flex min-h-11 min-w-44 items-center justify-center rounded-lg px-5 text-base font-semibold disabled:opacity-60 ${
        variant === "primary"
          ? "bg-accent text-on-accent"
          : "border border-border hover:bg-surface-2"
      }`}
    >
      {pending ? t("pending") : label}
    </button>
  );
}

/** Join or leave button. The server is idempotent, so a double click is harmless. */
export function RegistrationActions({ matchId, mode }: { matchId: string; mode: RegistrationMode }) {
  const t = useTranslations("registration");
  const tErrors = useTranslations("errors");
  const joining = mode === "take" || mode === "waitlist";
  const [result, formAction] = useActionState(
    async (): Promise<ActionResult<null> | null> =>
      joining ? joinMatchAction(matchId) : cancelRegistrationAction(matchId),
    null,
  );
  const label = {
    take: t("takeSeat"),
    waitlist: t("joinWaitlist"),
    leave: t("leave"),
    leaveWaitlist: t("leaveWaitlist"),
  }[mode];
  const error =
    result && !result.ok
      ? result.message === "NAME_REQUIRED"
        ? t("nameRequired")
        : tErrors(result.code)
      : null;

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <SubmitButton label={label} variant={joining ? "primary" : "outline"} />
      {error ? (
        <p role="alert" className="text-base text-warn-text">
          {error}
        </p>
      ) : null}
    </form>
  );
}
