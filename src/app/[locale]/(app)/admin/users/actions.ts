"use server";

import { revalidatePath } from "next/cache";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { makeDeps } from "@/server/deps";
import { setUserRole } from "@/server/users/service";

export type RoleFormState = { status: "idle" } | { status: "saved" } | { status: "error"; code: string };

/** `useActionState` action: the form carries `targetUserId` and `newRole`. */
export async function setUserRoleAction(
  _prev: RoleFormState,
  formData: FormData,
): Promise<RoleFormState> {
  const result: ActionResult<null> = await toActionResult(async () => {
    const actor = await requireActor();
    await setUserRole(makeDeps(getDb()), actor, {
      targetUserId: String(formData.get("targetUserId") ?? ""),
      newRole: String(formData.get("newRole") ?? ""),
    });
    revalidatePath("/", "layout");
    return null;
  });
  return result.ok ? { status: "saved" } : { status: "error", code: result.code };
}
