import { PrismaAdapter } from "@auth/prisma-adapter";
import type { Adapter } from "next-auth/adapters";
import { describe, expect, it } from "vitest";
import { can, type Actor } from "@/server/authz/policy";
import { makeDeps } from "@/server/deps";
import { DomainError, type ErrorCode } from "@/server/errors";
import { listUsers } from "@/server/users/queries";
import { assertNotLastSuperAdmin, setUserRole } from "@/server/users/service";
import { createUser } from "./helpers";
import { testDb } from "./setup";

const NOW = new Date("2027-02-01T10:00:00Z");
const deps = makeDeps(testDb, () => NOW);

type Made = Awaited<ReturnType<typeof createUser>>;
const actorOf = (u: Made): Actor => ({ id: u.id, role: u.role });

async function codeOf(p: Promise<unknown>): Promise<ErrorCode | "OK" | "OTHER"> {
  try {
    await p;
    return "OK";
  } catch (e) {
    return e instanceof DomainError ? e.code : "OTHER";
  }
}

const roleOf = async (id: string) =>
  (await testDb.user.findUniqueOrThrow({ where: { id } })).role;

describe("setUserRole", () => {
  it("promotes and demotes, persists the role and stamps updated_at from the clock", async () => {
    const boss = await createUser({ role: "SUPER_ADMIN" });
    const player = await createUser();
    const admin = await createUser({ role: "ADMIN" });

    expect(await setUserRole(deps, actorOf(boss), { targetUserId: player.id, newRole: "ADMIN" })).toEqual({
      userId: player.id,
      role: "ADMIN",
    });
    expect(await roleOf(player.id)).toBe("ADMIN");
    await setUserRole(deps, actorOf(boss), { targetUserId: player.id, newRole: "SUPER_ADMIN" });
    expect(await roleOf(player.id)).toBe("SUPER_ADMIN");
    await setUserRole(deps, actorOf(boss), { targetUserId: admin.id, newRole: "PLAYER" });
    expect(await roleOf(admin.id)).toBe("PLAYER");

    const stored = await testDb.user.findUniqueOrThrow({ where: { id: admin.id } });
    expect(stored.updatedAt.getTime()).toBe(NOW.getTime());
  });

  it("is idempotent when the role is unchanged", async () => {
    const boss = await createUser({ role: "SUPER_ADMIN" });
    const admin = await createUser({ role: "ADMIN" });
    const res = await setUserRole(deps, actorOf(boss), { targetUserId: admin.id, newRole: "ADMIN" });
    expect(res).toEqual({ userId: admin.id, role: "ADMIN" });
    const stored = await testDb.user.findUniqueOrThrow({ where: { id: admin.id } });
    expect(stored.updatedAt.getTime()).not.toBe(NOW.getTime());
  });

  it("refuses a change to oneself, even for a super admin", async () => {
    const boss = await createUser({ role: "SUPER_ADMIN" });
    await createUser({ role: "SUPER_ADMIN" });
    expect(await codeOf(setUserRole(deps, actorOf(boss), { targetUserId: boss.id, newRole: "PLAYER" }))).toBe(
      "FORBIDDEN",
    );
    expect(await roleOf(boss.id)).toBe("SUPER_ADMIN");
  });

  it.each(["ADMIN", "PLAYER"] as const)("refuses an actor with role %s", async (role) => {
    const actor = await createUser({ role });
    const target = await createUser();
    expect(await codeOf(setUserRole(deps, actorOf(actor), { targetUserId: target.id, newRole: "ADMIN" }))).toBe(
      "FORBIDDEN",
    );
    expect(await roleOf(target.id)).toBe("PLAYER");
  });

  it("NOT_FOUND for an unknown target, VALIDATION for an invalid role", async () => {
    const boss = await createUser({ role: "SUPER_ADMIN" });
    const player = await createUser();
    expect(await codeOf(setUserRole(deps, actorOf(boss), { targetUserId: "nope", newRole: "ADMIN" }))).toBe(
      "NOT_FOUND",
    );
    expect(await codeOf(setUserRole(deps, actorOf(boss), { targetUserId: player.id, newRole: "OWNER" }))).toBe(
      "VALIDATION",
    );
  });

  it("the guard refuses to remove the only super admin, and allows it with two", () => {
    expect(() => assertNotLastSuperAdmin(["a"], "a", "ADMIN")).toThrowError(
      expect.objectContaining({ code: "LAST_SUPER_ADMIN" }),
    );
    expect(() => assertNotLastSuperAdmin(["a", "b"], "a", "ADMIN")).not.toThrow();
    expect(() => assertNotLastSuperAdmin(["a"], "a", "SUPER_ADMIN")).not.toThrow();
  });

  it("two super admins demoting each other at once leave exactly one, 20 times", async () => {
    for (let round = 0; round < 20; round += 1) {
      await testDb.user.deleteMany();
      const a = await createUser({ role: "SUPER_ADMIN" });
      const b = await createUser({ role: "SUPER_ADMIN" });
      const results = await Promise.all([
        codeOf(setUserRole(deps, actorOf(a), { targetUserId: b.id, newRole: "PLAYER" })),
        codeOf(setUserRole(deps, actorOf(b), { targetUserId: a.id, newRole: "PLAYER" })),
      ]);
      expect(results.filter((r) => r === "OK")).toHaveLength(1);
      const failed = results.find((r) => r !== "OK");
      expect(["FORBIDDEN", "LAST_SUPER_ADMIN"]).toContain(failed);
      expect(await testDb.user.count({ where: { role: "SUPER_ADMIN" } })).toBe(1);
    }
  }, 60_000);

  it("a role change applies at once to an existing session", async () => {
    const boss = await createUser({ role: "SUPER_ADMIN" });
    const admin = await createUser({ role: "ADMIN" });
    const adapter = PrismaAdapter(testDb as unknown as Parameters<typeof PrismaAdapter>[0]) as Required<
      Pick<Adapter, "createSession" | "getSessionAndUser">
    >;
    await adapter.createSession({
      sessionToken: "role-tok",
      userId: admin.id,
      expires: new Date(Date.now() + 3_600_000),
    });
    const before = (await adapter.getSessionAndUser("role-tok"))?.user;
    expect(before).toMatchObject({ role: "ADMIN" });
    expect(can({ id: admin.id, role: before!.role }, "match:manage", null)).toBe(true);

    await setUserRole(deps, actorOf(boss), { targetUserId: admin.id, newRole: "PLAYER" });

    const after = (await adapter.getSessionAndUser("role-tok"))?.user;
    expect(after).toMatchObject({ role: "PLAYER" });
    expect(can({ id: admin.id, role: after!.role }, "match:manage", null)).toBe(false);
  });
});

describe("listUsers", () => {
  it("is forbidden for a player and an admin", async () => {
    const player = await createUser();
    const admin = await createUser({ role: "ADMIN" });
    expect(await codeOf(listUsers(deps, actorOf(player), { page: 1 }))).toBe("FORBIDDEN");
    expect(await codeOf(listUsers(deps, actorOf(admin), { page: 1 }))).toBe("FORBIDDEN");
  });

  it("orders super admins first, then admins, then players, by name; searches name and email", async () => {
    const boss = await createUser({ role: "SUPER_ADMIN", name: "Zed Boss", email: "zed@example.test" });
    await createUser({ role: "ADMIN", name: "Mia", email: "mia@example.test" });
    await createUser({ name: "bob", email: "bob@example.test" });
    await createUser({ name: "Anna", email: "anna@club.test" });
    await createUser({ role: "SUPER_ADMIN", name: "Carl", email: "carl@example.test" });

    const all = await listUsers(deps, actorOf(boss), { page: 1 });
    expect(all.total).toBe(5);
    expect(all.rows.map((r) => r.name)).toEqual(["Carl", "Zed Boss", "Mia", "Anna", "bob"]);
    expect(all.rows[0]).toMatchObject({ email: "carl@example.test", role: "SUPER_ADMIN" });

    const byName = await listUsers(deps, actorOf(boss), { page: 1, q: "BOB" });
    expect(byName.rows.map((r) => r.name)).toEqual(["bob"]);
    const byEmail = await listUsers(deps, actorOf(boss), { page: 1, q: "@CLUB" });
    expect(byEmail.rows.map((r) => r.name)).toEqual(["Anna"]);
    const wildcard = await listUsers(deps, actorOf(boss), { page: 1, q: "%" });
    expect(wildcard.total).toBe(0);
  });

  it("pages 50 at a time", async () => {
    const boss = await createUser({ role: "SUPER_ADMIN" });
    for (let i = 0; i < 54; i += 1) await createUser();
    const p1 = await listUsers(deps, actorOf(boss), { page: 1 });
    const p2 = await listUsers(deps, actorOf(boss), { page: 2 });
    expect(p1.rows).toHaveLength(50);
    expect(p2.rows).toHaveLength(5);
    expect(p1.total).toBe(55);
  });
});
