import { describe, expect, it } from "vitest";
import { isAllowedSignIn, mapGoogleProfile } from "./policy";

describe("isAllowedSignIn", () => {
  it("accepts a verified Google account", () => {
    expect(isAllowedSignIn({ provider: "google" }, { email_verified: true })).toBe(true);
  });
  it("refuses an unverified email", () => {
    expect(isAllowedSignIn({ provider: "google" }, { email_verified: false })).toBe(false);
  });
  it("refuses a missing email_verified", () => {
    expect(isAllowedSignIn({ provider: "google" }, {})).toBe(false);
    expect(isAllowedSignIn({ provider: "google" }, undefined)).toBe(false);
  });
  it("refuses a truthy non-boolean email_verified", () => {
    expect(isAllowedSignIn({ provider: "google" }, { email_verified: "true" })).toBe(false);
  });
  it("refuses another provider", () => {
    expect(isAllowedSignIn({ provider: "github" }, { email_verified: true })).toBe(false);
    expect(isAllowedSignIn(null, { email_verified: true })).toBe(false);
  });
});

describe("mapGoogleProfile", () => {
  it("lowercases the email and maps the fields", () => {
    expect(
      mapGoogleProfile({ sub: "123", email: "X@Gmail.com", name: "Xavier", picture: "https://p/x.png" }),
    ).toEqual({ id: "123", email: "x@gmail.com", name: "Xavier", image: "https://p/x.png" });
  });
  it("uses null for a missing name or picture", () => {
    expect(mapGoogleProfile({ sub: "1", email: "a@b.c" })).toEqual({
      id: "1",
      email: "a@b.c",
      name: null,
      image: null,
    });
  });
});
