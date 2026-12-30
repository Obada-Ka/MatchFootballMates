import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

const required = {
  DATABASE_URL: "postgres://app@localhost:5432/app",
  DIRECT_URL: "postgres://app@localhost:5432/app",
  AUTH_SECRET: "secret",
  AUTH_GOOGLE_ID: "id",
  AUTH_GOOGLE_SECRET: "google-secret",
};

describe("parseEnv", () => {
  it("applies defaults for optional values", () => {
    const env = parseEnv(required);
    expect(env.CLUB_TIME_ZONE).toBe("Europe/Berlin");
    expect(env.BOOTSTRAP_SUPER_ADMIN_EMAIL).toBeUndefined();
  });

  it("accepts a valid time zone and bootstrap email", () => {
    const env = parseEnv({
      ...required,
      CLUB_TIME_ZONE: "Asia/Dubai",
      BOOTSTRAP_SUPER_ADMIN_EMAIL: "admin@example.com",
    });
    expect(env.CLUB_TIME_ZONE).toBe("Asia/Dubai");
    expect(env.BOOTSTRAP_SUPER_ADMIN_EMAIL).toBe("admin@example.com");
  });

  it("rejects an invalid time zone", () => {
    expect(() => parseEnv({ ...required, CLUB_TIME_ZONE: "Mars/Olympus" })).toThrow(
      /time zone/i,
    );
  });

  it("rejects an invalid bootstrap email", () => {
    expect(() =>
      parseEnv({ ...required, BOOTSTRAP_SUPER_ADMIN_EMAIL: "not-an-email" }),
    ).toThrow();
  });

  it("reports a missing required variable", () => {
    const { AUTH_SECRET: _omit, ...rest } = required;
    void _omit;
    expect(() => parseEnv(rest)).toThrow(/AUTH_SECRET/);
  });
});
