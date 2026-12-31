import { randomBytes } from "node:crypto";
import { expect, test as base, type Page } from "@playwright/test";
import { Client } from "pg";
import { E2E_DATABASE_URL } from "./env";

export type Role = "PLAYER" | "ADMIN" | "SUPER_ADMIN";
export type Position = "GOALKEEPER" | "DEFENDER" | "MIDFIELDER" | "FORWARD";

/** Ids of the rows one test created, so cleanup deletes only those. */
export interface Created {
  users: string[];
  matches: string[];
}

export function newPrefix(): string {
  return `e2e-${randomBytes(4).toString("hex")}-`;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const inHours = (h: number): Date => new Date(Date.now() + h * HOUR);
export const inDays = (d: number): Date => new Date(Date.now() + d * DAY);

/** Seeds rows in the test database with unique ids and removes them again. */
export class Seeder {
  readonly prefix = newPrefix();
  readonly created: Created = { users: [], matches: [] };
  private counter = 0;

  constructor(private readonly client: Client) {}

  private id(kind: string): string {
    this.counter += 1;
    return `${this.prefix}${kind}${this.counter}`;
  }

  /** A unique, readable name such as "e2e-1a2b3c4d-Alice". */
  name(label: string): string {
    return `${this.prefix}${label}`;
  }

  async seedUser({ role = "PLAYER", name }: { role?: Role; name: string }): Promise<string> {
    const id = this.id("u");
    await this.client.query(
      `INSERT INTO users (id, name, email, role, created_at, updated_at)
       VALUES ($1, $2, $3, $4::role, now(), now())`,
      [id, name, `${id}@example.test`, role],
    );
    this.created.users.push(id);
    return id;
  }

  async seedMatch(input: {
    kickoffAt: Date;
    capacity: number;
    status?: "SCHEDULED" | "CANCELLED";
    location?: string;
    createdById: string;
  }): Promise<string> {
    const id = this.id("m");
    await this.client.query(
      `INSERT INTO matches (id, kickoff_at, location, capacity, status, created_by_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5::match_status, $6, now(), now())`,
      [
        id,
        input.kickoffAt,
        input.location ?? `${this.prefix}Pitch`,
        input.capacity,
        input.status ?? "SCHEDULED",
        input.createdById,
      ],
    );
    this.created.matches.push(id);
    return id;
  }

  async seedRegistration(input: {
    matchId: string;
    userId: string;
    status: "SEATED" | "WAITLISTED" | "CANCELLED";
    queuedAt: Date;
  }): Promise<void> {
    await this.client.query(
      `INSERT INTO registrations (id, match_id, user_id, status, queued_at, seated_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4::registration_status, $5, $6, now(), now())`,
      [
        this.id("r"),
        input.matchId,
        input.userId,
        input.status,
        input.queuedAt,
        input.status === "SEATED" ? input.queuedAt : null,
      ],
    );
  }

  async seedRating(input: {
    matchId: string;
    playerId: string;
    scoreHalves: number;
    position: Position;
    createdById: string;
  }): Promise<void> {
    await this.client.query(
      `INSERT INTO ratings (id, match_id, player_id, score_halves, "position", created_by_id, updated_by_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5::"position", $6, $6, now(), now())`,
      [this.id("s"), input.matchId, input.playerId, input.scoreHalves, input.position, input.createdById],
    );
  }

  /** Inserts a database session and sets the Auth.js cookie (http, so no `__Secure-` prefix). */
  async loginAs(page: Page, userId: string): Promise<void> {
    const token = randomBytes(24).toString("hex");
    await this.client.query(
      `INSERT INTO sessions (session_token, user_id, expires, created_at, updated_at)
       VALUES ($1, $2, now() + interval '1 day', now(), now())`,
      [token, userId],
    );
    const context = page.context();
    await context.clearCookies({ name: "authjs.session-token" });
    await context.addCookies([
      { name: "authjs.session-token", value: token, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" },
    ]);
  }

  /** Deletes only this test's rows, children first. */
  async cleanup(): Promise<void> {
    await cleanup(this.client, this.created);
  }
}

export async function cleanup(client: Client, ids: Created): Promise<void> {
  const { users, matches } = ids;
  await client.query("DELETE FROM ratings WHERE match_id = ANY($1) OR player_id = ANY($2)", [matches, users]);
  await client.query("DELETE FROM registrations WHERE match_id = ANY($1) OR user_id = ANY($2)", [matches, users]);
  await client.query("DELETE FROM sessions WHERE user_id = ANY($1)", [users]);
  await client.query("DELETE FROM matches WHERE id = ANY($1)", [matches]);
  await client.query("DELETE FROM users WHERE id = ANY($1)", [users]);
}

export const test = base.extend<{ seed: Seeder }>({
  seed: async ({}, provide) => {
    const client = new Client({ connectionString: E2E_DATABASE_URL });
    await client.connect();
    const seeder = new Seeder(client);
    try {
      await provide(seeder);
    } finally {
      try {
        await seeder.cleanup();
      } finally {
        await client.end();
      }
    }
  },
});

export { expect };

/** The page must not scroll sideways (a content box wider than the viewport). */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    )
    .toBeLessThanOrEqual(0);
}

/** On a phone the header controls sit behind the menu button; open it if it is shown. */
export async function openHeaderMenu(page: Page): Promise<void> {
  // Its label switches between "Menu" and "Close", so find it by what it controls.
  const button = page.locator("header button[aria-controls]");
  if (await button.isVisible()) {
    if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true");
  }
}
