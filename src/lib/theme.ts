export const THEME_COOKIE = "theme";
export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];
export const DEFAULT_THEME: Theme = "system";

export function parseTheme(value: string | null | undefined): Theme {
  return THEMES.find((t) => t === value) ?? DEFAULT_THEME;
}
