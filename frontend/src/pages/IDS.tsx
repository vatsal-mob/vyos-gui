import { useState, useMemo, useCallback } from "react";
import { useIDSSummary, useSuricataAlerts } from "../hooks/useVyos";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import PageHeader from "../components/shared/PageHeader";
import { useThemeStore } from "../store/theme";
import { Loader2, RefreshCw, TrendingUp, Activity, Network } from "lucide-react";
import { AgGridReact } from "ag-grid-react";
import {
  ModuleRegistry,
  AllCommunityModule,
  themeQuartz,
  type ColDef,
} from "ag-grid-community";
import ReactApexChart from "react-apexcharts";
import type { ApexOptions } from "apexcharts";
import { cn } from "../lib/utils";

ModuleRegistry.registerModules([AllCommunityModule]);

interface Alert {
  timestamp: string;
  src_ip: string;
  src_port: number;
  dest_ip: string;
  dest_port: number;
  proto: string;
  interface: string;
  direction: string;
  app_proto: string;
  signature: string;
  category: string;
  severity: number;
  action: string;
  signature_id: number;
}

interface Summary {
  total: number;
  severity_counts: Record<string, number>;
  action_counts: Record<string, number>;
  interface_counts: Record<string, number>;
  protocol_counts: Record<string, number>;
  app_proto_counts: Record<string, number>;
  timeline: { slot: string; count: number }[];
  top_signatures: { signature: string; severity: number; count: number }[];
  top_src_ips: { ip: string; count: number }[];
  top_dest_ips: { ip: string; count: number }[];
}

const SEVERITY_LABEL: Record<number, string> = {
  1: "High",
  2: "Medium",
  3: "Low",
};

function tokenColor(name: string, fallback: string) {
  if (typeof window === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value ? `hsl(${value})` : fallback;
}

function SeverityBadge({ severity }: { severity: number }) {
  const tone =
    severity === 1
      ? { className: "chip-fault", mark: "state-down", label: "High" }
      : severity === 2
        ? { className: "chip-pending", mark: "state-degraded", label: "Medium" }
        : {
            className: "",
            mark: "state-off",
            label: SEVERITY_LABEL[severity] ?? String(severity),
          };
  return (
    <span className={cn("chip", tone.className)}>
      <span aria-hidden className={cn("state-mark", tone.mark)} />
      {tone.label}
    </span>
  );
}

function ActionBadge({ action }: { action: string }) {
  const blocked = action === "blocked" || action === "drop";
  return (
    <span className={cn("chip", blocked && "chip-fault")}>
      <span
        aria-hidden
        className={cn("state-mark", blocked ? "state-down" : "state-off")}
      />
      {action}
    </span>
  );
}

function StatCell({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div className="min-w-0 bg-card p-3 sm:p-4">
      <p className="text-[0.6875rem] font-semibold text-muted-foreground">
        {label}
      </p>
      <p className="mt-1.5 font-mono text-[1.4rem] font-semibold leading-none tabular-nums">
        {value}
      </p>
      {sub && (
        <p className="mt-1 font-mono text-[0.625rem] text-muted-foreground">
          {sub}
        </p>
      )}
    </div>
  );
}

function MiniBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden bg-muted">
        <div className="h-full bg-primary/75" style={{ width: `${pct}%` }} />
      </div>
      <span className="font-mono text-[0.6875rem] tabular-nums">
        {value.toLocaleString()}
      </span>
    </div>
  );
}

function TimelineChart({
  timeline,
  isDark,
}: {
  timeline: Summary["timeline"];
  isDark: boolean;
}) {
  const series = [{ name: "Alerts", data: timeline.map((t) => t.count) }];
  const firstDate = timeline[0]?.slot.split("T")[0];
  const sameDay = timeline.every(
    (t) => !t.slot.includes("T") || t.slot.split("T")[0] === firstDate,
  );
  const categories = timeline.map((t, index) => {
    if (!t.slot.includes("T")) return t.slot;
    const [date, time] = t.slot.split("T");
    if (sameDay) return time;
    const previousDate = timeline[index - 1]?.slot.split("T")[0];
    return date !== previousDate ? `${date.slice(5)} ${time}` : time;
  });
  const muted = tokenColor("--muted-foreground", "#5c6d73");
  const border = tokenColor("--border", "#d5dfdc");
  const download = tokenColor("--chart-download", "#2463a6");

  const options: ApexOptions = {
    chart: {
      type: "area",
      toolbar: { show: false },
      background: "transparent",
      animations: { enabled: false },
      sparkline: { enabled: false },
    },
    dataLabels: { enabled: false },
    stroke: { curve: "straight", width: 2 },
    fill: { type: "solid", opacity: 0.12 },
    colors: [download],
    xaxis: {
      categories,
      labels: {
        style: { colors: muted, fontSize: "10px", fontFamily: "IBM Plex Mono" },
        rotate: 0,
        trim: true,
      },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: {
      labels: {
        style: { colors: muted, fontSize: "10px", fontFamily: "IBM Plex Mono" },
        formatter: (v: number) => String(Math.round(v)),
      },
    },
    grid: {
      borderColor: border,
      strokeDashArray: 3,
      xaxis: { lines: { show: false } },
      padding: { right: 18 },
    },
    tooltip: {
      theme: isDark ? "dark" : "light",
      x: { show: true },
    },
  };

  return (
    <ReactApexChart type="area" series={series} options={options} height={190} />
  );
}

function SplitDonut({
  counts,
  isDark,
  colors,
}: {
  counts: Record<string, number>;
  isDark: boolean;
  colors: string[];
}) {
  const labels = Object.keys(counts);
  const values = Object.values(counts);
  const legendLabels = labels.map(
    (label, index) => `${label} · ${values[index].toLocaleString()}`,
  );
  const foreground = tokenColor("--foreground", "#14212b");
  const card = tokenColor("--card", "#ffffff");
  const options: ApexOptions = {
    chart: {
      type: "donut",
      background: "transparent",
      animations: { enabled: false },
    },
    labels: legendLabels,
    colors,
    dataLabels: { enabled: false },
    legend: {
      position: "bottom",
      labels: { colors: foreground },
      fontSize: "11px",
      fontFamily: "IBM Plex Mono",
    },
    stroke: { width: 1, colors: [card] },
    plotOptions: { pie: { donut: { size: "62%" } } },
    tooltip: { theme: isDark ? "dark" : "light" },
  };
  return (
    <ReactApexChart type="donut" series={values} options={options} height={210} />
  );
}

export default function IDS() {
  const { theme } = useThemeStore();
  const isDark = theme === "dark";
  const [alertLines, setAlertLines] = useState(200);
  const [filter, setFilter] = useState("");
  const [activeTab, setActiveTab] = useState<"overview" | "feed">("overview");

  const summaryQuery = useIDSSummary();
  const alertsQuery = useSuricataAlerts(alertLines);

  const summary: Summary | null = summaryQuery.data ?? null;
  const alerts: Alert[] = useMemo(
    () => alertsQuery.data?.alerts ?? [],
    [alertsQuery.data],
  );

  const isFetching = summaryQuery.isFetching || alertsQuery.isFetching;
  const isLoading = summaryQuery.isLoading || alertsQuery.isLoading;

  function refresh() {
    summaryQuery.refetch();
    alertsQuery.refetch();
  }

  const filtered = useMemo(() => {
    if (!filter) return alerts;
    const q = filter.toLowerCase();
    return alerts.filter(
      (a) =>
        a.src_ip.includes(q) ||
        a.dest_ip.includes(q) ||
        a.signature.toLowerCase().includes(q) ||
        a.proto.toLowerCase().includes(q) ||
        a.interface.toLowerCase().includes(q),
    );
  }, [alerts, filter]);

  const sigColDefs = useMemo<ColDef[]>(() => {
    const max = summary?.top_signatures?.[0]?.count ?? 1;
    return [
      {
        field: "signature",
        headerName: "Signature",
        flex: 2,
        minWidth: 200,
        cellClass: "font-sans",
      },
      {
        field: "severity",
        headerName: "Severity",
        width: 110,
        cellRenderer: ({ value }: { value: number }) => (
          <SeverityBadge severity={value} />
        ),
      },
      {
        field: "count",
        headerName: "Count",
        width: 160,
        cellRenderer: ({ value }: { value: number }) => (
          <MiniBar value={value} max={max} />
        ),
        sort: "desc",
      },
    ];
  }, [summary]);

  const ipColDefs = useCallback(
    (maxCount: number): ColDef[] => [
      { field: "ip", headerName: "IP address", flex: 1, cellClass: "font-mono" },
      {
        field: "count",
        headerName: "Count",
        width: 160,
        cellRenderer: ({ value }: { value: number }) => (
          <MiniBar value={value} max={maxCount} />
        ),
        sort: "desc",
      },
    ],
    [],
  );

  const srcColDefs = useMemo(
    () => ipColDefs(summary?.top_src_ips?.[0]?.count ?? 1),
    [ipColDefs, summary],
  );
  const destColDefs = useMemo(
    () => ipColDefs(summary?.top_dest_ips?.[0]?.count ?? 1),
    [ipColDefs, summary],
  );

  const alertColDefs = useMemo<ColDef[]>(
    () => [
      {
        field: "timestamp",
        headerName: "Time",
        width: 140,
        cellClass: "font-mono text-muted-foreground",
        valueFormatter: ({ value }: { value: string }) => {
          try {
            return new Date(value).toLocaleTimeString();
          } catch {
            return value;
          }
        },
      },
      {
        field: "severity",
        headerName: "Severity",
        width: 110,
        cellRenderer: ({ value }: { value: number }) => (
          <SeverityBadge severity={value} />
        ),
      },
      {
        field: "interface",
        headerName: "Iface",
        width: 90,
        cellClass: "font-mono text-muted-foreground",
      },
      {
        headerName: "Source",
        width: 170,
        cellClass: "font-mono",
        valueGetter: ({ data }: { data: Alert }) =>
          `${data.src_ip}:${data.src_port}`,
      },
      {
        headerName: "Destination",
        width: 170,
        cellClass: "font-mono",
        valueGetter: ({ data }: { data: Alert }) =>
          `${data.dest_ip}:${data.dest_port}`,
      },
      {
        field: "proto",
        headerName: "Proto",
        width: 80,
        cellClass: "font-mono text-muted-foreground",
      },
      {
        field: "app_proto",
        headerName: "App",
        width: 90,
        cellClass: "font-mono text-muted-foreground",
      },
      {
        field: "action",
        headerName: "Action",
        width: 110,
        cellRenderer: ({ value }: { value: string }) => (
          <ActionBadge action={value} />
        ),
      },
      {
        field: "signature",
        headerName: "Signature",
        flex: 1,
        minWidth: 200,
        cellClass: "font-sans",
      },
    ],
    [],
  );

  const gridTheme = themeQuartz.withParams({
    browserColorScheme: isDark ? "dark" : "light",
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif",
    cellFontFamily: '"IBM Plex Mono", ui-monospace, monospace',
    fontSize: "12px",
    cellFontSize: "11px",
    dataFontSize: "11px",
    headerFontSize: "11px",
    headerFontWeight: 600,
    backgroundColor: tokenColor("--card", "#ffffff"),
    foregroundColor: tokenColor("--foreground", "#14212b"),
    cellTextColor: tokenColor("--foreground", "#14212b"),
    headerBackgroundColor: tokenColor("--muted", "#e6ecea"),
    headerTextColor: tokenColor("--muted-foreground", "#5c6d73"),
    borderColor: tokenColor("--border", "#d5dfdc"),
    accentColor: tokenColor("--primary", "#2463a6"),
    chromeBackgroundColor: tokenColor("--card", "#ffffff"),
    oddRowBackgroundColor: tokenColor("--background", "#f0f4f2"),
    rowHoverColor: tokenColor("--accent", "#e6ecea"),
    selectedRowBackgroundColor: tokenColor("--secondary", "#e6ecea"),
    borderRadius: "0px",
    wrapperBorderRadius: "0px",
    headerHeight: 36,
    cellHorizontalPadding: "12px",
  });

  const donutColors = [
    tokenColor("--chart-download", "#2463a6"),
    tokenColor("--chart-upload", "#c85a22"),
    tokenColor("--chart-cpu", "#2e7d5b"),
    tokenColor("--chart-memory", "#b27918"),
  ];

  return (
    <div className="page-shell">
      <PageHeader
        title="Suricata IDS"
        description="Alert totals, severity splits and recent signatures from the router’s Suricata sensor."
        actions={
          <>
            <span className="panel-meta hidden sm:inline">
              refresh on demand · 60s cache
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={refresh}
              disabled={isFetching}
            >
              {isFetching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden />
              )}
              Refresh
            </Button>
          </>
        }
      />

      {isLoading ? (
        <div className="space-y-4" role="status" aria-label="Loading IDS data">
          <section className="panel">
            <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
              {["Total alerts", "Blocked", "High severity", "Unique signatures"].map(
                (label) => (
                  <div key={label} className="bg-card p-3 sm:p-4">
                    <p className="text-[0.6875rem] font-semibold text-muted-foreground">
                      {label}
                    </p>
                    <div className="mt-2 h-5 w-14 animate-pulse bg-muted" />
                  </div>
                ),
              )}
            </div>
          </section>
          <section className="panel space-y-3 p-4">
            <div className="h-4 w-40 animate-pulse bg-muted" />
            <div className="h-48 animate-pulse bg-muted" />
          </section>
        </div>
      ) : (
        <>
          <section className="panel" aria-label="IDS summary">
            <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
              <StatCell label="Total alerts" value={summary?.total ?? 0} />
              <StatCell
                label="Blocked"
                value={
                  summary?.action_counts?.["drop"] ??
                  summary?.action_counts?.["blocked"] ??
                  0
                }
                sub="action: drop / block"
              />
              <StatCell
                label="High severity"
                value={summary?.severity_counts?.[1] ?? 0}
                sub="severity 1"
              />
              <StatCell
                label="Unique signatures"
                value={summary?.top_signatures?.length ?? 0}
                sub="top 10 shown"
              />
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="segmented" role="group" aria-label="IDS views">
              {(["overview", "feed"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  data-active={activeTab === tab}
                  aria-pressed={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  className="segment"
                >
                  {tab === "overview" ? "Overview" : "Alert feed"}
                </button>
              ))}
            </div>
            {summary && (
              <span className="panel-meta">
                30-min timeline buckets · severity 1 is highest
              </span>
            )}
          </div>

          {activeTab === "overview" && summary && (
            <div className="space-y-4">
              <section className="panel">
                <div className="panel-header">
                  <h2 className="panel-title flex items-center gap-2">
                    <Activity className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                    Alert timeline
                  </h2>
                  <span className="panel-meta">30-min buckets</span>
                </div>
                <div className="p-3 sm:p-4">
                  {summary.timeline.length > 0 ? (
                    <TimelineChart
                      timeline={summary.timeline}
                      isDark={isDark}
                    />
                  ) : (
                    <p className="empty-state">No timeline data</p>
                  )}
                </div>
              </section>

              <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                <section className="panel">
                  <div className="panel-header">
                    <h2 className="panel-title flex items-center gap-2">
                      <Network className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                      Interface distribution
                    </h2>
                  </div>
                  <div className="p-3 sm:p-4">
                    <SplitDonut
                      counts={summary.interface_counts}
                      isDark={isDark}
                      colors={donutColors}
                    />
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-header">
                    <h2 className="panel-title flex items-center gap-2">
                      <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                      Protocol distribution
                    </h2>
                  </div>
                  <div className="p-3 sm:p-4">
                    <SplitDonut
                      counts={summary.protocol_counts}
                      isDark={isDark}
                      colors={donutColors}
                    />
                  </div>
                </section>
              </div>

              <section className="panel">
                <div className="panel-header">
                  <h2 className="panel-title">Top 10 signatures</h2>
                  <span className="panel-meta">Sorted by alert count</span>
                </div>
                <div style={{ height: 280 }}>
                  <AgGridReact
                    theme={gridTheme}
                    columnDefs={sigColDefs}
                    rowData={summary.top_signatures}
                    domLayout="normal"
                    suppressCellFocus
                    rowHeight={36}
                    headerHeight={36}
                  />
                </div>
              </section>

              <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                <section className="panel">
                  <div className="panel-header">
                    <h2 className="panel-title">Top source IPs</h2>
                  </div>
                  <div style={{ height: 260 }}>
                    <AgGridReact
                      theme={gridTheme}
                      columnDefs={srcColDefs}
                      rowData={summary.top_src_ips}
                      domLayout="normal"
                      suppressCellFocus
                      rowHeight={36}
                      headerHeight={36}
                    />
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-header">
                    <h2 className="panel-title">Top destination IPs</h2>
                  </div>
                  <div style={{ height: 260 }}>
                    <AgGridReact
                      theme={gridTheme}
                      columnDefs={destColDefs}
                      rowData={summary.top_dest_ips}
                      domLayout="normal"
                      suppressCellFocus
                      rowHeight={36}
                      headerHeight={36}
                    />
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeTab === "feed" && (
            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Alert feed</h2>
                <span className="panel-meta">
                  {filtered.length} visible alerts
                </span>
              </div>
              <div className="border-b border-border p-3 sm:p-4">
                <div className="toolbar">
                  <Input
                    className="min-w-0 flex-1 basis-[220px]"
                    aria-label="Filter alerts"
                    placeholder="Filter IP, signature, protocol or interface"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  />
                  <select
                    aria-label="Alert rows"
                    value={alertLines}
                    onChange={(e) => setAlertLines(Number(e.target.value))}
                  >
                    <option value={100}>100 rows</option>
                    <option value={200}>200 rows</option>
                    <option value={500}>500 rows</option>
                    <option value={1000}>1000 rows</option>
                  </select>
                </div>
              </div>
              <div style={{ height: 520 }}>
                <AgGridReact
                  theme={gridTheme}
                  columnDefs={alertColDefs}
                  rowData={filtered}
                  domLayout="normal"
                  suppressCellFocus
                  rowHeight={34}
                  headerHeight={36}
                  pagination
                  paginationPageSize={20}
                />
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
