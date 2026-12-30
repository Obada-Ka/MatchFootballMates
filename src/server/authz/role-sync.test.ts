import { describe, expect, it } from "vitest";
import type { Role as DbRole } from "@/generated/prisma/client";
import type { Role as PolicyRole } from "./policy";

// Compile-time guard: fails `npm run typecheck` if the policy's Role union
// and the Prisma Role enum ever drift apart.
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const rolesInSync: Equal<PolicyRole, `${DbRole}`> = true;

describe("Role", () => {
  it("matches the database enum", () => {
    expect(rolesInSync).toBe(true);
  });
});
