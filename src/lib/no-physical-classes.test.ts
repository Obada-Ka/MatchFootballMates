import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Physical Tailwind utilities break RTL. Use logical ones instead
 * (ms-/me-/ps-/pe-/start-/end-/text-start/text-end/border-s/border-e/rounded-s/rounded-e).
 * A class token starts after whitespace, a quote, a backtick or a colon
 * (variants such as `md:`), so `inset-x-0` and `start-0` never match.
 */
export const PHYSICAL_CLASS =
  /(^|[\s"'`:])(-?(?:ml|mr|pl|pr)-|left-|right-|text-left|text-right|(?:border|rounded)-(?:[lr]|tl|tr|bl|br)(?![a-z0-9]))/;

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === "generated" ? [] : tsxFiles(path);
    }
    return path.endsWith(".tsx") ? [path] : [];
  });
}

describe("no physical Tailwind classes", () => {
  it("flags physical classes", () => {
    for (const bad of [
      'className="ml-2"',
      'className="flex pr-4"',
      'className="md:text-left"',
      "className={`-mr-1 left-0`}",
      'className="border-l rounded-r-lg"',
      'className="rounded-tl-lg"',
    ]) {
      expect(PHYSICAL_CLASS.test(bad), bad).toBe(true);
    }
  });

  it("accepts logical classes and similar-looking ones", () => {
    for (const ok of [
      'className="ms-2 me-2 ps-4 pe-4"',
      'className="inset-x-0 start-0 end-0"',
      'className="text-start text-end border-s border-e rounded-s-lg"',
      'className="flex-1 shrink-0 p-4 mx-auto"',
      'className="rounded-lg border rounded-md border-lime-500 rounded-full"',
    ]) {
      expect(PHYSICAL_CLASS.test(ok), ok).toBe(false);
    }
  });

  const root = fileURLToPath(new URL("..", import.meta.url));
  for (const file of tsxFiles(root)) {
    it(`${file.slice(root.length)} uses logical classes only`, () => {
      const lines = readFileSync(file, "utf8").split(/\r?\n/);
      const hits = lines
        .map((line, i) => ({ line, n: i + 1 }))
        .filter(({ line }) => PHYSICAL_CLASS.test(line))
        .map(({ line, n }) => `${n}: ${line.trim()}`);
      expect(hits).toEqual([]);
    });
  }
});
