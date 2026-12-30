import type { MatchStatus, RegistrationStatus, Role } from "@/generated/prisma/client";
import { testDb } from "./setup";

let counter = 0;
const FIXED = new Date("2027-01-05T18:00:00Z");

export function createUser(input: { role?: Role; name?: string; email?: string } = {}) {
  counter += 1;
  return testDb.user.create({
    data: {
      role: input.role ?? "PLAYER",
      name: input.name ?? `User ${counter}`,
      email: input.email ?? `user${counter}@example.test`,
      createdAt: FIXED,
      updatedAt: FIXED,
    },
  });
}

export function createMatch(input: {
  createdById: string;
  kickoffAt: Date;
  capacity?: number;
  status?: MatchStatus;
}) {
  return testDb.match.create({
    data: {
      createdById: input.createdById,
      kickoffAt: input.kickoffAt,
      capacity: input.capacity ?? 10,
      status: input.status ?? "SCHEDULED",
      location: "Test Pitch",
      createdAt: FIXED,
      updatedAt: FIXED,
    },
  });
}

export function createRegistration(input: {
  matchId: string;
  userId: string;
  status: RegistrationStatus;
  queuedAt: Date;
}) {
  return testDb.registration.create({
    data: {
      matchId: input.matchId,
      userId: input.userId,
      status: input.status,
      queuedAt: input.queuedAt,
      createdAt: FIXED,
      updatedAt: FIXED,
    },
  });
}
