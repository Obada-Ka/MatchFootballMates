import { Link } from "@/i18n/navigation";

/** Link to the login page that returns to `callbackPath` (e.g. `/en/matches/abc`). */
export function SignInToJoin({
  label,
  callbackPath,
  className = "",
}: {
  label: string;
  callbackPath: string;
  className?: string;
}) {
  return (
    <Link
      href={{ pathname: "/login", query: { callbackUrl: callbackPath } }}
      className={`inline-flex min-h-11 items-center font-semibold text-accent-text underline underline-offset-4 ${className}`}
    >
      {label}
    </Link>
  );
}
