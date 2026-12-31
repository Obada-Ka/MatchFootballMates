/**
 * The end-to-end tests use the test database (port 5433), never the dev one.
 * Local-only, non-secret default (same as the integration tests).
 */
export const E2E_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://mfm:mfm@localhost:5433/mfm_test";
