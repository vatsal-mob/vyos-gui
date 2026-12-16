import { useState } from "react";
import api from "../api/client";
import { useARPTable } from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import PageHeader from "../components/shared/PageHeader";
import { Loader2, Search, GitBranch, Table } from "lucide-react";

interface DiagResult {
  host: string;
  output: string;
  success: boolean;
}

interface ARPEntry {
  ip: string;
  mac: string;
  interface: string;
  state: string;
}

function ToolCard({
  title,
  icon: Icon,
  onRun,
  loading,
  result,
  placeholder,
  buttonLabel,
}: {
  title: string;
  icon: React.ElementType;
  onRun: (host: string) => void;
  loading: boolean;
  result: DiagResult | null;
  placeholder?: string;
  buttonLabel: string;
}) {
  const [host, setHost] = useState("");

  return (
    <section className="panel">
      <div className="panel-header">
        <h2 className="panel-title flex items-center gap-2">
          <Icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          {title}
        </h2>
        <span className="panel-meta">Read-only probe</span>
      </div>
      <div className="panel-body">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            placeholder={placeholder ?? "hostname or IP"}
            aria-label={`${title} target`}
            value={host}
            onChange={(e) => setHost(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && host && onRun(host)}
            className="font-mono"
          />
          <Button onClick={() => onRun(host)} disabled={!host || loading}>
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              buttonLabel
            )}
          </Button>
        </div>
        {result && (
          <pre
            className={
              "max-h-64 overflow-auto border p-3 font-mono text-[0.6875rem] leading-relaxed " +
              (result.success
                ? "border-rail-border bg-rail text-rail-foreground"
                : "border-destructive/35 bg-destructive/5 text-destructive")
            }
          >
            {result.output || "(no output)"}
          </pre>
        )}
      </div>
    </section>
  );
}

export default function Diagnostics() {
  const { data: arpTable, isLoading: arpLoading, refetch: refetchARP } = useARPTable();

  const [pingResult, setPingResult] = useState<DiagResult | null>(null);
  const [pingLoading, setPingLoading] = useState(false);
  const [traceResult, setTraceResult] = useState<DiagResult | null>(null);
  const [traceLoading, setTraceLoading] = useState(false);

  async function runPing(host: string) {
    setPingLoading(true);
    try {
      const { data } = await api.get("/diag/ping", { params: { host, count: 4 } });
      setPingResult(data);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { detail?: string } } };
      setPingResult({
        host,
        output: err?.response?.data?.detail ?? String(e),
        success: false,
      });
    } finally {
      setPingLoading(false);
    }
  }

  async function runTraceroute(host: string) {
    setTraceLoading(true);
    try {
      const { data } = await api.get("/diag/traceroute", { params: { host } });
      setTraceResult(data);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { detail?: string } } };
      setTraceResult({
        host,
        output: err?.response?.data?.detail ?? String(e),
        success: false,
      });
    } finally {
      setTraceLoading(false);
    }
  }

  return (
    <div className="page-shell">
      <PageHeader
        title="Diagnostics"
        description="Run read-only reachability probes and review the router’s ARP neighbours."
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <ToolCard
          title="Ping"
          icon={Search}
          onRun={runPing}
          loading={pingLoading}
          result={pingResult}
          placeholder="8.8.8.8 or hostname"
          buttonLabel="Ping"
        />
        <ToolCard
          title="Traceroute"
          icon={GitBranch}
          onRun={runTraceroute}
          loading={traceLoading}
          result={traceResult}
          placeholder="8.8.8.8 or hostname"
          buttonLabel="Trace"
        />
      </div>

      <section className="panel">
        <div className="panel-header flex-wrap gap-x-4 gap-y-2">
          <h2 className="panel-title flex items-center gap-2">
            <Table className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            ARP table
          </h2>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetchARP()}
            disabled={arpLoading}
          >
            {arpLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              "Refresh"
            )}
          </Button>
        </div>
        {arpLoading ? (
          <p className="empty-state">Loading…</p>
        ) : !arpTable?.length ? (
          <p className="empty-state">No ARP entries.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">IP address</th>
                  <th scope="col">MAC address</th>
                  <th scope="col">Interface</th>
                  <th scope="col">State</th>
                </tr>
              </thead>
              <tbody>
                {(arpTable as ARPEntry[]).map((entry) => (
                  <tr key={`${entry.ip}-${entry.mac}`}>
                    <td className="font-mono font-semibold">{entry.ip}</td>
                    <td className="font-mono text-[0.6875rem] text-muted-foreground">
                      {entry.mac || "—"}
                    </td>
                    <td className="font-mono text-muted-foreground">
                      {entry.interface || "—"}
                    </td>
                    <td className="text-muted-foreground">{entry.state || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
