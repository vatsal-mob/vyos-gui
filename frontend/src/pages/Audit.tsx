import { useAuditLogs } from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import PageHeader from "../components/shared/PageHeader";
import { Download, Loader2 } from "lucide-react";

interface AuditEntry {
  time?: string;
  event?: string;
  [key: string]: unknown;
}

export default function Audit() {
  const { data, isLoading, isFetching, isError } = useAuditLogs(200);
  const entries: AuditEntry[] = Array.isArray(data) ? data : [];
  const sorted = [...entries].reverse(); // most recent first

  return (
    <div className="page-shell">
      <PageHeader
        title="Audit log"
        description="Authentication, configuration and system events recorded by this router."
        actions={
          <Button asChild variant="outline" size="sm">
            <a href="/api/audit/export" download="audit.ndjson">
              <Download size={14} aria-hidden /> Export all (NDJSON)
            </a>
          </Button>
        }
      />

      <section className="panel">
        <div className="panel-header flex-wrap gap-x-4 gap-y-1">
          <div className="flex items-center gap-2">
            <h2 className="panel-title">Recent events</h2>
            {!!entries.length && (
              <span className="chip">{entries.length} events</span>
            )}
          </div>
          {isFetching && (
            <Loader2
              className="h-3.5 w-3.5 animate-spin text-muted-foreground"
              aria-hidden
            />
          )}
        </div>

        {isError && (
          <p role="alert" className="notice notice-fault m-3 sm:m-4">
            Could not refresh the audit log.
          </p>
        )}

        {isLoading ? (
          <div className="flex items-center gap-2 px-3 py-8 text-sm text-muted-foreground sm:px-4">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Loading audit log…
          </div>
        ) : isError && !sorted.length ? null : sorted.length === 0 ? (
          <p className="empty-state">No audit events recorded yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Event</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((entry, i) => {
                  const { time, event, ...rest } = entry;
                  const details = Object.entries(rest)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(", ");
                  return (
                    <tr key={i}>
                      <td className="whitespace-nowrap font-mono text-[0.6875rem] text-muted-foreground">
                        {time ?? "—"}
                      </td>
                      <td>
                        <span className="chip">{event ?? "unknown"}</span>
                      </td>
                      <td className="break-words font-mono text-[0.6875rem] text-muted-foreground">
                        {details || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-border px-3 py-2 font-mono text-[0.6875rem] text-muted-foreground sm:px-4">
          {entries.length} events · Auto-refreshes every 5s
        </div>
      </section>
    </div>
  );
}
