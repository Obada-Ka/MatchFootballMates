"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { makeDeps } from "@/server/deps";
import { setNoShow } from "@/server/attendance/service";
import { DomainError } from "@/server/errors";
import { setMatchScore } from "@/server/ratings/service";
import type { Position } from "@/server/ratings/rules";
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

const scoreInput = z.object({
  matchId: id,
  playerId: id,
  score: z.string().max(10),
  position: z.string().max(20),
});

export async function setMatchScoreAction(input: {
  matchId: string;
  playerId: string;
  score: string;
  position: string;
}): Promise<ActionResult<{ score: number; position: Position }>> {
  return toActionResult(async () => {
    const actor = await requireActor();
    const parsed = scoreInput.safeParse(input);
    if (!parsed.success) throw new DomainError("VALIDATION");
    const result = await setMatchScore(makeDeps(getDb()), actor, parsed.data);
    refresh();
    return result;
  });
}

export async function setNoShowAction(
  matchId: string,
  userId: string,
  noShow: boolean,
): Promise<ActionResult<{ noShow: boolean }>> {
  return toActionResult(async () => {
    const actor = await requireActor();
    const parsed = z.boolean().safeParse(noShow);
    if (!parsed.success) throw new DomainError("VALIDATION");
    const result = await setNoShow(makeDeps(getDb()), actor, {
      matchId: parseId(matchId),
      userId: parseId(userId),
      noShow: parsed.data,
    });
    refresh();
    return result;
  });
}
