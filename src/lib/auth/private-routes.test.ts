import { describe, expect, it } from "vitest";
import { hasSessionCookie, matchPrivateRoute } from "./private-routes";

describe("matchPrivateRoute", () => {
  it.each(["/de/me", "/en/stats", "/ar/admin", "/de/players", "/de/players/abc", "/en/me/edit"])(
    "matches %s",
    (path) => {
      expect(matchPrivateRoute(path)?.locale).toBe(path.split("/")[1]);
    },
  );
  it.each(["/", "/de", "/de/login", "/de/matches", "/de/menu", "/de/members", "/fr/me", "/me", "/de/stats-info"])(
    "does not match %s",
    (path) => {
      expect(matchPrivateRoute(path)).toBeNull();
    },
  );
});

describe("hasSessionCookie", () => {
  it("detects the http and https cookie names", () => {
    expect(hasSessionCookie(["authjs.session-token"])).toBe(true);
    expect(hasSessionCookie(["theme", "__Secure-authjs.session-token"])).toBe(true);
  });
  it("detects chunked cookies", () => {
    expect(hasSessionCookie(["authjs.session-token.0"])).toBe(true);
  });
  it("ignores other cookies", () => {
    expect(hasSessionCookie(["NEXT_LOCALE", "authjs.csrf-token", "authjs.session-token-x"])).toBe(false);
    expect(hasSessionCookie([])).toBe(false);
  });
});
