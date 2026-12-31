import { z } from "zod";

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const clubTimeZone = z
  .string()
  .default("Europe/Berlin")
  .refine(isTimeZone, { message: "Must be a valid IANA time zone" });

export const envSchema = z.object({
  // Optional: on Netlify the platform injects NETLIFY_DB_URL instead.
  DATABASE_URL: z.string().min(1).optional(),
  DIRECT_URL: z.string().min(1).optional(),
  NETLIFY_DB_URL: z.string().min(1).optional(),
  AUTH_SECRET: z.string().min(1),
  AUTH_GOOGLE_ID: z.string().min(1),
  AUTH_GOOGLE_SECRET: z.string().min(1),
  BOOTSTRAP_SUPER_ADMIN_EMAIL: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.email().optional(),
  ),
  CLUB_TIME_ZONE: clubTimeZone,
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  return envSchema.parse(source);
}

let cached: Env | undefined;

/** Parses process.env on first call and caches the result. Never runs at import time. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

/** The club time zone alone, so pages do not need every other variable to be set. */
export function getClubTimeZone(): string {
  return clubTimeZone.parse(process.env.CLUB_TIME_ZONE || undefined);
}
