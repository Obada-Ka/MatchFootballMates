import type { MatchDisplayStatus } from "@/server/matches/display-status";

const BADGE: Record<MatchDisplayStatus, string> = {
  OPEN: "bg-accent text-on-accent",
  FULL: "bg-warn text-on-warn",
  STARTED: "border border-border bg-surface-2 text-text-subtle",
  CANCELLED: "border border-border bg-surface-2 text-text-subtle",
};

export function StatusBadge({ status, label }: { status: MatchDisplayStatus; label: string }) {
  return (
    <span
      className={`inline-flex min-h-8 shrink-0 items-center rounded-full px-3 text-sm font-bold ${BADGE[status]}`}
    >
      {label}
    </span>
  );
}

/** "7 / 10", always left to right (also in Arabic). */
export function SeatCount({ seated, capacity }: { seated: number; capacity: number }) {
  return (
    <bdi dir="ltr" className="font-bold">
      {seated} / {capacity}
    </bdi>
  );
}

/** Track with a fill that grows from the inline start (see `.bar-fill`). */
export function SeatBar({
  seated,
  capacity,
  status,
  size = "sm",
}: {
  seated: number;
  capacity: number;
  status: MatchDisplayStatus;
  size?: "sm" | "lg";
}) {
  const pct = capacity > 0 ? Math.min(100, Math.round((seated / capacity) * 100)) : 0;
  const color = status === "FULL" ? "bg-warn" : status === "OPEN" ? "bg-accent-text" : "bg-text-subtle";
  return (
    <div
      role="presentation"
      className={`${size === "lg" ? "h-2.5" : "h-2"} w-full overflow-hidden rounded-full bg-surface-2`}
    >
      <div
        className={`bar-fill h-full rounded-full ${color}`}
        style={{ inlineSize: `${pct}%` }}
      />
    </div>
  );
}
