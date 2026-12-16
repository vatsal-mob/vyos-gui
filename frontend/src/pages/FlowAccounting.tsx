import { useFlowAccounting } from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import PageHeader from "../components/shared/PageHeader";
import { Loader2, RefreshCw } from "lucide-react";

interface Flow {
  interface: string;
  src_ip: string;
  dst_ip: string;
  src_port: number;
  dst_port: number;
  protocol: string;
  packets: number;
  bytes: number;
}

const PROTO_MAP: Record<string, string> = {
  "6": "TCP",
  "17": "UDP",
  "1": "ICMP",
  "47": "GRE",
  "50": "ESP",
};

function formatBytes(b: number): string {
  if (b >= 1_000_000) return `${(b / 1_000_000).toFixed(1)} MB`;
  if (b >= 1_000) return `${(b / 1_000).toFixed(1)} KB`;
  return `${b} B`;
}

export default function FlowAccounting() {
  const { data, isLoading, refetch, isFetching } = useFlowAccounting();
  const flows: Flow[] = data?.flows ?? [];

  const hostStats = flows.reduce<Record<string, { bytes: number; flows: number }>>(
    (acc, f) => {
      const key = f.src_ip;
      if (!acc[key]) acc[key] = { bytes: 0, flows: 0 };
      acc[key].bytes += f.bytes;
      acc[key].flows += 1;
      return acc;
    },
    {},
  );

  const topHosts = Object.entries(hostStats)
    .sort((a, b) => b[1].bytes - a[1].bytes)
    .slice(0, 10);

  return (
    <div className="page-shell">
      <PageHeader
        title="Flow accounting"
        description="Sampled source and destination flows, with byte totals grouped by source host."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            {isFetching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            )}
            Refresh
          </Button>
        }
      />

      <section className="panel" aria-label="Flow summary">
        <div className="grid grid-cols-1 gap-px bg-border sm:grid-cols-3">
          {[
            ["Total flows", flows.length.toLocaleString()],
            ["Total bytes", formatBytes(flows.reduce((s, f) => s + f.bytes, 0))],
            ["Unique sources", Object.keys(hostStats).length.toLocaleString()],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 bg-card p-3 sm:p-4">
              <p className="text-[0.6875rem] font-semibold text-muted-foreground">
                {label}
              </p>
              <p className="mt-1.5 font-mono text-[1.4rem] font-semibold leading-none">
                {value}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Top source IPs</h2>
            <span className="panel-meta">Top 10 by bytes</span>
          </div>
          {isLoading ? (
            <div className="py-8 text-center">
              <Loader2 className="mx-auto h-4 w-4 animate-spin text-muted-foreground" aria-hidden />
            </div>
          ) : !topHosts.length ? (
            <p className="empty-state">No flow data</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Source IP</th>
                    <th scope="col">Flows</th>
                    <th scope="col">Bytes</th>
                  </tr>
                </thead>
                <tbody>
                  {topHosts.map(([ip, stats]) => (
                    <tr key={ip}>
                      <td className="font-mono font-semibold">{ip}</td>
                      <td className="font-mono text-muted-foreground">
                        {stats.flows.toLocaleString()}
                      </td>
                      <td className="font-mono font-semibold">
                        {formatBytes(stats.bytes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Recent flows</h2>
            <span className="panel-meta">Sorted by bytes · latest 100</span>
          </div>
          {isLoading ? (
            <div className="py-8 text-center">
              <Loader2 className="mx-auto h-4 w-4 animate-spin text-muted-foreground" aria-hidden />
            </div>
          ) : !flows.length ? (
            <p className="empty-state">
              No flows. Is flow-accounting configured?
            </p>
          ) : (
            <div className="table-scroll max-h-96 overflow-y-auto">
              <table className="data-table text-[0.6875rem]">
                <thead className="sticky top-0 z-10 bg-card">
                  <tr>
                    <th scope="col">Iface</th>
                    <th scope="col">Src</th>
                    <th scope="col">Dst</th>
                    <th scope="col">Proto</th>
                    <th scope="col">Pkts</th>
                    <th scope="col">Bytes</th>
                  </tr>
                </thead>
                <tbody>
                  {flows.slice(0, 100).map((f, i) => (
                    <tr key={i}>
                      <td className="font-mono text-muted-foreground">
                        {f.interface}
                      </td>
                      <td className="whitespace-nowrap font-mono">
                        {f.src_ip}
                        {f.src_port ? `:${f.src_port}` : ""}
                      </td>
                      <td className="whitespace-nowrap font-mono">
                        {f.dst_ip}
                        {f.dst_port ? `:${f.dst_port}` : ""}
                      </td>
                      <td className="font-mono text-muted-foreground">
                        {PROTO_MAP[f.protocol] ?? f.protocol}
                      </td>
                      <td className="font-mono text-muted-foreground">
                        {f.packets.toLocaleString()}
                      </td>
                      <td className="font-mono font-semibold">
                        {formatBytes(f.bytes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
