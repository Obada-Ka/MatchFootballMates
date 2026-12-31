import { DomainError } from "../errors";

export type Role = "PLAYER" | "ADMIN" | "SUPER_ADMIN";

export type Actor = { readonly id: string; readonly role: Role };

type Resources = {
  "match:manage": null;
  "registration:join": null;
  "registration:cancelOwn": { userId: string };
  "registration:remove": null;
  "attendance:mark": null;
  "rating:write": { playerId: string };
  "stats:view": null;
  "history:view": { playerId: string };
  "role:assign": { targetUserId: string; newRole: Role };
  "user:list": null;
};

export type Action = keyof Resources;

/** Actions each role gains on top of the role below it. */
export const PLAYER_ACTIONS: readonly Action[] = [
  "registration:join",
  "registration:cancelOwn",
  "stats:view",
  "history:view",
];
export const ADMIN_EXTRA_ACTIONS: readonly Action[] = [
  "match:manage",
  "registration:remove",
  "attendance:mark",
  "rating:write",
];
export const SUPER_ADMIN_EXTRA_ACTIONS: readonly Action[] = [
  "role:assign",
  "user:list",
];

const playerSet: ReadonlySet<Action> = new Set(PLAYER_ACTIONS);
const adminSet: ReadonlySet<Action> = new Set([
  ...playerSet,
  ...ADMIN_EXTRA_ACTIONS,
]);
const superAdminSet: ReadonlySet<Action> = new Set([
  ...adminSet,
  ...SUPER_ADMIN_EXTRA_ACTIONS,
]);

export const grants: Readonly<Record<Role, ReadonlySet<Action>>> = {
  PLAYER: playerSet,
  ADMIN: adminSet,
  SUPER_ADMIN: superAdminSet,
};

type Conditions = {
  [A in Action]?: (actor: Actor, resource: Resources[A]) => boolean;
};

const conditions: Conditions = {
  "registration:cancelOwn": (a, r) => r.userId === a.id,
  "rating:write": (a, r) => r.playerId !== a.id,
  "role:assign": (a, r) => r.targetUserId !== a.id,
};

export function can<A extends Action>(
  actor: Actor | null,
  action: A,
  resource: Resources[A],
): boolean {
  if (!actor) return false;
  if (!grants[actor.role].has(action)) return false;
  const condition = conditions[action] as
    | ((actor: Actor, resource: Resources[A]) => boolean)
    | undefined;
  return condition ? condition(actor, resource) : true;
}

export function assertCan<A extends Action>(
  actor: Actor | null,
  action: A,
  resource: Resources[A],
): asserts actor is Actor {
  if (!actor) throw new DomainError("UNAUTHENTICATED");
  if (!can(actor, action, resource)) {
    throw new DomainError("FORBIDDEN", `Not allowed: ${action}`);
  }
}
