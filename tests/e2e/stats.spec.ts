import { expect, expectNoHorizontalScroll, test } from "./fixtures";

// Fixed, long-past dates keep the test independent of the real clock:
// 2026-W10 is Mon 2 to Sun 8 March 2026 (Europe/Berlin), month 2026-03.
const WEEK = "2026-W10";
const MONTH = "2026-03";

test("stats table and player history", async ({ page, seed }) => {
  const admin = await seed.seedUser({ role: "ADMIN", name: seed.name("Admin") });
  const viewer = await seed.seedUser({ name: seed.name("Viewer") });
  const pName = seed.name("Pia");
  const qName = seed.name("Quinn");
  const p = await seed.seedUser({ name: pName });
  const q = await seed.seedUser({ name: qName });

  const first = await seed.seedMatch({ kickoffAt: new Date("2026-03-03T18:00:00Z"), capacity: 10, createdById: admin });
  const second = await seed.seedMatch({ kickoffAt: new Date("2026-03-04T18:00:00Z"), capacity: 10, createdById: admin });
  for (const matchId of [first, second]) {
    await seed.seedRegistration({ matchId, userId: p, status: "SEATED", queuedAt: new Date("2026-03-01T10:00:00Z") });
  }
  await seed.seedRegistration({ matchId: first, userId: q, status: "SEATED", queuedAt: new Date("2026-03-01T10:00:00Z") });
  await seed.seedRating({ matchId: first, playerId: p, scoreHalves: 13, position: "DEFENDER", createdById: admin });
  await seed.seedRating({ matchId: second, playerId: p, scoreHalves: 14, position: "FORWARD", createdById: admin });

  await seed.loginAs(page, viewer);
  await page.goto(`/en/stats?week=${WEEK}&month=${MONTH}`);
  await expect(page.getByRole("heading", { name: "Stats", level: 1 })).toBeVisible();
  const pRow = page.getByRole("row").filter({ hasText: pName });
  // Week: matches, total, avg; month: the same; all time: the same.
  await expect(pRow.getByRole("cell").filter({ hasText: /^13\.5$/ })).toHaveCount(3);
  await expect(pRow.getByRole("cell").filter({ hasText: /^6\.75$/ })).toHaveCount(3);
  const qRow = page.getByRole("row").filter({ hasText: qName });
  await expect(qRow.getByRole("cell").filter({ hasText: /^–$/ })).toHaveCount(9);
  await expectNoHorizontalScroll(page);

  await page.getByRole("link", { name: `Open the history of ${pName}` }).click();
  await expect(page).toHaveURL(new RegExp(`/en/players/${p}$`));
  await expect(page.getByRole("heading", { name: pName, level: 1 })).toBeVisible();
  await expect(page.getByRole("row", { name: /Week 10, 2026/ })).toContainText("13.5");
  await expect(page.getByRole("row", { name: /March 2026/ })).toContainText("6.75");
  const matches = page.getByRole("table", { name: "Every match" });
  await expect(matches.getByRole("row")).toHaveCount(3);
  // Newest first, each with the running total up to and including that match.
  await expect(matches.getByRole("row").nth(1)).toContainText("Forward");
  await expect(matches.getByRole("row").nth(1)).toContainText("13.5");
  await expect(matches.getByRole("row").nth(2)).toContainText("Defender");
  await expect(matches.getByRole("row").nth(2)).toContainText("6.5");
  await expectNoHorizontalScroll(page);
});
