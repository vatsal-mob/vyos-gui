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
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <span className="font-display text-sm font-medium">Top consumers</span>
        <select
          className="text-xs bg-background rounded border p-1"
          aria-label="Rank consumers by"
          value={ranking}
          onChange={(event) => setRanking(event.target.value)}
        >
          <option value="talkers">Connections</option>
          <option value="by_bytes">Bytes sent</option>
        </select>
        {isFetching && (
          <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
        )}
      </div>

      <div className="overflow-x-auto">
        {isLoading ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground p-4">
            <Loader2 className="h-3 w-3 animate-spin" /> Loading…
          </div>
        ) : talkers.length === 0 ? (
          <p className="text-xs text-muted-foreground font-mono p-4">
            {isError
              ? "Connection table unavailable."
              : ranking === "by_bytes"
                ? "No byte counters reported."
                : "No active connections."}
          </p>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left px-2 sm:px-4 py-2 text-2xs font-mono font-medium uppercase tracking-wider text-muted-foreground">
                  #
                </th>
                <th className="text-left px-2 sm:px-4 py-2 text-2xs font-mono font-medium uppercase tracking-wider text-muted-foreground">
                  Source IP
                </th>
                <th className="text-right px-2 sm:px-4 py-2 text-2xs font-mono font-medium uppercase tracking-wider text-muted-foreground">
                  Conns
                </th>
                <th className="text-right px-2 sm:px-4 py-2 text-2xs font-mono font-medium uppercase tracking-wider text-muted-foreground">
                  Sent
                </th>
              </tr>
            </thead>
            <tbody>
              {talkers.map((t, i) => (
                <tr
                  key={t.ip}
                  className="border-b border-border/50 hover:bg-accent/50 transition-colors"
                >
                  <td className="px-2 sm:px-4 py-2 text-2xs font-mono text-muted-foreground">
                    {i + 1}
                  </td>
                  <td className="px-2 sm:px-4 py-2 text-xs font-mono text-primary">
                    {t.ip}
                    <div className="text-muted-foreground">
                      {names.get(t.ip)}
                    </div>
                  </td>
                  <td className="px-2 sm:px-4 py-2 text-right text-xs font-mono">
                    {t.connections}
                  </td>
                  <td className="px-2 sm:px-4 py-2 text-right text-xs font-mono">
                    {t.bytes == null ? "—" : formatBytes(t.bytes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
