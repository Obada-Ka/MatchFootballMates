import type { DbOrTx, Tx } from "@/lib/db";

/**
 * Runs `fn` in an interactive transaction with the project's explicit limits.
 * When `db` already is a transaction client, `fn` joins it.
 */
export function withTx<T>(db: DbOrTx, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if ("$transaction" in db) {
    return db.$transaction(fn, { maxWait: 10_000, timeout: 15_000 });
  }
  return fn(db);
}
