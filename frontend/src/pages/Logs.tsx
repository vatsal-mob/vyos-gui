import { useState } from "react";
import { useLogs } from "../hooks/useVyos";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import PageHeader from "../components/shared/PageHeader";
import { Loader2, Shield } from "lucide-react";

export default function Logs() {
  const [filterStr, setFilterStr] = useState("");
  const [firewallOnly, setFirewallOnly] = useState(false);
  const [activeFilter, setActiveFilter] = useState("");
  const [activeFirewall, setActiveFirewall] = useState(false);

  const effectiveFilter = activeFirewall ? "firewall" : activeFilter;
  const { data, isLoading, isFetching } = useLogs(100, effectiveFilter);

  function handleApply() {
    setActiveFilter(filterStr);
    setActiveFirewall(firewallOnly);
  }

  const lines: string[] = data?.lines ?? [];

  return (
    <div className="page-shell">
      <PageHeader
        title="Log viewer"
        description="Read the latest router system log lines, or narrow the view to firewall events."
      />

      <section className="panel">
        <div className="panel-header flex-wrap gap-x-4 gap-y-1">
          <div className="flex items-center gap-2">
            <h2 className="panel-title">System log</h2>
            {isFetching && (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-muted-foreground"
                aria-hidden
              />
            )}
          </div>
          <span className="panel-meta">Last {lines.length} lines · 10s refresh</span>
        </div>

        <div className="border-b border-border p-3 sm:p-4">
          <div className="toolbar">
            <Input
              placeholder="Filter (grep)…"
              aria-label="Filter log lines"
              value={filterStr}
              onChange={(e) => setFilterStr(e.target.value)}
              className="min-w-0 flex-1 basis-[220px]"
              onKeyDown={(e) => e.key === "Enter" && handleApply()}
            />
            <Button onClick={handleApply} variant="outline" size="sm">
              Apply
            </Button>
            <Button
              variant={firewallOnly ? "default" : "outline"}
              size="sm"
              aria-pressed={firewallOnly}
              onClick={() => setFirewallOnly((v) => !v)}
            >
              <Shield className="h-3.5 w-3.5" aria-hidden />
              Firewall Only
            </Button>
          </div>
        </div>

        <div className="p-3 sm:p-4">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Loading logs…
            </div>
          ) : (
            <pre className="max-h-[600px] overflow-auto border border-rail-border bg-rail p-3 font-mono text-[0.6875rem] leading-relaxed text-rail-foreground whitespace-pre-wrap break-words">
              {lines.length > 0 ? lines.join("\n") : "No log entries found."}
            </pre>
          )}
        </div>
      </section>
    </div>
  );
}
