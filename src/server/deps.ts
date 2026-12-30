export type Clock = () => Date;

export const systemClock: Clock = () => new Date();

export type Deps<Db> = { db: Db; clock: Clock };

export function makeDeps<Db>(db: Db, clock: Clock = systemClock): Deps<Db> {
  return { db, clock };
}
