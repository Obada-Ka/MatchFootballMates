"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useRef, useState } from "react";
import { setUserRoleAction, type RoleFormState } from "./actions";

type Role = "PLAYER" | "ADMIN" | "SUPER_ADMIN";
const ROLES: readonly Role[] = ["PLAYER", "ADMIN", "SUPER_ADMIN"];

export function RoleForm({
  userId,
  userLabel,
  currentRole,
}: {
  userId: string;
  userLabel: string;
  currentRole: Role;
}) {
  const t = useTranslations("adminUsers");
  const tRoles = useTranslations("roles");
  const tErrors = useTranslations("errors");
  const [state, formAction, pending] = useActionState<RoleFormState, FormData>(setUserRoleAction, {
    status: "idle",
  });
  const [selected, setSelected] = useState<Role>(currentRole);
  const [synced, setSynced] = useState<Role>(currentRole);
  // Follow the stored role when it changes after a save or a refresh.
  if (synced !== currentRole) {
    setSynced(currentRole);
    setSelected(currentRole);
  }
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const confirmed = useRef(false);
  const id = useId();
  const needsConfirm =
    selected !== currentRole && (selected === "SUPER_ADMIN" || currentRole === "SUPER_ADMIN");

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (needsConfirm && !confirmed.current) {
      event.preventDefault();
      dialog.current?.showModal();
    }
    confirmed.current = false;
  }

  function confirm() {
    dialog.current?.close();
    confirmed.current = true;
    form.current?.requestSubmit();
  }

  const promoting = selected === "SUPER_ADMIN";
  return (
    <form ref={form} action={formAction} onSubmit={onSubmit} className="flex flex-col gap-2">
      <input type="hidden" name="targetUserId" value={userId} />
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-role`} className="sr-only">
          {t("roleFor", { name: userLabel })}
        </label>
        <select
          id={`${id}-role`}
          name="newRole"
          value={selected}
          onChange={(e) => setSelected(e.target.value as Role)}
          aria-describedby={`${id}-msg`}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface-2 px-3 text-base text-text"
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {tRoles(r)}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={pending || selected === currentRole}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-5 text-base font-semibold text-on-accent disabled:opacity-60"
        >
          {pending ? t("saving") : t("save")}
        </button>
      </div>
      <p id={`${id}-msg`} role="status" className="min-h-6 text-sm">
        {state.status === "saved" ? <span className="text-accent-text">{t("saved")}</span> : null}
        {state.status === "error" ? (
          <span className="text-warn-text">
            {tErrors(state.code as Parameters<typeof tErrors>[0])}
          </span>
        ) : null}
      </p>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-6 text-text backdrop:bg-bg/70 backdrop:backdrop-blur-sm"
      >
        <h2 id={`${id}-title`} className="font-heading text-3xl tracking-wide">
          {promoting ? t("confirmPromoteTitle") : t("confirmDemoteTitle")}
        </h2>
        <p className="mt-2 text-base text-text-muted [overflow-wrap:anywhere]">
          {promoting
            ? t("confirmPromoteBody", { name: userLabel })
            : t("confirmDemoteBody", { name: userLabel, role: tRoles(selected) })}
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-base font-semibold hover:bg-surface-2"
          >
            {t("confirmCancel")}
          </button>
          <button
            type="button"
            onClick={confirm}
            className="inline-flex min-h-11 items-center rounded-lg bg-warn px-4 text-base font-semibold text-on-warn"
          >
            {t("confirmYes")}
          </button>
        </div>
      </dialog>
    </form>
  );
}
