import { describe, expect, it } from "vitest";
import { ERROR_CODES } from "@/server/errors";
import de from "../../messages/de.json";
import en from "../../messages/en.json";
import ar from "../../messages/ar.json";

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out.set(path, value);
    else for (const [k, v] of flatten(value, path)) out.set(k, v);
  }
  return out;
}

/** Names of ICU arguments such as {week}; ignores plural/select bodies' nested text. */
function placeholders(message: string): string[] {
  const names = new Set<string>();
  for (const m of message.matchAll(/\{\s*([A-Za-z_][\w]*)\s*[,}]/g)) {
    if (m[1]) names.add(m[1]);
  }
  return [...names].sort();
}

const files: Record<string, Map<string, string>> = {
  en: flatten(en),
  de: flatten(de),
  ar: flatten(ar),
};
const reference = files.en as Map<string, string>;

describe("messages", () => {
  for (const name of ["de", "ar"] as const) {
    const other = files[name] as Map<string, string>;

    it(`${name} has exactly the same keys as en`, () => {
      expect([...other.keys()].sort()).toEqual([...reference.keys()].sort());
    });

    it(`${name} uses the same placeholders as en for every key`, () => {
      for (const [key, value] of reference) {
        expect(placeholders(other.get(key) ?? ""), key).toEqual(
          placeholders(value),
        );
      }
    });
  }

  it("has no empty message", () => {
    for (const [name, map] of Object.entries(files)) {
      for (const [key, value] of map) {
        expect(value.trim(), `${name}:${key}`).not.toBe("");
      }
    }
  });

  it("has a message for every error code", () => {
    for (const code of ERROR_CODES) {
      expect(reference.has(`errors.${code}`), code).toBe(true);
    }
  });

  it("detects a placeholder mismatch", () => {
    expect(placeholders("Week {week}, {year}")).toEqual(["week", "year"]);
    expect(placeholders("Week {week}")).not.toEqual(
      placeholders("Week {week}, {year}"),
    );
  });
});
