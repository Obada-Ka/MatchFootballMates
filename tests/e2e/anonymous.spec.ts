import { expect, expectNoHorizontalScroll, inDays, test } from "./fixtures";

test.describe("anonymous visitor", () => {
  test.describe("language detection", () => {
    // The browser locale sets the Accept-Language header.
    test.use({ locale: "ar" });

    test("/ redirects to the detected locale", async ({ page }) => {
      await page.goto("/");
      await expect(page).toHaveURL(/\/ar$/);
      await expect(page.locator("html")).toHaveAttribute("lang", "ar");
      await expectNoHorizontalScroll(page);
    });
  });

  test("the landing page renders in English", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Grab your seat.");
    await expectNoHorizontalScroll(page);
  });

  test("lists a match with seats, status and a sign-in link, and hides player names", async ({ page, seed }) => {
    const admin = await seed.seedUser({ role: "ADMIN", name: seed.name("Admin") });
    const playerName = seed.name("Hidden-Player");
    const player = await seed.seedUser({ name: playerName });
    const location = seed.name("Stadium");
    const matchId = await seed.seedMatch({ kickoffAt: inDays(3), capacity: 10, location, createdById: admin });
    await seed.seedRegistration({ matchId, userId: player, status: "SEATED", queuedAt: new Date() });

    await page.goto("/en/matches");
    const card = page.locator("article", { hasText: location });
    await expect(card.getByText("1 / 10")).toBeVisible();
    await expect(card.getByText("Open", { exact: true })).toBeVisible();
    const signIn = card.getByRole("link", { name: "Sign in with Google to join" });
    await expect(signIn).toHaveAttribute("href", `/en/login?callbackUrl=%2Fen%2Fmatches%2F${matchId}`);
    await expectNoHorizontalScroll(page);

    await page.goto(`/en/matches/${matchId}`);
    await expect(page.getByText("1 / 10")).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in with Google to join" })).toBeVisible();
    await expect(page.getByText("Sign in to see who is playing.")).toBeVisible();
    await expect(page.locator("body")).not.toContainText(playerName);
    expect(await page.content()).not.toContain(playerName);
    await expectNoHorizontalScroll(page);
  });

  for (const path of ["/en/stats", "/en/me", "/en/admin/matches"]) {
    test(`${path} redirects to the login page`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/en/login\\?callbackUrl=${encodeURIComponent(path)}$`));
      await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
      await expectNoHorizontalScroll(page);
    });
  }

  test("the login page shows the Google button", async ({ page }) => {
    await page.goto("/en/login");
    await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
});
