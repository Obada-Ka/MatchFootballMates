"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { requireActor } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getClubTimeZone } from "@/lib/env";
import { localToUtc } from "@/lib/time";
import { makeDeps } from "@/server/deps";
import { DomainError } from "@/server/errors";
import { cancelMatch, createMatch, updateMatch } from "@/server/matches/service";

const optionalText = z.preprocess((v) => (v === null ? undefined : v), z.string().optional());

const createInput = z.object({
  kickoff: z.string(),
  location: z.string(),
  capacity: z.coerce.number(),
  notes: z.string(),
});

const updateInput = z.object({
  kickoff: optionalText,
  location: optionalText,
  capacity: z.preprocess((v) => (v === null || v === "" ? undefined : v), z.coerce.number().optional()),
  notes: optionalText,
});

function refresh() {
  revalidatePath("/", "layout");
}

export async function createMatchAction(formData: FormData): Promise<ActionResult<{ id: string }>> {
  return toActionResult(async () => {
    const actor = await requireActor();
    const parsed = createInput.safeParse({
      kickoff: formData.get("kickoff"),
      location: formData.get("location"),
      capacity: formData.get("capacity"),
      notes: formData.get("notes") ?? "",
    });
    if (!parsed.success) throw new DomainError("VALIDATION");
    const kickoffAt = localToUtc(parsed.data.kickoff, getClubTimeZone());
    const match = await createMatch(makeDeps(getDb()), actor, {
      kickoffAt,
      location: parsed.data.location,
      capacity: parsed.data.capacity,
      notes: parsed.data.notes,
    });
    refresh();
    return { id: match.id };
  });
}

/** Fields that are missing from the form (disabled inputs of a started match) are left unchanged. */
export async function updateMatchAction(
  matchId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  return toActionResult(async () => {
    const actor = await requireActor();
    const id = z.string().min(1).safeParse(matchId);
    const parsed = updateInput.safeParse({
      kickoff: formData.get("kickoff"),
      location: formData.get("location"),
      capacity: formData.get("capacity"),
      notes: formData.get("notes"),
    });
    if (!id.success || !parsed.success) throw new DomainError("VALIDATION");
    const { kickoff, location, capacity, notes } = parsed.data;
    await updateMatch(makeDeps(getDb()), actor, id.data, {
      ...(kickoff !== undefined && { kickoffAt: localToUtc(kickoff, getClubTimeZone()) }),
      ...(location !== undefined && { location }),
      ...(capacity !== undefined && { capacity }),
      ...(notes !== undefined && { notes }),
    });
    refresh();
    return { id: id.data };
  });
}

export async function cancelMatchAction(matchId: string): Promise<ActionResult<{ id: string }>> {
  return toActionResult(async () => {
    const actor = await requireActor();
    const id = z.string().min(1).safeParse(matchId);
    if (!id.success) throw new DomainError("VALIDATION");
    const result = await cancelMatch(makeDeps(getDb()), actor, id.data);
    refresh();
    return result;
  });
}
