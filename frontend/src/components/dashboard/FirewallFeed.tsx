import { useFirewallLog } from "../../hooks/useVyos";
import { Loader2, RefreshCw } from "lucide-react";

function getLineBadge(line: string): { label: string; className: string } {
  const lower = line.toLowerCase();
  if (
    lower.includes("block") ||
    lower.includes("drop") ||
    lower.includes("reject") ||
    lower.includes("denied")
  ) {
    return { label: "DROP", className: "chip chip-fault" };
  }
  if (
    lower.includes("accept") ||
    lower.includes("allow") ||
    lower.includes("permit")
  ) {
    return { label: "PASS", className: "chip chip-ok" };
  }
  return { label: "INFO", className: "chip" };
}

export default function FirewallFeed() {
  const { data, isLoading, isFetching } = useFirewallLog(30);
  const lines: string[] = data?.lines ?? [];

  return (
    <section className="panel h-full min-w-0">
      <div className="panel-header">
        <h3 className="panel-title">Firewall events</h3>
        <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-muted-foreground">
          {isFetching ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
          ) : (
            <RefreshCw className="h-3 w-3" aria-hidden />
          )}
          10s
        </div>
      </div>

      <div className="max-h-72 overflow-auto">
        {isLoading ? (
          <div className="flex items-center gap-2 p-4 text-[0.8125rem] text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> Loading…
          </div>
        ) : lines.length === 0 ? (
          <p className="p-4 text-[0.8125rem] text-muted-foreground">
            No firewall log entries.
          </p>
        ) : (
          <div className="divide-y divide-border/70">
            {lines.map((line, i) => {
              const badge = getLineBadge(line);
              return (
                <div
                  key={i}
                  className="flex items-start gap-2.5 px-3 py-2 transition-colors hover:bg-accent/60 sm:px-4"
                >
                  <span className={badge.className}>{badge.label}</span>
                  <span className="min-w-0 break-all font-mono text-[10.5px] leading-relaxed text-muted-foreground">
                    {line}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
