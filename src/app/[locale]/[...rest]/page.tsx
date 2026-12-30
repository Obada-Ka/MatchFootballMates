import { notFound } from "next/navigation";

// Any path below a valid locale that has no page renders the localized not-found.
export default function CatchAll(): never {
  notFound();
}
