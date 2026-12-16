import { cn } from "../../lib/utils";

interface StatusBadgeProps {
  status: "up" | "down" | "unknown" | string;
  className?: string;
}

const states: Record<string, { mark: string; text: string }> = {
  up: { mark: "state-live", text: "text-success" },
  active: { mark: "state-live", text: "text-success" },
  running: { mark: "state-live", text: "text-success" },
  connected: { mark: "state-live", text: "text-success" },
  degraded: { mark: "state-degraded", text: "text-warning" },
  warning: { mark: "state-degraded", text: "text-warning" },
  down: { mark: "state-down", text: "text-destructive" },
  failed: { mark: "state-down", text: "text-destructive" },
  error: { mark: "state-down", text: "text-destructive" },
  unknown: { mark: "state-off", text: "text-muted-foreground" },
  disabled: { mark: "state-off", text: "text-muted-foreground" },
  off: { mark: "state-off", text: "text-muted-foreground" },
};

export default function StatusBadge({ status, className }: StatusBadgeProps) {
  const s = states[status.toLowerCase()] ?? states.unknown;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[0.75rem] font-medium",
        s.text,
        className
      )}
    >
      <span aria-hidden className={cn("state-mark", s.mark)} />
      {status}
    </span>
  );
}
