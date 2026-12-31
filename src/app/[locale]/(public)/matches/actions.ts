"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { makeDeps } from "@/server/deps";
import { DomainError } from "@/server/errors";
import {
  cancelRegistration,
  joinMatch,
  removeRegistration,
} from "@/server/registrations/service";

const id = z.string().min(1).max(100);

/** Refreshes the match list and detail pages (counts, lists, the viewer's status). */
function refresh() {
  revalidatePath("/", "layout");
}

function parseId(value: unknown): string {
  const parsed = id.safeParse(value);
  if (!parsed.success) throw new DomainError("VALIDATION");
  return parsed.data;
}

export async function joinMatchAction(matchId: string): Promise<ActionResult<null>> {
  return toActionResult(async () => {
    const actor = await requireActor();
    await joinMatch(makeDeps(getDb()), actor, { matchId: parseId(matchId) });
    refresh();
    return null;
  });
}

export async function cancelRegistrationAction(matchId: string): Promise<ActionResult<null>> {
  return toActionResult(async () => {
    const actor = await requireActor();
    await cancelRegistration(makeDeps(getDb()), actor, { matchId: parseId(matchId) });
    refresh();
    return null;
  });
}

export async function removeRegistrationAction(
  matchId: string,
  userId: string,
): Promise<ActionResult<null>> {
  return toActionResult(async () => {
    const actor = await requireActor();
    await removeRegistration(makeDeps(getDb()), actor, {
      matchId: parseId(matchId),
      userId: parseId(userId),
    });
    refresh();
    return null;
  });
}
