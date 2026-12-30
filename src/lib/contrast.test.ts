import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DARK_TOKENS,
  LIGHT_TOKENS,
  TOKEN_NAMES,
  type TokenName,
  type TokenTable,
} from "./theme-tokens";

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) throw new Error(`Not a hex colour: ${hex}`);
  const n = parseInt(m[1], 16);
  return (
    0.2126 * channel((n >> 16) & 255) +
    0.7152 * channel((n >> 8) & 255) +
    0.0722 * channel(n & 255)
  );
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

const MIN = 4.5;
const BACKGROUNDS: TokenName[] = ["bg", "surface", "surface-2"];

const themes: [string, TokenTable][] = [
  ["light", LIGHT_TOKENS],
  ["dark", DARK_TOKENS],
];

describe("contrast helper", () => {
  it("computes the WCAG extremes", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#777777")).toBeCloseTo(1, 5);
  });
});

describe.each(themes)("%s theme contrast", (_name, t) => {
  const textOnAll: TokenName[] = ["text", "text-muted", "text-subtle"];
  for (const fg of textOnAll) {
    for (const bg of BACKGROUNDS) {
      it(`${fg} on ${bg} >= ${MIN}`, () => {
        expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(MIN);
      });
    }
  }

  for (const fg of ["accent-text", "warn-text"] as const) {
    for (const bg of ["bg", "surface"] as const) {
      it(`${fg} on ${bg} >= ${MIN}`, () => {
        expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(MIN);
      });
    }
  }

  it(`on-accent on accent >= ${MIN}`, () => {
    expect(contrast(t["on-accent"], t.accent)).toBeGreaterThanOrEqual(MIN);
  });

  it(`on-warn on warn >= ${MIN}`, () => {
    expect(contrast(t["on-warn"], t.warn)).toBeGreaterThanOrEqual(MIN);
  });
});

describe("globals.css", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

  function block(selector: string, from = 0): string {
    const start = css.indexOf(selector, from);
    expect(start, `selector ${selector}`).toBeGreaterThanOrEqual(0);
    const open = css.indexOf("{", start);
    const close = css.indexOf("}", open);
    return css.slice(open + 1, close);
  }

  function declares(body: string, table: TokenTable): void {
    for (const name of TOKEN_NAMES) {
      expect(body, `--${name}`).toContain(`--${name}: ${table[name]};`);
    }
  }

  it("declares the light tokens", () => {
    declares(block(":root, [data-theme=light]"), LIGHT_TOKENS);
  });

  it("declares the dark tokens", () => {
    declares(block("[data-theme=dark] {"), DARK_TOKENS);
  });

  it("declares the dark tokens for system in a dark colour scheme", () => {
    const media = css.indexOf("@media (prefers-color-scheme: dark)");
    expect(media).toBeGreaterThanOrEqual(0);
    declares(block("[data-theme=system]", media), DARK_TOKENS);
  });
});
