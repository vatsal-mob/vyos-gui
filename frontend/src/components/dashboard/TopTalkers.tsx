import { useState } from "react";
import { useDevices } from "../../hooks/useMonitoring";
import { useTopTalkers } from "../../hooks/useVyos";
import { Loader2 } from "lucide-react";

interface TalkerEntry {
  ip: string;
  connections: number;
  bytes: number | null;
}

function formatBytes(b: number) {
  if (b >= 1e9) return `${(b / 1e9).toFixed(1)} GB`;
  if (b >= 1e6) return `${(b / 1e6).toFixed(1)} MB`;
  if (b >= 1e3) return `${(b / 1e3).toFixed(1)} KB`;
  return `${b} B`;
}

export default function TopTalkers() {
  const { data, isLoading, isFetching, isError } = useTopTalkers();
  const [ranking, setRanking] = useState("talkers");
  const talkers: TalkerEntry[] = data?.[ranking] ?? [];
  const { data: devices } = useDevices();
  const names = new Map(
    devices?.flatMap((d) => d.entries.map((e) => [e.ip, e.name] as const)),
  );

  return (
    <section className="panel h-full min-w-0">
      <div className="panel-header">
        <h3 className="panel-title">Top consumers</h3>
        <div className="flex items-center gap-2">
          <select
            aria-label="Rank consumers by"
            value={ranking}
            onChange={(event) => setRanking(event.target.value)}
          >
            <option value="talkers">Connections</option>
            <option value="by_bytes">Bytes sent</option>
          </select>
          {isFetching && (
            <Loader2
              className="h-3 w-3 animate-spin text-muted-foreground"
              aria-hidden
            />
          )}
        </div>
      </div>

      <div className="table-scroll">
        {isLoading ? (
          <div className="flex items-center gap-2 p-4 text-[0.8125rem] text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> Loading…
          </div>
        ) : talkers.length === 0 ? (
          <p className="p-4 text-[0.8125rem] text-muted-foreground">
            {isError
              ? "Connection table unavailable."
              : ranking === "by_bytes"
                ? "No byte counters reported."
                : "No active connections."}
          </p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Source IP</th>
                <th className="text-right">Conns</th>
                <th className="text-right">Sent</th>
              </tr>
            </thead>
            <tbody>
              {talkers.map((t, i) => (
                <tr key={t.ip}>
                  <td className="mono-data text-[11px] text-muted-foreground">
                    {i + 1}
                  </td>
                  <td>
                    <span className="mono-data text-[12px] text-foreground">
                      {t.ip}
                    </span>
                    {names.get(t.ip) && (
                      <div className="text-[11px] text-muted-foreground">
                        {names.get(t.ip)}
                      </div>
                    )}
                  </td>
                  <td className="mono-data text-right text-[12px]">
                    {t.connections}
                  </td>
                  <td className="mono-data text-right text-[12px]">
                    {t.bytes == null ? "—" : formatBytes(t.bytes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
