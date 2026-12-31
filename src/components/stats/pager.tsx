import { Link } from "@/i18n/navigation";

const BUTTON =
  "inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold hover:bg-surface-2";

type Labels = { nav: string; previous: string; next: string; pageOf: string };

/** Previous / next links for one paged list; other query parameters are kept. */
export function Pager({
  pathname,
  query,
  param,
  page,
  pages,
  labels,
}: {
  pathname: string;
  /** Current query parameters; the paging one is replaced. */
  query: Record<string, string>;
  param: string;
  page: number;
  pages: number;
  labels: Labels;
}) {
  if (pages <= 1) return null;
  const to = (n: number) => {
    const next = { ...query };
    if (n > 1) next[param] = String(n);
    else delete next[param];
    return { pathname, query: next };
  };
  return (
    <nav aria-label={labels.nav} className="flex flex-wrap items-center justify-between gap-3">
      {page > 1 ? (
        <Link href={to(page - 1)} className={BUTTON}>
          {labels.previous}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-base text-text-muted">{labels.pageOf}</span>
      {page < pages ? (
        <Link href={to(page + 1)} className={BUTTON}>
          {labels.next}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
