import type { DefaultSession } from "next-auth";
import type { Role } from "@/generated/prisma/client";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
      locale: string | null;
      name: string | null;
    } & Omit<DefaultSession["user"], "name">;
  }

  interface User {
    role?: Role;
    locale?: string | null;
  }
}

declare module "next-auth/adapters" {
  interface AdapterUser {
    role: Role;
    locale: string | null;
  }
}
