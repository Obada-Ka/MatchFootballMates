import { PrismaAdapter } from "@auth/prisma-adapter";
import type { Adapter, AdapterUser } from "next-auth/adapters";
import { beforeAll, describe, expect, it } from "vitest";
import { testDb } from "./setup";

/**
 * Compatibility check: the real Auth.js Prisma adapter against our Prisma 7
 * client and schema. If a field name or constraint drifted, these fail.
 */
type AdapterArg = Parameters<typeof PrismaAdapter>[0];
const adapter = PrismaAdapter(testDb as unknown as AdapterArg) as Required<
  Pick<
    Adapter,
    | "createUser"
    | "linkAccount"
    | "createSession"
    | "getSessionAndUser"
    | "updateSession"
    | "deleteSession"
    | "getUserByAccount"
    | "getUserByEmail"
  >
>;

const IN_30_DAYS = () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

async function newGoogleUser(email = "x@gmail.com"): Promise<AdapterUser> {
  const user = await adapter.createUser(
    // Auth.js passes only the profile fields; role and locale come from DB defaults.
    {
      id: "ignored",
      email,
      emailVerified: null,
      name: "Xavier",
      image: "https://example.test/x.png",
    } as AdapterUser,
  );
  await adapter.linkAccount({
    userId: user.id,
    type: "oidc",
    provider: "google",
    providerAccountId: "g-123",
    access_token: "at",
    refresh_token: "rt",
    expires_at: 1_900_000_000,
    token_type: "bearer",
    scope: "openid email profile",
    id_token: "idt",
    session_state: "ss",
  });
  return user;
}

beforeAll(() => {
  expect(typeof adapter.createUser).toBe("function");
});

describe("Auth.js Prisma adapter against our schema", () => {
  it("createUser stores the user with the PLAYER default", async () => {
    const user = await adapter.createUser({
      id: "ignored",
      email: "a@b.test",
      emailVerified: null,
      name: "A",
    } as AdapterUser);
    expect(user.role).toBe("PLAYER");
    expect(user.locale).toBeNull();
    expect(await adapter.getUserByEmail("a@b.test")).toMatchObject({ id: user.id });
  });

  it("linkAccount and getUserByAccount round-trip every OAuth field", async () => {
    const user = await newGoogleUser();
    const found = await adapter.getUserByAccount({ provider: "google", providerAccountId: "g-123" });
    expect(found?.id).toBe(user.id);
    const account = await testDb.account.findUniqueOrThrow({
      where: { provider_providerAccountId: { provider: "google", providerAccountId: "g-123" } },
    });
    expect(account).toMatchObject({
      userId: user.id,
      type: "oidc",
      access_token: "at",
      refresh_token: "rt",
      expires_at: 1_900_000_000,
      token_type: "bearer",
      scope: "openid email profile",
      id_token: "idt",
      session_state: "ss",
    });
  });

  it("session lifecycle: create, read, update, delete", async () => {
    const user = await newGoogleUser();
    const expires = IN_30_DAYS();
    const created = await adapter.createSession({ sessionToken: "tok-1", userId: user.id, expires });
    expect(created.sessionToken).toBe("tok-1");

    const read = await adapter.getSessionAndUser("tok-1");
    expect(read?.session.userId).toBe(user.id);
    expect(read?.user).toMatchObject({ id: user.id, email: "x@gmail.com", role: "PLAYER", locale: null });

    const later = new Date(expires.getTime() + 60_000);
    const updated = await adapter.updateSession({ sessionToken: "tok-1", expires: later });
    expect(updated?.expires.getTime()).toBe(later.getTime());

    await adapter.deleteSession("tok-1");
    expect(await adapter.getSessionAndUser("tok-1")).toBeNull();
  });

  it("a role change is visible on the next getSessionAndUser", async () => {
    const user = await newGoogleUser();
    await adapter.createSession({ sessionToken: "tok-2", userId: user.id, expires: IN_30_DAYS() });
    expect((await adapter.getSessionAndUser("tok-2"))?.user).toMatchObject({ role: "PLAYER" });

    await testDb.user.update({ where: { id: user.id }, data: { role: "ADMIN", locale: "ar" } });

    expect((await adapter.getSessionAndUser("tok-2"))?.user).toMatchObject({
      role: "ADMIN",
      locale: "ar",
    });
  });
});
