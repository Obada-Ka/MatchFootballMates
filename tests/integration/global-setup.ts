import { execSync } from "node:child_process";

export const DEFAULT_TEST_DATABASE_URL = "postgresql://mfm:mfm@localhost:5433/mfm_test";

export default function setup(): void {
  const url = process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DATABASE_URL;
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DIRECT_URL: url, DATABASE_URL: url },
  });
}
