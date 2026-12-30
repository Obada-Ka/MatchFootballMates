import type { DbOrTx } from "@/lib/db";

export type Clock = () => Date;

export const systemClock: Clock = () => new Date();

export type Deps = { db: DbOrTx; clock: Clock };

export function makeDeps(db: DbOrTx, clock: Clock = systemClock): Deps {
  return { db, clock };
}
