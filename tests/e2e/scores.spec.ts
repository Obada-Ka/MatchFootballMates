import { expect, expectNoHorizontalScroll, inHours, test } from "./fixtures";

test("an admin scores a player; the player sees no scoring controls", async ({ page, seed }) => {
  const adminName = seed.name("Admin");
  const admin = await seed.seedUser({ role: "ADMIN", name: adminName });
  const playerName = seed.name("Paula");
  const player = await seed.seedUser({ name: playerName });
  // Played: inserted directly, because the services refuse past kick-offs.
  const matchId = await seed.seedMatch({ kickoffAt: inHours(-1), capacity: 10, createdById: admin });
  await seed.seedRegistration({ matchId, userId: player, status: "SEATED", queuedAt: inHours(-48) });
  const url = `/en/matches/${matchId}`;

  await seed.loginAs(page, admin);
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Scores" })).toBeVisible();
  const row = page.getByRole("listitem").filter({ hasText: playerName });
  await row.getByLabel("Score").fill("6.5");
  await row.getByLabel("Position").selectOption({ label: "Defender" });
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.getByText("6.5 · Defender")).toBeVisible();
  await expect(row.getByText("Saved", { exact: true })).toBeVisible();
  await expectNoHorizontalScroll(page);

  await page.reload();
  await expect(row.getByText("6.5 · Defender")).toBeVisible();
  await expect(row.getByText(`Last changed by ${adminName}`)).toBeVisible();

  await seed.loginAs(page, player);
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Seated players" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Scores" })).toHaveCount(0);
  await expect(page.locator('input[name="score"]')).toHaveCount(0);
  await expect(page.getByText("Last changed by")).toHaveCount(0);
  // The label text ships in the message bundle; what must not leak is who scored.
  expect(await page.content()).not.toContain(adminName);
  await expectNoHorizontalScroll(page);
});
