import { describe, expect, it } from "vitest";
import { DomainError } from "../errors";
import { assertCan, can, type Action, type Actor, type Role } from "./policy";

const ME = "me";
const OTHER = "other";

const actor = (role: Role): Actor => ({ id: ME, role });

// Resource that satisfies every condition (someone else's, or own for cancelOwn).
const okResource = {
  "match:manage": null,
  "registration:join": null,
  "registration:cancelOwn": { userId: ME },
  "registration:remove": null,
  "attendance:mark": null,
  "rating:write": { playerId: OTHER },
  "stats:view": null,
  "history:view": { playerId: OTHER },
  "role:assign": { targetUserId: OTHER, newRole: "ADMIN" as Role },
  "user:list": null,
} as const;

const matrix: Record<Role, Record<Action, boolean>> = {
  PLAYER: {
    "match:manage": false,
    "registration:join": true,
    "registration:cancelOwn": true,
    "registration:remove": false,
    "attendance:mark": false,
    "rating:write": false,
    "stats:view": true,
    "history:view": true,
    "role:assign": false,
    "user:list": false,
  },
  ADMIN: {
    "match:manage": true,
    "registration:join": true,
    "registration:cancelOwn": true,
    "registration:remove": true,
    "attendance:mark": true,
    "rating:write": true,
    "stats:view": true,
    "history:view": true,
    "role:assign": false,
    "user:list": false,
  },
  SUPER_ADMIN: {
    "match:manage": true,
    "registration:join": true,
    "registration:cancelOwn": true,
    "registration:remove": true,
    "attendance:mark": true,
    "rating:write": true,
    "stats:view": true,
    "history:view": true,
    "role:assign": true,
    "user:list": true,
  },
};

const roles = Object.keys(matrix) as Role[];
const rows = roles.flatMap((role) =>
  (Object.keys(matrix[role]) as Action[]).map(
    (action) => [role, action, matrix[role][action]] as const,
  ),
);

function codeOf(fn: () => void): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof DomainError ? e.code : "OTHER";
  }
  return undefined;
}

describe("policy matrix", () => {
  it("covers 3 roles x 10 actions", () => {
    expect(rows).toHaveLength(30);
  });

  it.each(rows)("%s / %s -> %s", (role, action, expected) => {
    const a = actor(role);
    const r = okResource[action];
    expect(can(a, action, r)).toBe(expected);
    const code = codeOf(() => assertCan(a, action, r));
    expect(code).toBe(expected ? undefined : "FORBIDDEN");
  });
});

describe("null actor", () => {
  it("can is false and assertCan throws UNAUTHENTICATED", () => {
    expect(can(null, "stats:view", null)).toBe(false);
    expect(codeOf(() => assertCan(null, "stats:view", null))).toBe(
      "UNAUTHENTICATED",
    );
  });
});

describe("conditions", () => {
  it.each(["ADMIN", "SUPER_ADMIN"] as const)("%s cannot score themself", (role) => {
    expect(can(actor(role), "rating:write", { playerId: ME })).toBe(false);
    expect(
      codeOf(() => assertCan(actor(role), "rating:write", { playerId: ME })),
    ).toBe("FORBIDDEN");
  });

  it("cannot cancel someone else's registration", () => {
    for (const role of roles) {
      expect(can(actor(role), "registration:cancelOwn", { userId: OTHER })).toBe(
        false,
      );
    }
  });

  it("refuses a self role change, even for a super admin", () => {
    const r = { targetUserId: ME, newRole: "ADMIN" as Role };
    expect(can(actor("SUPER_ADMIN"), "role:assign", r)).toBe(false);
    expect(codeOf(() => assertCan(actor("SUPER_ADMIN"), "role:assign", r))).toBe(
      "FORBIDDEN",
    );
  });

  it("an admin assigning a role gets FORBIDDEN", () => {
    const r = { targetUserId: OTHER, newRole: "ADMIN" as Role };
    expect(codeOf(() => assertCan(actor("ADMIN"), "role:assign", r))).toBe(
      "FORBIDDEN",
    );
  });
});

describe("assertCan narrowing", () => {
  it("makes the actor non-null afterwards", () => {
    const maybe: Actor | null = actor("PLAYER") as Actor | null;
    assertCan(maybe, "stats:view", null);
    expect(maybe.id).toBe(ME);
  });
});
