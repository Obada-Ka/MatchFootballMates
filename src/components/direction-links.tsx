import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";

type LinkProps = Omit<ComponentProps<typeof Link>, "transitionTypes">;

/** Locale-aware link that slides the page forward (towards the end side). */
export function ForwardLink(props: LinkProps) {
  return <Link {...props} transitionTypes={["nav-forward"]} />;
}

/** Locale-aware link that slides the page back (towards the start side). */
export function BackLink(props: LinkProps) {
  return <Link {...props} transitionTypes={["nav-back"]} />;
}
