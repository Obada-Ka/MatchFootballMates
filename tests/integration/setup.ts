import { afterAll, beforeEach } from "vitest";
import { createPrismaClient } from "@/lib/db";

const url =
  process.env.TEST_DATABASE_URL ?? "postgresql://mfm:mfm@localhost:5433/mfm_test";

export const testDb = createPrismaClient(url, { max: 20 });

export async function resetDb(): Promise<void> {
  await testDb.$executeRawUnsafe(
    `TRUNCATE TABLE "ratings", "registrations", "matches", "accounts", "sessions", "verification_tokens", "users" RESTART IDENTITY CASCADE`,
  );
}

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await testDb.$disconnect();
});
