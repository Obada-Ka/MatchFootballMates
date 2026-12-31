import { expect, expectNoHorizontalScroll, openHeaderMenu, test } from "./fixtures";

test("Arabic renders right to left", async ({ page }) => {
  await page.goto("/ar/matches");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectNoHorizontalScroll(page);
});

test("the language switcher keeps the page and the query", async ({ page }) => {
  await page.goto("/en/matches?page=1");
  await openHeaderMenu(page);
  await page.getByLabel("Language").selectOption("ar");
  await expect(page).toHaveURL(/\/ar\/matches\?page=1$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === "NEXT_LOCALE")?.value).toBe("ar");
  await expectNoHorizontalScroll(page);
});

test("the theme cookie is rendered into the first HTML response", async ({ request }) => {
  const dark = await request.get("/en/matches", { headers: { cookie: "theme=dark" } });
  expect(dark.ok()).toBe(true);
  expect(await dark.text()).toMatch(/<html[^>]*data-theme="dark"/);

  const light = await request.get("/en/matches", { headers: { cookie: "theme=light" } });
  expect(await light.text()).toMatch(/<html[^>]*data-theme="light"/);
});

test("the theme toggle switches at once and survives a reload", async ({ page }) => {
  await page.goto("/en/matches");
  await page.evaluate(() => {
    (window as unknown as { __noReload: boolean }).__noReload = true;
  });
  await openHeaderMenu(page);
  await page.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
  // Same document: nothing reloaded.
  expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
  await expectNoHorizontalScroll(page);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await openHeaderMenu(page);
  await expect(page.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
});
