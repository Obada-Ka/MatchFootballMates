/**
 * Semantic colour tokens. The values here are the single source of truth for
 * the contrast test; `contrast.test.ts` also asserts that `globals.css`
 * declares exactly these values, so the two cannot drift.
 */
export const TOKEN_NAMES = [
  "bg",
  "surface",
  "surface-2",
  "text",
  "text-muted",
  "text-subtle",
  "accent",
  "on-accent",
  "accent-text",
  "warn",
  "on-warn",
  "warn-text",
  "border",
  "ring",
] as const;
export type TokenName = (typeof TOKEN_NAMES)[number];
export type TokenTable = Record<TokenName, string>;

export const DARK_TOKENS: TokenTable = {
  bg: "#07140D",
  surface: "#0C1E14",
  "surface-2": "#12301F",
  text: "#EAF2EC",
  "text-muted": "#C9D6CD",
  "text-subtle": "#9FB3A6",
  accent: "#C6F432",
  "on-accent": "#07140D",
  "accent-text": "#C6F432",
  warn: "#F5B841",
  "on-warn": "#07140D",
  "warn-text": "#F5B841",
  border: "rgba(234,242,236,.10)",
  ring: "#C6F432",
};

export const LIGHT_TOKENS: TokenTable = {
  bg: "#F5F8F1",
  surface: "#FFFFFF",
  "surface-2": "#E8F0E2",
  text: "#0B1F14",
  "text-muted": "#2F4A3A",
  "text-subtle": "#4E6656",
  accent: "#C6F432",
  "on-accent": "#07140D",
  "accent-text": "#3F6212",
  warn: "#F5B841",
  "on-warn": "#07140D",
  "warn-text": "#8A5A00",
  border: "rgba(11,31,20,.12)",
  ring: "#3F6212",
};
