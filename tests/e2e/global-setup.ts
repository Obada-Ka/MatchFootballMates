import { execSync } from "node:child_process";
import { Client } from "pg";
import { E2E_DATABASE_URL } from "./env";

/** Migrates the test database and starts from empty tables (a crashed run may leave rows). */
export default async function globalSetup(): Promise<void> {
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DIRECT_URL: E2E_DATABASE_URL, DATABASE_URL: E2E_DATABASE_URL },
  });
  const client = new Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      "TRUNCATE ratings, registrations, matches, sessions, accounts, users RESTART IDENTITY CASCADE",
    );
  } finally {
    await client.end();
  }
}
