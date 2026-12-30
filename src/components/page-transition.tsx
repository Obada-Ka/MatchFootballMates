import { ViewTransition } from "react";

/**
 * Directional page transition. Wrap the content of every `page.tsx` in this
 * (not the layout: layouts persist, so enter and exit never fire there).
 * Links choose the direction with `transitionTypes={["nav-forward"]}` or
 * `["nav-back"]`; see `ForwardLink` and `BackLink`. Navigations without a type
 * (refresh, Suspense reveals) do not slide.
 */
const DIRECTIONAL = {
  "nav-forward": "nav-forward",
  "nav-back": "nav-back",
  default: "none",
} as const;

export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter={DIRECTIONAL} exit={DIRECTIONAL} default="none">
      {children}
    </ViewTransition>
  );
}
