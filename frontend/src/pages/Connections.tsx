import { useMemo, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Loader2 } from "lucide-react";
import { apiError } from "../api/client";
import { useConntrack } from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import PageHeader from "../components/shared/PageHeader";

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
    <div className="page-shell">
      <PageHeader
        title="Connection tracker"
        description="Active IPv4 flows read from the router’s conntrack table. Sort or filter without leaving the live view."
      />

      <section className="panel">
        <div className="panel-header flex-wrap gap-x-4 gap-y-1">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="panel-title">Active connections (IPv4)</h2>
            {data && (
              <span className="chip">
                {entries.length.toLocaleString()} total
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isFetching && (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-muted-foreground"
                aria-hidden
              />
            )}
            {data && (
              <span className="panel-meta">
                Updated{" "}
                <time dateTime={new Date(dataUpdatedAt).toISOString()}>
                  {new Date(dataUpdatedAt).toLocaleTimeString()}
                </time>
              </span>
            )}
          </div>
        </div>

        {isError && (
          <div
            role="alert"
            className="notice notice-fault m-3 sm:m-4"
          >
            <span>
              {apiError(error, "Could not refresh connections.")}
              {data && " Showing the last successful result."}
            </span>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        )}

        <div className="border-b border-border bg-card p-3 sm:p-4">
          <div className="toolbar">
            <Input
              className="min-w-0 flex-1 basis-[220px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Filter connections"
              placeholder="Filter by address, protocol or state"
            />
            <select
              aria-label="Sort connections"
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
            >
              <option value="router">Router order</option>
              <option value="bytes">Most bytes</option>
              <option value="packets">Most packets</option>
            </select>
          </div>
        </div>

        {isLoading && (
          <p role="status" className="empty-state">
            Loading connection table…
          </p>
        )}

        {data &&
          (rows.length ? (
            <ConnectionTable key={`${sort}:${search}`} rows={rows} />
          ) : (
            <p className="empty-state">
              {entries.length
                ? "No matching connections."
                : "No active connections found."}
            </p>
          ))}

        {data && (
          <div className="border-t border-border px-3 py-2 font-mono text-[0.6875rem] text-muted-foreground sm:px-4">
            {rows.length.toLocaleString()} of{" "}
            {entries.length.toLocaleString()} entries · Updated{" "}
            <time dateTime={new Date(dataUpdatedAt).toISOString()}>
              {new Date(dataUpdatedAt).toLocaleTimeString()}
            </time>
          </div>
        )}
      </section>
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
      className="max-w-full overflow-auto"
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      style={{ maxHeight: VIEWPORT_HEIGHT }}
    >
      <table
        className="w-full whitespace-nowrap text-left text-xs"
        aria-rowcount={rows.length + 1}
      >
        <thead className="sticky top-0 z-10 bg-card">
          <tr
            aria-rowindex={1}
            style={{ height: ROW_HEIGHT }}
            className="border-b border-border"
          >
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
                className="px-3 text-left text-[0.6875rem] font-semibold text-muted-foreground"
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
              className="border-b border-border/70 font-mono text-xs last:border-b-0 hover:bg-accent/50"
            >
              <td className="px-3 py-2">
                <span className="inline-flex rounded border border-border bg-muted px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase text-muted-foreground">
                  {row.protocol}
                </span>
              </td>
              <td className="px-3 py-2">
                {row.src}
                {row.sport ? `:${row.sport}` : ""}
              </td>
              <td className="px-3 py-2">
                {row.dst}
                {row.dport ? `:${row.dport}` : ""}
              </td>
              <td className="px-3 py-2">{row.state || "—"}</td>
              <td className="px-3 py-2 text-right tabular-nums">
                {row.bytes?.toLocaleString() ?? "—"}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {row.packets?.toLocaleString() ?? "—"}
              </td>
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
