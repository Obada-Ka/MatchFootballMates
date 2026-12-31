import { expect, test } from "./fixtures";

/** Relative luminance and WCAG contrast ratio from computed `rgb(...)` colours. */
function contrast(a: string, b: string): number {
  const lum = (rgb: string) => {
    const [r, g, bl] = (rgb.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (bl ?? 0);
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`header sign-in button is readable in ${colorScheme} mode, also on hover`, async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) < 1024, "Desktop header only");
    await page.emulateMedia({ colorScheme });
    await page.goto("/en");
    const cta = page.locator("header").getByRole("link", { name: "Sign in with Google" });
    const read = () => cta.evaluate((el) => ({ color: getComputedStyle(el).color, bg: getComputedStyle(el).backgroundColor }));

    const normal = await read();
    expect(contrast(normal.color, normal.bg)).toBeGreaterThanOrEqual(4.5);

    await cta.hover();
    await expect.poll(async () => contrast((await read()).color, (await read()).bg)).toBeGreaterThanOrEqual(4.5);
  });
}

test("clickable controls show a pointer cursor, disabled ones do not", async ({ page }) => {
  await page.goto("/en/login");
  const cursor = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).cursor);
  expect(await cursor("main button[type=submit]")).toBe("pointer");
  await page.evaluate(() => {
    const b = document.createElement("button");
    b.id = "probe";
    b.disabled = true;
    document.body.append(b);
  });
  expect(await cursor("#probe")).toBe("not-allowed");
});
