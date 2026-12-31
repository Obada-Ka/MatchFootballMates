import { describe, expect, it } from "vitest";
import { DEFAULT_DATABASE_URL, resolveDatabaseUrl, resolveMigrationUrl } from "./database-url";

const local = "postgresql://a@localhost:5432/a";
const netlify = "postgresql://b@db.example:5432/b";
const direct = "postgresql://c@db.example:5432/c";

describe("resolveDatabaseUrl", () => {
  it("prefers an explicit DATABASE_URL", () => {
    expect(resolveDatabaseUrl({ DATABASE_URL: local, NETLIFY_DB_URL: netlify })).toBe(local);
  });
  it("uses Netlify's injected URL when DATABASE_URL is unset or empty", () => {
    expect(resolveDatabaseUrl({ NETLIFY_DB_URL: netlify })).toBe(netlify);
    expect(resolveDatabaseUrl({ DATABASE_URL: " ", NETLIFY_DB_URL: netlify })).toBe(netlify);
  });
  it("falls back to the local Docker database", () => {
    expect(resolveDatabaseUrl({})).toBe(DEFAULT_DATABASE_URL);
  });
});

describe("resolveMigrationUrl", () => {
  it("prefers DIRECT_URL, then the app URL", () => {
    expect(resolveMigrationUrl({ DIRECT_URL: direct, NETLIFY_DB_URL: netlify })).toBe(direct);
    expect(resolveMigrationUrl({ NETLIFY_DB_URL: netlify })).toBe(netlify);
    expect(resolveMigrationUrl({})).toBe(DEFAULT_DATABASE_URL);
  });
});
