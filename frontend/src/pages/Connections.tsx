import { useMemo, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Loader2 } from "lucide-react";
import { apiError } from "../api/client";
import { useConntrack } from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Input } from "../components/ui/input";

interface ConntrackEntry {
  protocol: string;
  src: string;
  dst: string;
  sport: string;
  dport: string;
  state: string;
  bytes: number | null;
  packets: number | null;
}

type Sort = "router" | "bytes" | "packets";
const usePreferences = create<{ sort: Sort; setSort: (sort: Sort) => void }>()(
  persist((set) => ({ sort: "router", setSort: (sort) => set({ sort }) }), {
    name: "vyos-connection-table",
  }),
);
const empty: ConntrackEntry[] = [];
const ROW_HEIGHT = 40;
const VIEWPORT_HEIGHT = 440;
const OVERSCAN = 5;

export default function Connections() {
  const {
    data,
    dataUpdatedAt,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useConntrack();
  const entries: ConntrackEntry[] = data?.entries ?? empty;
  const { sort, setSort } = usePreferences();
  const [search, setSearch] = useState("");
  const rows = useMemo(() => {
    const key = search.trim().toLowerCase();
    const filtered = key
      ? entries.filter((entry) =>
          [entry.src, entry.dst, entry.protocol, entry.state].some((value) =>
            value.toLowerCase().includes(key),
          ),
        )
      : entries;
    return sort === "router"
      ? filtered
      : [...filtered].sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1));
  }, [entries, search, sort]);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-xl font-semibold tracking-tight">
        Connection Tracker
      </h1>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">
              Active Connections (IPv4)
            </CardTitle>
            {isFetching && (
              <Loader2
                className="h-4 w-4 animate-spin text-muted-foreground"
                aria-hidden
              />
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {isError && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 text-sm text-destructive"
            >
              {apiError(error, "Could not refresh connections.")}
              {data && " Showing the last successful result."}
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          )}
          {data && (
            <div className="flex flex-wrap gap-3">
              <Input
                className="w-full max-w-xs"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Filter connections"
                placeholder="Filter by address, protocol or state"
              />
              <select
                className="rounded border bg-background px-2 text-sm"
                aria-label="Sort connections"
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
              >
                <option value="router">Router order</option>
                <option value="bytes">Most bytes</option>
                <option value="packets">Most packets</option>
              </select>
            </div>
          )}
          {isLoading && (
            <p role="status" className="text-sm text-muted-foreground">
              Loading connection table…
            </p>
          )}
          {data &&
            (rows.length ? (
              <ConnectionTable key={`${sort}:${search}`} rows={rows} />
            ) : (
              <p className="text-sm text-muted-foreground">
                {entries.length
                  ? "No matching connections."
                  : "No active connections found."}
              </p>
            ))}
          {data && (
            <p className="text-xs text-muted-foreground">
              {rows.length.toLocaleString()} of{" "}
              {entries.length.toLocaleString()} entries · Updated{" "}
              <time dateTime={new Date(dataUpdatedAt).toISOString()}>
                {new Date(dataUpdatedAt).toLocaleTimeString()}
              </time>
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ConnectionTable({ rows }: { rows: ConntrackEntry[] }) {
  const [scrollTop, setScrollTop] = useState(0);
  const offset = Math.min(
    scrollTop,
    Math.max(0, (rows.length + 1) * ROW_HEIGHT - VIEWPORT_HEIGHT),
  );
  const start = Math.max(0, Math.floor(offset / ROW_HEIGHT) - OVERSCAN);
  const end = Math.min(
    rows.length,
    start + Math.ceil(VIEWPORT_HEIGHT / ROW_HEIGHT) + 2 * OVERSCAN,
  );
  return (
    <div
      role="region"
      aria-label="Scrollable connection table"
      tabIndex={0}
      className="overflow-auto rounded border"
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      style={{ maxHeight: VIEWPORT_HEIGHT }}
    >
      <table
        className="w-full whitespace-nowrap text-sm"
        aria-rowcount={rows.length + 1}
      >
        <thead className="sticky top-0 bg-card">
          <tr aria-rowindex={1} style={{ height: ROW_HEIGHT }}>
            {[
              "Protocol",
              "Source",
              "Destination",
              "State",
              "Bytes",
              "Packets",
            ].map((label) => (
              <th
                key={label}
                scope="col"
                className="px-2 text-left font-medium text-muted-foreground"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {start > 0 && (
            <tr aria-hidden>
              <td colSpan={6} style={{ height: start * ROW_HEIGHT }} />
            </tr>
          )}
          {rows.slice(start, end).map((row, index) => (
            <tr
              key={start + index}
              aria-rowindex={start + index + 2}
              style={{ height: ROW_HEIGHT }}
              className="shadow-[inset_0_-1px_hsl(var(--border))] font-mono text-xs hover:bg-muted/50"
            >
              <td className="px-2 uppercase">{row.protocol}</td>
              <td className="px-2">
                {row.src}
                {row.sport ? `:${row.sport}` : ""}
              </td>
              <td className="px-2">
                {row.dst}
                {row.dport ? `:${row.dport}` : ""}
              </td>
              <td className="px-2">{row.state || "—"}</td>
              <td className="px-2">{row.bytes?.toLocaleString() ?? "—"}</td>
              <td className="px-2">{row.packets?.toLocaleString() ?? "—"}</td>
            </tr>
          ))}
          {end < rows.length && (
            <tr aria-hidden>
              <td
                colSpan={6}
                style={{ height: (rows.length - end) * ROW_HEIGHT }}
              />
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
