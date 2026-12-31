import { describe, expect, it } from "vitest";
import { makeDeps } from "@/server/deps";
import { DomainError } from "@/server/errors";
import { applyBootstrapRole } from "@/server/users/bootstrap";
import { setLocale, updateDisplayName } from "@/server/users/profile";
import { createUser } from "./helpers";
import { testDb } from "./setup";

const deps = makeDeps(testDb);

async function actorFor(input: Parameters<typeof createUser>[0] = {}) {
  const user = await createUser(input);
  return { id: user.id, role: user.role };
}

async function nameOf(id: string) {
  return (await testDb.user.findUniqueOrThrow({ where: { id } })).name;
}

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    if (e instanceof DomainError) return e.code;
    throw e;
  }
  return null;
}

describe("updateDisplayName", () => {
  it("trims the name", async () => {
    const actor = await actorFor();
    await updateDisplayName(deps, actor, " Jo ");
    expect(await nameOf(actor.id)).toBe("Jo");
  });

  it("collapses inner whitespace", async () => {
    const actor = await actorFor();
    await updateDisplayName(deps, actor, "  Ali   Hassan ");
    expect(await nameOf(actor.id)).toBe("Ali Hassan");
  });

  it("rejects a name that is too short", async () => {
    const actor = await actorFor({ name: "Keep" });
    expect(await codeOf(updateDisplayName(deps, actor, "J"))).toBe("VALIDATION");
    expect(await codeOf(updateDisplayName(deps, actor, "   "))).toBe("VALIDATION");
    expect(await nameOf(actor.id)).toBe("Keep");
  });

  it("accepts 40 characters and rejects 41", async () => {
    const actor = await actorFor();
    await updateDisplayName(deps, actor, "a".repeat(40));
    expect(await nameOf(actor.id)).toBe("a".repeat(40));
    expect(await codeOf(updateDisplayName(deps, actor, "a".repeat(41)))).toBe("VALIDATION");
  });

  it("lets two users share a name", async () => {
    const a = await actorFor();
    const b = await actorFor();
    await updateDisplayName(deps, a, "Sam");
    await updateDisplayName(deps, b, "Sam");
    expect(await nameOf(a.id)).toBe("Sam");
    expect(await nameOf(b.id)).toBe("Sam");
  });

  it("rejects a null actor", async () => {
    expect(await codeOf(updateDisplayName(deps, null, "Jo"))).toBe("UNAUTHENTICATED");
  });
});

describe("setLocale", () => {
  it("saves a supported locale", async () => {
    const actor = await actorFor();
    await setLocale(deps, actor, "ar");
    const user = await testDb.user.findUniqueOrThrow({ where: { id: actor.id } });
    expect(user.locale).toBe("ar");
  });

  it("rejects an unsupported locale", async () => {
    const actor = await actorFor();
    expect(await codeOf(setLocale(deps, actor, "fr"))).toBe("VALIDATION");
    const user = await testDb.user.findUniqueOrThrow({ where: { id: actor.id } });
    expect(user.locale).toBeNull();
  });

  it("rejects a null actor", async () => {
    expect(await codeOf(setLocale(deps, null, "de"))).toBe("UNAUTHENTICATED");
  });
});

describe("applyBootstrapRole", () => {
  async function roleOf(id: string) {
    return (await testDb.user.findUniqueOrThrow({ where: { id } })).role;
  }

  it("makes a matching email SUPER_ADMIN, ignoring case", async () => {
    const user = await createUser({ email: "boss@example.test" });
    const changed = await applyBootstrapRole(deps, user.id, "boss@example.test", "Boss@Example.TEST");
    expect(changed).toBe(true);
    expect(await roleOf(user.id)).toBe("SUPER_ADMIN");
  });

  it("keeps PLAYER for a different email", async () => {
    const user = await createUser();
    expect(await applyBootstrapRole(deps, user.id, "other@example.test", "boss@example.test")).toBe(false);
    expect(await roleOf(user.id)).toBe("PLAYER");
  });

  it("keeps PLAYER when no bootstrap email is set", async () => {
    const user = await createUser();
    expect(await applyBootstrapRole(deps, user.id, "boss@example.test", undefined)).toBe(false);
    expect(await applyBootstrapRole(deps, user.id, "boss@example.test", "")).toBe(false);
    expect(await roleOf(user.id)).toBe("PLAYER");
  });
});
