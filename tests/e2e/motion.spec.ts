import { expect, inDays, test, type Seeder } from "./fixtures";
import type { Page } from "@playwright/test";

interface Recorded {
  /** Transition types React passed to `document.startViewTransition`. */
  types: string[] | null;
  /**
   * Pseudo-element animations with a duration above zero once the transition was ready.
   * (Chromium always adds zero-duration script animations to keep the group's size in
   * sync; those are not visible motion, so they are left out.)
   */
  animations: string[];
}

declare global {
  interface Window {
    __viewTransitions: Recorded[];
  }
}

/** Records every `document.startViewTransition` call, its types and its pseudo-element animations. */
async function recordViewTransitions(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.__viewTransitions = [];
    const original = document.startViewTransition?.bind(document);
    if (!original) return;
    document.startViewTransition = (arg?: ViewTransitionUpdateCallback | StartViewTransitionOptions) => {
      const entry: Recorded = {
        types: arg && typeof arg === "object" && arg.types ? Array.from(arg.types) : null,
        animations: [],
      };
      window.__viewTransitions.push(entry);
      const transition = original(arg);
      transition.ready
        .then(() => {
          entry.animations = document
            .getAnimations()
            .filter(
              (a) =>
                ((a.effect as KeyframeEffect | null)?.pseudoElement ?? "").startsWith("::view-transition") &&
                Number(a.effect?.getTiming().duration ?? 0) > 0,
            )
            .map((a) => `${(a.effect as KeyframeEffect).pseudoElement}|${a instanceof CSSAnimation ? a.animationName : "script"}|${String(a.effect?.getTiming().duration)}`);
        })
        .catch(() => undefined);
      return transition;
    };
  });
}

const recorded = (page: Page): Promise<Recorded[]> => page.evaluate(() => window.__viewTransitions);

async function seedOneMatch(seed: Seeder): Promise<{ matchId: string; location: string }> {
  const admin = await seed.seedUser({ role: "ADMIN", name: seed.name("Admin") });
  const location = seed.name("Arena");
  const matchId = await seed.seedMatch({ kickoffAt: inDays(2), capacity: 10, location, createdById: admin });
  return { matchId, location };
}

test.describe("motion", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, "Desktop only");

  test("forward and back navigation start a view transition", async ({ page, seed }) => {
    const { matchId, location } = await seedOneMatch(seed);
    await recordViewTransitions(page);
    await page.goto("/en/matches");

    await page.getByRole("link", { name: new RegExp(location) }).click();
    await expect(page).toHaveURL(new RegExp(`/en/matches/${matchId}$`));
    await expect.poll(async () => (await recorded(page)).some((r) => r.types?.includes("nav-forward"))).toBe(true);

    await page.getByRole("link", { name: "All matches" }).click();
    await expect(page).toHaveURL(/\/en\/matches$/);
    await expect.poll(async () => (await recorded(page)).some((r) => r.types?.includes("nav-back"))).toBe(true);

    // The transitions animated: pseudo-element animations were running.
    await expect
      .poll(async () => (await recorded(page)).filter((r) => r.animations.length > 0).length)
      .toBeGreaterThanOrEqual(2);
  });

  test("the header sign-in link slides and the logo crossfades", async ({ page }) => {
    await recordViewTransitions(page);
    await page.goto("/en/matches");

    await page.locator("header").getByRole("link", { name: "Sign in with Google" }).click();
    await expect(page).toHaveURL(/\/en\/login\?callbackUrl=%2Fen%2Fmatches$/);
    await expect
      .poll(async () => (await recorded(page)).some((r) => r.types?.includes("nav-forward") && r.animations.some((a) => a.includes("|slide|"))))
      .toBe(true);

    await page.locator("header").getByRole("link", { name: "MatchFootballMates" }).click();
    await expect(page).toHaveURL(/\/en$/);
    // No direction type: the default crossfade runs instead of nothing.
    await expect
      .poll(async () => (await recorded(page)).some((r) => !r.types?.length && r.animations.some((a) => a.includes("|fade|"))))
      .toBe(true);
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("list, match and back run no view-transition animations", async ({ page, seed }) => {
      const { matchId, location } = await seedOneMatch(seed);
      await recordViewTransitions(page);
      await page.goto("/en/matches");
      await page.getByRole("link", { name: new RegExp(location) }).click();
      await expect(page).toHaveURL(new RegExp(`/en/matches/${matchId}$`));
      await page.getByRole("link", { name: "All matches" }).click();
      await expect(page).toHaveURL(/\/en\/matches$/);

      // The navigation still asks for a transition, but no animation is attached.
      await expect.poll(async () => (await recorded(page)).length).toBeGreaterThanOrEqual(2);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const all = await recorded(page);
      expect(all.flatMap((r) => r.animations)).toEqual([]);
    });

    test("the landing page shows its hero at once", async ({ page }) => {
      await page.goto("/en");
      const headline = page.getByRole("heading", { level: 1 });
      await expect(headline).toBeVisible();
      await expect(headline).toHaveCSS("opacity", "1");
      await expect(headline).toHaveCSS("animation-name", "none");
      expect(await page.locator(".rise").first().evaluate((el) => el.getAnimations().length)).toBe(0);
      expect(await page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation).length)).toBe(0);
    });
  });

  test("the landing page animates its hero", async ({ page }) => {
    await page.goto("/en");
    const headline = page.getByRole("heading", { level: 1 });
    await expect(headline).toBeVisible();
    await expect(headline).toHaveCSS("animation-name", "rise");
  });
});
