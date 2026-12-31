/** Local Docker database, used when no URL is configured. */
export const DEFAULT_DATABASE_URL = "postgresql://mfm:mfm@localhost:5432/mfm";

type EnvSource = Record<string, string | undefined>;

function firstSet(...values: Array<string | undefined>): string | undefined {
  return values.find((v) => v !== undefined && v.trim() !== "");
}

/**
 * URL the app connects with. An explicit DATABASE_URL wins (local, CI, tests);
 * on Netlify the platform injects NETLIFY_DB_URL, which points at the main
 * database in production and at the preview's own branch in deploy previews.
 */
export function resolveDatabaseUrl(env: EnvSource): string {
  return firstSet(env.DATABASE_URL, env.NETLIFY_DB_URL) ?? DEFAULT_DATABASE_URL;
}

/** URL the Prisma CLI (migrate) uses: DIRECT_URL if set, else the app URL. */
export function resolveMigrationUrl(env: EnvSource): string {
  return firstSet(env.DIRECT_URL) ?? resolveDatabaseUrl(env);
}
