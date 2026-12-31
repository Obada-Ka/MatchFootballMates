import { expect, expectNoHorizontalScroll, inDays, test } from "./fixtures";

test("seats, waitlist and automatic promotion", async ({ page, seed }) => {
  const admin = await seed.seedUser({ role: "ADMIN", name: seed.name("Admin") });
  const a = await seed.seedUser({ name: seed.name("Anna") });
  const b = await seed.seedUser({ name: seed.name("Ben") });
  const c = await seed.seedUser({ name: seed.name("Cem") });
  const matchId = await seed.seedMatch({ kickoffAt: inDays(2), capacity: 2, createdById: admin });
  const url = `/en/matches/${matchId}`;

  // A takes a seat. The request is held back to observe the pending state.
  await seed.loginAs(page, a);
  await page.goto(url);
  let release = (): void => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**${url}`, async (route) => {
    if (route.request().method() === "POST") await gate;
    await route.continue();
  });
  const take = page.getByRole("button", { name: "Take a seat" });
  await take.click();
  const working = page.getByRole("button", { name: "Working…" });
  await expect(working).toBeDisabled();
  await expect(working).toHaveAttribute("aria-busy", "true");
  release();
  await expect(page.getByText("You're in")).toBeVisible();
  await expect(page.getByText("1 / 2")).toBeVisible();
  await page.unroute(`**${url}`);
  await expectNoHorizontalScroll(page);

  // B takes the second seat.
  await seed.loginAs(page, b);
  await page.goto(url);
  await page.getByRole("button", { name: "Take a seat" }).click();
  await expect(page.getByText("You're in")).toBeVisible();
  await expect(page.getByText("2 / 2")).toBeVisible();

  // C finds the match full and joins the waitlist.
  await seed.loginAs(page, c);
  await page.goto(url);
  await page.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(page.getByText("Waitlist #1", { exact: true })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // A leaves; C is promoted.
  await seed.loginAs(page, a);
  await page.goto(url);
  await page.getByRole("button", { name: "Leave", exact: true }).click();
  // C was promoted, so the match is full again for A.
  await expect(page.getByRole("button", { name: "Join the waitlist" })).toBeVisible();

  await seed.loginAs(page, c);
  await page.goto(url);
  await page.reload();
  await expect(page.getByText("You have a seat")).toBeVisible();
  await expect(page.getByRole("button", { name: "Leave", exact: true })).toBeVisible();
  await expectNoHorizontalScroll(page);
});
