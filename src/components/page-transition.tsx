import { ViewTransition } from "react";

/**
 * Directional page transition. Wrap the content of every `page.tsx` in this
 * (not the layout: layouts persist, so enter and exit never fire there).
 * Links choose the direction with `transitionTypes={["nav-forward"]}` or
 * `["nav-back"]`; see `ForwardLink` and `BackLink`. Every other navigation that
 * changes the page (logo, language switch, pagers, redirects) crossfades.
 * Refreshes and Suspense reveals keep the page mounted, so they never fire here.
 */
const DIRECTIONAL = {
  "nav-forward": "nav-forward",
  "nav-back": "nav-back",
  default: "nav-fade",
} as const;

export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter={DIRECTIONAL} exit={DIRECTIONAL} default="none">
      {children}
    </ViewTransition>
  );
}
