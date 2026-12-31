/**
 * Only same-origin relative paths are allowed as a post-login target: they must
 * start with a single "/", with no "//", no backslash and no control characters.
 * Anything else falls back to the locale home page.
 */
export function safeCallbackUrl(raw: string | null | undefined, locale: string): string {
  const fallback = `/${locale}`;
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return fallback;
  if (raw.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  return raw;
}
