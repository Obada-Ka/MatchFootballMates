"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { makeDeps } from "@/server/deps";
import { DomainError } from "@/server/errors";
import { updateDisplayName as updateDisplayNameService } from "@/server/users/profile";

const input = z.object({ name: z.string().max(500) });

export async function updateDisplayName(
  formData: FormData,
): Promise<ActionResult<{ name: string }>> {
  return toActionResult(async () => {
    const actor = await requireActor({ allowNoName: true });
    const parsed = input.safeParse({ name: formData.get("name") });
    if (!parsed.success) throw new DomainError("VALIDATION", "NAME_INVALID");
    const result = await updateDisplayNameService(makeDeps(getDb()), actor, parsed.data.name);
    revalidatePath("/", "layout");
    return result;
  });
}
