import { Link } from "@/i18n/navigation";

const ARROW =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border font-bold hover:bg-surface-2";

type Target = { pathname: string; query: Record<string, string> };

/** Previous / label / next for a period; plain links, so the page does not slide. */
export function PeriodPicker({
  heading,
  label,
  previous,
  next,
  previousLabel,
  nextLabel,
}: {
  heading: string;
  label: string;
  previous: Target;
  next: Target;
  previousLabel: string;
  nextLabel: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-sm font-bold uppercase tracking-wide text-text-subtle">{heading}</span>
      <div className="flex items-center gap-2">
        <Link href={previous} aria-label={previousLabel} className={ARROW}>
          <span aria-hidden="true" className="rtl:rotate-180">
            ‹
          </span>
        </Link>
        <span className="min-w-0 flex-1 text-center text-lg font-semibold [overflow-wrap:anywhere]">
          <bdi>{label}</bdi>
        </span>
        <Link href={next} aria-label={nextLabel} className={ARROW}>
          <span aria-hidden="true" className="rtl:rotate-180">
            ›
          </span>
        </Link>
      </div>
    </div>
  );
}
