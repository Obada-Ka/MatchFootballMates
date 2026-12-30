import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "@/generated/prisma/client";

export const DEFAULT_DATABASE_URL = "postgresql://mfm:mfm@localhost:5432/mfm";

export type Db = PrismaClient;
/** The client handed to the callback of `db.$transaction(async (tx) => ...)`. */
export type Tx = Prisma.TransactionClient;
export type DbOrTx = Db | Tx;

/** Creates a client with the pg driver adapter. Does not connect until first query. */
export function createPrismaClient(url: string, options: { max?: number } = {}): Db {
  const adapter = new PrismaPg({ connectionString: url, max: options.max });
  return new PrismaClient({ adapter });
}

const globalForDb = globalThis as unknown as { __mfmDb?: Db };

let cached: Db | undefined;

/** Lazy app-wide client. Nothing connects at import time. */
export function getDb(): Db {
  if (process.env.NODE_ENV !== "production" && globalForDb.__mfmDb) {
    return globalForDb.__mfmDb;
  }
  cached ??= createPrismaClient(process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL);
  if (process.env.NODE_ENV !== "production") globalForDb.__mfmDb = cached;
  return cached;
}
