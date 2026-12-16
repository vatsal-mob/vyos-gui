import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ChevronRight,
  Download,
  Radio,
  RefreshCw,
  ShieldCheck,
  ZoomIn,
} from "lucide-react";
import {
  useComparison,
  useHistory,
  useInbox,
  useLive,
  type Live,
  type Notice,
  type Sample,
} from "../hooks/useMonitoring";
import { useTopTalkers } from "../hooks/useVyos";
import { usePendingStore } from "../store/pending";
import { Button } from "../components/ui/button";
import PageHeader from "../components/shared/PageHeader";
import TopTalkers from "../components/dashboard/TopTalkers";
import FirewallFeed from "../components/dashboard/FirewallFeed";
import { Timeline } from "../components/dashboard/Timeline";
import { Events } from "../components/dashboard/Notifications";
import Widgets from "../components/dashboard/Widgets";
import {
  exportRows,
  mean,
  selectRange,
  type WindowRange,
} from "../lib/performance";
import { cn } from "../lib/utils";

type PortState = "live" | "degraded" | "down" | "off";

interface Port {
  label: string;
  to: string;
  state: PortState;
  reading: string;
  note?: string;
}

interface DashboardAlert {
  title: string;
  detail?: string;
  time?: string;
  state: "down" | "degraded";
}

const PORT_MARK: Record<PortState, string> = {
  live: "state-live",
  degraded: "state-degraded",
  down: "state-down",
  off: "state-off",
};

const PORT_LABEL: Record<PortState, string> = {
  live: "Live",
  degraded: "Degraded",
  down: "Down",
  off: "No reading",
};

const PERIODS = [
  { hours: 1, label: "1h" },
  { hours: 6, label: "6h" },
  { hours: 24, label: "24h" },
  { hours: 168, label: "7d" },
  { hours: 720, label: "30d" },
];

const WAN_TRACES = [
  {
    key: "download_mbps" as const,
    label: "Download",
    color: "hsl(var(--chart-download))",
  },
  {
    key: "upload_mbps" as const,
    label: "Upload",
    color: "hsl(var(--chart-upload))",
  },
];

const SYSTEM_TRACES = [
  {
    key: "cpu_percent" as const,
    label: "CPU",
    color: "hsl(var(--chart-cpu))",
  },
  {
    key: "memory_percent" as const,
    label: "Memory",
    color: "hsl(var(--chart-memory))",
  },
];

const COMPARISON_ROWS = [
  { key: "download_mbps", label: "Download (Mbps)", digits: 2 },
  { key: "upload_mbps", label: "Upload (Mbps)", digits: 2 },
  { key: "cpu_percent", label: "CPU (%)", digits: 2 },
  { key: "memory_percent", label: "Memory (%)", digits: 2 },
  { key: "connections", label: "Connections", digits: 0 },
  { key: "count", label: "Samples", digits: 0 },
] as const;

const fmt = (value?: number | null, suffix = "", digits = 1) =>
  value == null ? "—" : `${Number(value).toFixed(digits)}${suffix}`;

function rate(value?: number | null) {
  if (value == null) return "—";
  return `${value.toFixed(value >= 100 ? 0 : 1)} Mbps`;
}

function speed(value?: number | null) {
  if (value == null) return "—";
  if (value >= 1000)
    return `${(value / 1000).toFixed(value % 1000 ? 1 : 0)} Gbps`;
  return `${value.toFixed(0)} Mbps`;
}

function relativeTime(ts: number | undefined, nowMs: number) {
  if (ts == null) return "";
  const seconds = Math.max(0, Math.floor(nowMs / 1000 - ts));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return new Date(ts * 1000).toLocaleDateString();
}

function StateLine({
  state,
  children,
}: {
  state: PortState;
  children: ReactNode;
}) {
  const tone =
    state === "live"
      ? "text-success"
      : state === "degraded"
        ? "text-warning"
        : state === "down"
          ? "text-destructive"
          : "text-muted-foreground";
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 text-[11px] leading-snug",
        tone,
      )}
    >
      <span aria-hidden className={cn("state-mark", PORT_MARK[state])} />
      <span className="min-w-0">{children}</span>
    </span>
  );
}

function WidgetPanel({
  title,
  meta,
  children,
}: {
  title: string;
  meta?: string;
  children: ReactNode;
}) {
  return (
    <section className="panel h-full min-w-0">
      <div className="panel-header">
        <h3 className="panel-title">{title}</h3>
        {meta && <span className="panel-meta">{meta}</span>}
      </div>
      <div className="p-3 text-[0.8125rem] sm:p-4">{children}</div>
    </section>
  );
}

function Reading({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="mono-data text-right text-foreground">{value}</span>
    </div>
  );
}

function Meter({
  label,
  value,
  colorClass,
}: {
  label: string;
  value?: number | null;
  colorClass: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground">{label}</span>
        <span className="mono-data text-foreground">{fmt(value, "%")}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-[1px] bg-muted">
        <div
          className={cn("h-full", colorClass)}
          style={{ width: `${Math.min(100, Math.max(0, value ?? 0))}%` }}
        />
      </div>
    </div>
  );
}

function SystemWidget({ data: d }: { data?: Live }) {
  return (
    <WidgetPanel title="System health">
      <div className="space-y-3">
        <Meter label="CPU" value={d?.cpu_percent} colorClass="bg-chart-cpu" />
        <Meter
          label="Memory"
          value={d?.memory_percent}
          colorClass="bg-chart-memory"
        />
        <Meter
          label="Root disk"
          value={d?.disk_percent}
          colorClass="bg-primary"
        />
      </div>
      <div className="mt-3 border-t border-border pt-2">
        <Reading label="Temperature" value={fmt(d?.temperature_c, " °C")} />
        <Reading
          label="Memory (GiB)"
          value={
            d
              ? `${fmt(d.memory_used / 2 ** 30)} / ${fmt(d.memory_total / 2 ** 30)}`
              : "—"
          }
        />
        <Reading
          label="Load · 1 / 5 / 15 min"
          value={[d?.load_1m, d?.load_5m, d?.load_15m]
            .map((n) => fmt(n, "", 2))
            .join(" / ")}
        />
      </div>
      {!!Object.keys(d?.cores ?? {}).length && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {Object.entries(d?.cores ?? {}).map(([name, value]) => (
            <span key={name} className="chip">
              {name} {fmt(value, "%")}
            </span>
          ))}
        </div>
      )}
    </WidgetPanel>
  );
}

function InterfacesWidget({ data: d }: { data?: Live }) {
  return (
    <WidgetPanel
      title="Interfaces"
      meta={
        d
          ? `${d.interfaces_up ?? "—"} up, ${d.interfaces_down ?? "—"} down`
          : undefined
      }
    >
      <p className="mb-2 text-[11.5px] leading-relaxed text-muted-foreground">
        Rates in Mbps. Errors and drops are cumulative.
      </p>
      {d?.traffic?.length ? (
        <div>
          {d.traffic.map((t) => (
            <div
              key={t.name}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-b border-border/70 py-2 first:pt-0 last:border-b-0"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden
                  className={cn(
                    "state-mark",
                    t.up ? "state-live" : "state-down",
                  )}
                />
                <span className="truncate font-mono text-[12px] font-medium">
                  {t.name}
                </span>
                {t.name === d.wan && <span className="chip">WAN</span>}
              </div>
              <div className="mono-data text-right text-[11px] text-muted-foreground">
                {t.up ? `↓ ${rate(t.rx)} · ↑ ${rate(t.tx)}` : "No link"}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {fmt(t.utilization, "%")} of {speed(t.speed_mbps)}
              </div>
              <div className="mono-data text-right text-[11px] text-muted-foreground">
                {t.errors ?? "—"} err · {t.drops ?? "—"} drop
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-muted-foreground">
          {d ? "No interfaces reported." : "Waiting for router."}
        </p>
      )}
      <div className="mt-3 border-t border-border pt-2">
        <p className="mb-1 text-[11px] font-medium text-muted-foreground">
          WireGuard · Handshakes in the last 3 minutes
        </p>
        {Object.entries(d?.wireguard ?? {}).map(([name, peers]) => (
          <Reading
            key={name}
            label={name}
            value={`${peers.recent} / ${peers.total} peers`}
          />
        ))}
        {!Object.keys(d?.wireguard ?? {}).length && (
          <p className="text-muted-foreground">
            {d?.wireguard ? "No peers" : "Unavailable"}
          </p>
        )}
      </div>
    </WidgetPanel>
  );
}

function RecentEventsWidget() {
  const inbox = useInbox();
  return (
    <WidgetPanel
      title="Recent events"
      meta={inbox.data ? `${inbox.data.events.length} total` : undefined}
    >
      {inbox.data ? (
        <Events rows={inbox.data.events.slice(0, 5)} />
      ) : inbox.isError ? (
        "Events unavailable"
      ) : (
        "Loading…"
      )}
    </WidgetPanel>
  );
}

function AlertsWidget({
  alerts,
  enabled,
  alertHistoryUnavailable,
}: {
  alerts: DashboardAlert[];
  enabled?: boolean;
  alertHistoryUnavailable: boolean;
}) {
  return (
    <WidgetPanel
      title="Active alerts"
      meta={alerts.length ? `${alerts.length} active` : undefined}
    >
      {enabled === false && (
        <p className="mb-2 text-[11.5px] text-muted-foreground">
          Monitoring disabled · Showing last recorded state
        </p>
      )}
      {alerts.length ? (
        <div className="space-y-2">
          {alerts.map((alert) => (
            <StateLine key={alert.title} state={alert.state}>
              {alert.title}
            </StateLine>
          ))}
        </div>
      ) : alertHistoryUnavailable ? (
        "Alerts unavailable"
      ) : (
        "No active alerts"
      )}
    </WidgetPanel>
  );
}

function PortBank({
  title,
  marker,
  ports,
  columns,
}: {
  title: string;
  marker: string;
  ports: Port[];
  columns: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3 border-b border-border bg-secondary/60 px-3 py-1.5">
        <span className="flex items-center gap-2 text-[11.5px] font-semibold text-foreground">
          <span aria-hidden className={cn("h-2 w-2 rounded-[1px]", marker)} />
          {title}
        </span>
        <span className="mono-data text-[10.5px] text-muted-foreground">
          {ports.length} ports
        </span>
      </div>
      <div className={cn("grid min-w-0 gap-px bg-border", columns)}>
        {ports.map((port) => (
          <Link
            key={port.to}
            to={port.to}
            aria-label={`${port.label}: ${port.reading}. ${port.note ?? PORT_LABEL[port.state]}.`}
            className="group flex min-h-[74px] min-w-0 flex-col justify-between gap-2 bg-card p-2.5 transition-colors hover:bg-accent sm:p-3"
          >
            <span className="flex min-w-0 items-start justify-between gap-1.5">
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  aria-hidden
                  className={cn("state-mark", PORT_MARK[port.state])}
                />
                <span className="truncate text-[12px] font-semibold text-foreground">
                  {port.label}
                </span>
              </span>
              <ChevronRight
                size={12}
                aria-hidden
                className="mt-0.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              />
            </span>
            <span
              className="mono-data block truncate text-[10.5px] leading-tight text-muted-foreground"
              title={port.reading}
            >
              {port.reading}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

function ManagementPorts({
  data: d,
  stale,
  limits,
}: {
  data?: Live;
  stale: boolean;
  limits?: Record<string, number>;
}) {
  const rawState = (state: PortState): PortState =>
    stale || !d ? "off" : state;
  const note = d && stale ? "Stale reading" : undefined;
  const wg = Object.entries(d?.wireguard ?? {});
  const wgRecent = wg.reduce((total, [, peers]) => total + peers.recent, 0);
  const wgTotal = wg.reduce((total, [, peers]) => total + peers.total, 0);
  const cpuLimit = limits?.cpu_percent;
  const memoryLimit = limits?.memory_percent;
  const overLimit =
    (d?.cpu_percent != null &&
      cpuLimit != null &&
      d.cpu_percent >= cpuLimit) ||
    (d?.memory_percent != null &&
      memoryLimit != null &&
      d.memory_percent >= memoryLimit);
  const trafficCount = d?.traffic?.length ?? 0;
  const systemKnown =
    d?.cpu_percent != null || d?.memory_percent != null;

  const overview: Port[] = [
    {
      label: "Devices",
      to: "/devices",
      state: rawState(
        d?.connected_devices == null
          ? "off"
          : d.connected_devices > 0
            ? "live"
            : "off",
      ),
      reading:
        d?.connected_devices != null
          ? `${d.connected_devices} seen`
          : "Inventory",
      note,
    },
    {
      label: "Connections",
      to: "/connections",
      state: rawState(
        d?.connections == null ? "off" : d.connections > 0 ? "live" : "off",
      ),
      reading:
        d?.connections != null
          ? `${d.connections.toLocaleString()} active`
          : "Sessions",
      note,
    },
    {
      label: "Interfaces",
      to: "/interfaces",
      state: rawState(
        trafficCount === 0
          ? "off"
          : d?.interfaces_down
            ? d.interfaces_up
              ? "degraded"
              : "down"
            : "live",
      ),
      reading:
        d?.interfaces_up != null
          ? `${d.interfaces_up} up, ${d.interfaces_down ?? 0} down`
          : "Interfaces",
      note,
    },
    {
      label: "Routing",
      to: "/routing",
      state: "off",
      reading: "Route table",
      note,
    },
    {
      label: "NAT",
      to: "/nat",
      state: "off",
      reading: "NAT rules",
      note,
    },
    {
      label: "DHCP",
      to: "/dhcp",
      state: rawState(
        d?.active_leases == null
          ? "off"
          : d.active_leases > 0
            ? "live"
            : "off",
      ),
      reading:
        d?.active_leases != null ? `${d.active_leases} leases` : "DHCP pools",
      note,
    },
    {
      label: "DNS",
      to: "/dns",
      state: "off",
      reading: "Resolvers",
      note,
    },
    {
      label: "VPN",
      to: "/vpn",
      state: rawState(
        !wg.length ? "off" : wgTotal > 0 ? "live" : "off",
      ),
      reading: wg.length ? `${wgRecent} of ${wgTotal} peers` : "WireGuard",
      note,
    },
  ];

  const security: Port[] = [
    {
      label: "Firewall",
      to: "/firewall",
      state: "off",
      reading: "Rules & logs",
      note,
    },
    {
      label: "IDS Alerts",
      to: "/ids",
      state: "off",
      reading: "Suricata alerts",
      note,
    },
    {
      label: "Flow",
      to: "/flow",
      state: "off",
      reading: "Flow samples",
      note,
    },
    {
      label: "Logs",
      to: "/logs",
      state: "off",
      reading: "System log",
      note,
    },
    {
      label: "Diagnostics",
      to: "/diagnostics",
      state: rawState(
        d?.router_latency_ms != null ? "live" : "off",
      ),
      reading:
        d?.router_latency_ms != null
          ? `API ${Math.round(d.router_latency_ms)} ms`
          : "Ping & trace",
      note,
    },
    {
      label: "Audit Log",
      to: "/audit",
      state: "off",
      reading: "Change history",
      note,
    },
    {
      label: "Services",
      to: "/services",
      state: "off",
      reading: "Service state",
      note,
    },
    {
      label: "Backups",
      to: "/backups",
      state: "off",
      reading: "Snapshots",
      note,
    },
    {
      label: "System",
      to: "/system",
      state: rawState(
        !systemKnown ? "off" : overLimit ? "degraded" : "live",
      ),
      reading: systemKnown
        ? `CPU ${fmt(d?.cpu_percent, "%", 0)}, RAM ${fmt(d?.memory_percent, "%", 0)}`
        : "System load",
      note,
    },
  ];

  return (
    <section className="panel" aria-labelledby="management-ports-title">
      <div className="panel-header flex-wrap gap-x-4 gap-y-2">
        <h2 id="management-ports-title" className="panel-title">
          Management ports
        </h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted-foreground">
          <span className="mono-data">
            {overview.length + security.length} areas
          </span>
          {(["live", "degraded", "down", "off"] as const).map((state) => (
            <span key={state} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className={cn("state-mark", PORT_MARK[state])}
              />
              {PORT_LABEL[state]}
            </span>
          ))}
        </div>
      </div>
      <PortBank
        title="Overview and network"
        marker="bg-primary"
        ports={overview}
        columns="grid-cols-2 md:grid-cols-4 xl:grid-cols-8"
      />
      <div className="border-t border-border">
        <PortBank
          title="Security, visibility and system"
          marker="bg-orange"
          ports={security}
          columns="grid-cols-2 md:grid-cols-3 xl:grid-cols-9"
        />
      </div>
    </section>
  );
}

function eventState(row: Notice): PortState {
  const message = row.message.toLowerCase();
  if (row.category === "alert") return "down";
  if (row.category === "recovery") return "live";
  if (/down|fail|error|drop|lost|unavailable/.test(message)) return "down";
  if (
    row.category === "interface" ||
    row.category === "configuration" ||
    row.category === "vpn"
  )
    return "live";
  return "off";
}

function RecentLinkEvents({ nowMs }: { nowMs: number }) {
  const inbox = useInbox();
  const rows = inbox.data?.events.slice(0, 5) ?? [];
  return (
    <div className="border-t border-border px-3 py-3 sm:px-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-[11.5px] font-semibold text-foreground">
          Recent link events
        </h3>
        <span className="panel-meta">Latest 5</span>
      </div>
      {rows.length ? (
        <ul className="divide-y divide-border/70">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex items-start gap-2.5 py-2 first:pt-0 last:pb-0"
            >
              <span
                aria-hidden
                className={cn("state-mark mt-1.5", PORT_MARK[eventState(row)])}
              />
              <span className="min-w-0 flex-1 break-words text-[0.8125rem] leading-snug text-foreground">
                {row.message}
              </span>
              <time
                className="shrink-0 font-mono text-[10.5px] text-muted-foreground"
                title={new Date(row.ts * 1000).toLocaleString()}
              >
                {relativeTime(row.ts, nowMs)}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">
          {inbox.isError
            ? "Event history unavailable."
            : inbox.isLoading
              ? "Reading events…"
              : "No recent events."}
        </p>
      )}
    </div>
  );
}

function LinkStatus({
  data: d,
  isLoading,
  isError,
  nowMs,
}: {
  data?: Live;
  isLoading: boolean;
  isError: boolean;
  nowMs: number;
}) {
  const links = d?.traffic ?? [];
  const up = links.filter((link) => link.up).length;
  const down = links.filter((link) => !link.up).length;
  return (
    <section
      className="panel flex h-full min-w-0 flex-col"
      aria-labelledby="link-status-title"
    >
      <div className="panel-header">
        <h2 id="link-status-title" className="panel-title">
          Link status
        </h2>
        <span className="panel-meta">
          {links.length
            ? `${up} up, ${down} down`
            : isError
              ? "Unavailable"
              : "Loading"}
        </span>
      </div>
      {links.length ? (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Interface</th>
                <th>State</th>
                <th>Link</th>
                <th className="text-right">Download</th>
                <th className="text-right">Upload</th>
                <th className="text-right">Utilization</th>
              </tr>
            </thead>
            <tbody>
              {links.map((link) => (
                <tr key={link.name}>
                  <td className="font-mono text-[12px] font-medium text-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      {link.name}
                      {link.name === d?.wan && (
                        <span className="rounded border border-primary/30 bg-primary/5 px-1 py-0.5 font-sans text-[9.5px] font-semibold text-primary">
                          WAN
                        </span>
                      )}
                    </span>
                  </td>
                  <td>
                    <StateLine state={link.up ? "live" : "down"}>
                      {link.up ? "Up" : "Down"}
                    </StateLine>
                  </td>
                  <td className="mono-data text-[12px]">
                    {link.up ? speed(link.speed_mbps) : "No link"}
                  </td>
                  <td className="mono-data text-right text-[12px]">
                    {link.up ? rate(link.rx) : "—"}
                  </td>
                  <td className="mono-data text-right text-[12px]">
                    {link.up ? rate(link.tx) : "—"}
                  </td>
                  <td className="mono-data text-right text-[12px]">
                    {link.up
                      ? fmt(
                          link.utilization,
                          "%",
                          link.utilization != null &&
                            link.utilization % 1 !== 0
                            ? 1
                            : 0,
                        )
                      : "0%"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid min-h-[170px] place-items-center p-6 text-[0.8125rem] text-muted-foreground">
          {isLoading
            ? "Reading interfaces…"
            : isError
              ? "Interface status unavailable."
              : "No interfaces reported."}
        </div>
      )}
      <RecentLinkEvents nowMs={nowMs} />
    </section>
  );
}

function StagedChangesPanel() {
  const tokens = usePendingStore((state) => state.tokens);
  function openTray() {
    window.dispatchEvent(new Event("vyos:open-pending"));
    requestAnimationFrame(() => {
      const tray = document.querySelector<HTMLElement>(
        '[aria-label="Pending configuration"]',
      );
      tray?.scrollIntoView({ block: "nearest" });
      tray?.focus();
    });
  }
  return (
    <section className="panel" aria-labelledby="staged-changes-title">
      <div className="panel-header">
        <h2 id="staged-changes-title" className="panel-title">
          Staged changes
        </h2>
        <span
          className={cn("chip", tokens.length > 0 && "chip-pending")}
        >
          {tokens.length} pending
        </span>
      </div>
      <div className="space-y-3 p-3 sm:p-4">
        {tokens.length ? (
          <>
            <ul className="divide-y divide-border/70">
              {tokens.slice(0, 3).map((token, index) => (
                <li
                  key={token}
                  className="flex items-center justify-between gap-2 py-2 text-[0.8125rem] first:pt-0"
                >
                  <span className="min-w-0 truncate">
                    Staged operation {index + 1}
                  </span>
                  <span className="mono-data text-[10.5px] text-muted-foreground">
                    #{index + 1}
                  </span>
                </li>
              ))}
            </ul>
            {tokens.length > 3 && (
              <p className="text-[11.5px] text-muted-foreground">
                +{tokens.length - 3} more staged operations
              </p>
            )}
            <button type="button" onClick={openTray} className="text-link">
              Open pending tray
            </button>
          </>
        ) : (
          <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">
            No staged changes. Configuration edits remain here until you review
            and apply them.
          </p>
        )}
        <div className="flex items-start gap-2 rounded border border-border bg-secondary/60 p-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
          <ShieldCheck
            size={14}
            aria-hidden
            className="mt-0.5 shrink-0 text-success"
          />
          <span>Snapshot and revision check required before apply.</span>
        </div>
      </div>
    </section>
  );
}

function AlertsPanel({
  alerts,
  loading,
  unavailable,
}: {
  alerts: DashboardAlert[];
  loading: boolean;
  unavailable: boolean;
}) {
  return (
    <section className="panel" aria-labelledby="alerts-title">
      <div className="panel-header">
        <h2 id="alerts-title" className="panel-title">
          Alerts
        </h2>
        <span className={cn("chip", alerts.length > 0 && "chip-fault")}>
          {alerts.length} active
        </span>
      </div>
      <div className="space-y-3 p-3 sm:p-4">
        {alerts.length ? (
          <div className="divide-y divide-border/70">
            {alerts.map((alert) => (
              <div
                key={alert.title}
                className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0"
              >
                <span
                  aria-hidden
                  className={cn(
                    "state-mark mt-1.5",
                    PORT_MARK[alert.state],
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[0.8125rem] font-semibold leading-snug text-foreground">
                    {alert.title}
                  </p>
                  {alert.detail && (
                    <p className="mt-0.5 break-words text-[11.5px] leading-relaxed text-muted-foreground">
                      {alert.detail}
                    </p>
                  )}
                </div>
                {alert.time && (
                  <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">
                    {alert.time}
                  </span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[0.8125rem] text-muted-foreground">
            {unavailable
              ? "Alert history unavailable."
              : loading
                ? "Reading alerts…"
                : "No active alerts."}
          </p>
        )}
        <Link to="/diagnostics" className="text-link inline-flex">
          Open diagnostics
        </Link>
      </div>
    </section>
  );
}

function HealthReading({
  label,
  value,
  state,
  children,
}: {
  label: string;
  value: ReactNode;
  state: PortState;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 bg-card p-3 sm:p-3.5">
      <div className="text-[10.5px] font-medium text-muted-foreground">
        {label}
      </div>
      <div className="mono-data mt-1 text-[1.05rem] font-semibold leading-tight text-foreground">
        {value}
      </div>
      <div className="mt-1.5">
        <StateLine state={state}>{children}</StateLine>
      </div>
    </div>
  );
}

function DailyHealth({
  data: d,
  stale,
  nowMs,
  alerts,
  alertHistoryUnavailable,
}: {
  data?: Live;
  stale: boolean;
  nowMs: number;
  alerts: DashboardAlert[];
  alertHistoryUnavailable: boolean;
}) {
  const [hours, setHours] = useState(1);
  const [zoom, setZoom] = useState<WindowRange | null>(null);
  const [cursor, point] = useState<number | null>(null);
  const [recent, setRecent] = useState<Sample[]>([]);
  const history = useHistory(hours);
  const inbox = useInbox();
  const talkers = useTopTalkers();
  const hourly = hours === 720;
  const comparison = useComparison(hourly);

  useEffect(() => {
    if (!d) return;
    setRecent((rows) => [
      ...rows.filter((row) => row.ts < d.sampled_at).slice(-119),
      { ...d, ts: d.sampled_at } as Sample,
    ]);
  }, [d]);

  const nowSeconds = nowMs / 1000;
  const end = hourly
    ? Math.floor(nowSeconds / 3600) * 3600
    : Math.max(nowSeconds, d?.sampled_at ?? 0);
  const range: WindowRange = zoom ?? [end - hours * 3600, end];
  const rows = selectRange(history.data ?? [], recent, range, hourly);
  const shared = {
    rows,
    range,
    hourly,
    cursor,
    point,
    zoom: setZoom,
  };
  const availability = mean(
    history.data?.length
      ? history.data.filter(
          (row) => row.ts >= range[0] && row.ts <= range[1],
        )
      : rows,
    "wan_available",
  );
  const topTalker =
    talkers.data?.talkers?.[0]?.ip ?? talkers.data?.by_bytes?.[0]?.ip;
  const cpuLimit = inbox.data?.limits?.cpu_percent;
  const memoryLimit = inbox.data?.limits?.memory_percent;
  const cpuOver =
    d?.cpu_percent != null &&
    cpuLimit != null &&
    d.cpu_percent >= cpuLimit;
  const memoryOver =
    d?.memory_percent != null &&
    memoryLimit != null &&
    d.memory_percent >= memoryLimit;
  const overLimit = memoryOver || cpuOver;
  const historyNote = history.isError
    ? "History unavailable."
    : history.isLoading
      ? "Loading history…"
      : d && !d.history_enabled
        ? "History disabled · Session readings only."
        : hourly
          ? "Completed hourly averages"
          : "Drag across either chart to zoom";

  const probeState: PortState =
    !d || stale
      ? "off"
      : !d.probe_enabled || d.wan_available == null
        ? "off"
        : d.wan_available
          ? "live"
          : "down";
  const probeText =
    !d || stale
      ? d
        ? "Last known reading"
        : "Waiting for router"
      : !d.probe_enabled
        ? "WAN probe not configured"
        : d.wan_available == null
          ? "Probe unavailable"
          : d.wan_available
            ? "Probe responding"
            : "Probe failed";

  const devicesState: PortState =
    !d || stale
      ? "off"
      : d.connected_devices == null
        ? "off"
        : "live";
  const devicesText =
    !d || stale
      ? d
        ? "Last known reading"
        : "Waiting for router"
      : d.connected_devices == null
        ? "No device count"
        : `${fmt(d.active_leases, "", 0)} active, ${fmt(d.static_reservations, "", 0)} reserved`;

  const systemState: PortState =
    !d || stale || (d.cpu_percent == null && d.memory_percent == null)
      ? "off"
      : overLimit
        ? "degraded"
        : "live";
  const systemText =
    !d || stale
      ? d
        ? "Last known reading"
        : "Waiting for router"
      : cpuLimit != null && memoryLimit != null
        ? overLimit
          ? "Above configured limit"
          : `Under ${cpuLimit}% / ${memoryLimit}% limits`
        : "Current router reading";

  const connectionsState: PortState =
    !d || stale
      ? "off"
      : d.connections != null && d.connections > 0
        ? "live"
        : "off";
  const connectionsText =
    !d || stale
      ? d
        ? "Last known reading"
        : "Waiting for router"
      : topTalker
        ? `Top talker ${topTalker}`
        : "Tracked sessions";

  return (
    <section
      className="min-w-0 space-y-4"
      aria-labelledby="daily-health-title"
    >
      <div className="panel">
        <div className="panel-header flex-wrap gap-x-4 gap-y-2">
          <h2 id="daily-health-title" className="panel-title">
            Daily health check
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="panel-meta hidden sm:inline">
              {d ? `Read ${relativeTime(d.sampled_at, nowMs)}` : "Waiting for router"}
            </span>
            <div
              className="flex items-center gap-0.5 rounded border border-border bg-background p-0.5"
              role="group"
              aria-label="Health check window"
            >
              {PERIODS.map((period) => (
                <button
                  key={period.hours}
                  type="button"
                  aria-pressed={hours === period.hours}
                  onClick={() => {
                    setHours(period.hours);
                    setZoom(null);
                  }}
                  className={cn(
                    "rounded-[3px] border border-transparent px-2 py-1 font-mono text-[10.5px] font-medium text-muted-foreground transition-colors hover:text-foreground",
                    hours === period.hours &&
                      "border-border bg-card text-foreground",
                  )}
                >
                  {period.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
          <HealthReading
            label="WAN throughput"
            value={
              <>
                {d?.download_mbps != null
                  ? d.download_mbps.toFixed(1)
                  : "—"}
                <span className="mx-1 text-muted-foreground">/</span>
                {d?.upload_mbps != null ? d.upload_mbps.toFixed(1) : "—"}
                <span className="ml-1 font-sans text-[10.5px] font-medium text-muted-foreground">
                  Mbps
                </span>
              </>
            }
            state={probeState}
          >
            {probeText}
          </HealthReading>
          <HealthReading
            label="DHCP devices"
            value={
              d?.connected_devices != null
                ? d.connected_devices.toLocaleString()
                : "—"
            }
            state={devicesState}
          >
            {devicesText}
          </HealthReading>
          <HealthReading
            label="CPU / memory"
            value={
              <>
                {fmt(d?.cpu_percent, "%", 0)}
                <span className="mx-1 text-muted-foreground">/</span>
                {fmt(d?.memory_percent, "%", 0)}
              </>
            }
            state={systemState}
          >
            {systemText}
          </HealthReading>
          <HealthReading
            label="Connections"
            value={
              d?.connections != null
                ? d.connections.toLocaleString()
                : "—"
            }
            state={connectionsState}
          >
            {connectionsText}
          </HealthReading>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-secondary/30 px-3 py-2 sm:px-4">
          <p className="min-w-0 text-[11.5px] text-muted-foreground">
            {historyNote} · {rows.length.toLocaleString()} points
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={range[1] - range[0] < (hourly ? 14400 : 120)}
              onClick={() => setZoom([(range[0] + range[1]) / 2, range[1]])}
            >
              <ZoomIn size={13} aria-hidden />
              Zoom in
            </Button>
            {zoom && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setZoom(null)}
              >
                Reset zoom
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={!rows.length}
              onClick={() => exportRows(rows)}
            >
              <Download size={13} aria-hidden />
              CSV
            </Button>
          </div>
        </div>
      </div>

      {hourly && (
        <section className="panel" aria-label="30-day averages">
          <div className="panel-header">
            <h3 className="panel-title">30-day averages</h3>
            <span className="panel-meta">Current / previous period</span>
          </div>
          {comparison.data ? (
            <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 xl:grid-cols-6">
              {COMPARISON_ROWS.map((row) => (
                <div key={row.key} className="min-w-0 bg-card p-3">
                  <div className="text-[10.5px] text-muted-foreground">
                    {row.label}
                  </div>
                  <div className="mono-data mt-1 break-words text-[0.8125rem] font-medium text-foreground">
                    {[comparison.data?.current, comparison.data?.previous]
                      .map((point) => {
                        const value = point?.[row.key];
                        return typeof value === "number"
                          ? value.toFixed(row.digits)
                          : "—";
                      })
                      .join(" / ")}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="p-3 text-[0.8125rem] text-muted-foreground sm:p-4">
              {comparison.isError ? "Comparison unavailable" : "Loading…"}
            </p>
          )}
        </section>
      )}

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Timeline
          {...shared}
          title="WAN traffic"
          unit="Mbps"
          traces={WAN_TRACES}
        />
        <Timeline
          {...shared}
          title="System utilization"
          fixed={100}
          unit="%"
          traces={SYSTEM_TRACES}
        />
      </div>

      <Widgets
        items={{
          "Internet health": (
            <WidgetPanel
              title="Internet health"
              meta={
                availability != null
                  ? `${fmt(availability * 100, "%", 1)} available`
                  : undefined
              }
            >
              <div className="mb-2">
                <StateLine state={probeState}>{probeText}</StateLine>
                {d?.probed_at && (
                  <p className="mt-1 font-mono text-[10.5px] text-muted-foreground">
                    Last probe{" "}
                    {new Date(d.probed_at * 1000).toLocaleTimeString()}
                  </p>
                )}
              </div>
              <Reading
                label="Availability · selected range"
                value={
                  availability == null
                    ? "—"
                    : fmt(availability * 100, "%")
                }
              />
              <Reading label="Latency" value={fmt(d?.latency_ms, " ms")} />
              <Reading label="Jitter" value={fmt(d?.jitter_ms, " ms")} />
              <Reading
                label="Packet loss"
                value={fmt(d?.loss_percent, "%")}
              />
              <Reading
                label="Router SSH response"
                value={fmt(d?.router_latency_ms, " ms")}
              />
            </WidgetPanel>
          ),
          "System health": <SystemWidget data={d} />,
          "Top consumers": <TopTalkers />,
          Alerts: (
            <AlertsWidget
              alerts={alerts}
              enabled={d?.history_enabled}
              alertHistoryUnavailable={alertHistoryUnavailable}
            />
          ),
          Interfaces: <InterfacesWidget data={d} />,
          "Recent events": <RecentEventsWidget />,
          Firewall: <FirewallFeed />,
        }}
      />
    </section>
  );
}

function buildAlerts(
  data: Live | undefined,
  stale: boolean,
  liveError: boolean,
  active: string[],
  limits: Record<string, number> | undefined,
  nowMs: number,
): DashboardAlert[] {
  const rows: DashboardAlert[] = [];
  if (liveError) {
    rows.push({
      title: data
        ? "Router readings unavailable"
        : "Router offline",
      detail: data
        ? `Showing the last successful reading from ${new Date(data.sampled_at * 1000).toLocaleTimeString()}.`
        : "No telemetry has been received from the router.",
      state: "down",
    });
  } else if (stale) {
    rows.push({
      title: "Router readings are stale",
      detail: `Last successful reading ${relativeTime(data?.sampled_at, nowMs)}.`,
      state: "degraded",
    });
  }

  if (data?.wan_available === false) {
    const latencyLimit = limits?.latency_ms;
    rows.push({
      title: "WAN probe failed",
      detail:
        data.latency_ms != null && latencyLimit != null
          ? `Latest probe ${fmt(data.latency_ms, " ms", 0)} against a ${latencyLimit} ms limit.`
          : "The router could not complete the WAN probe.",
      state: "down",
    });
  }

  const traffic = data?.traffic ?? [];
  const down = traffic.filter((link) => !link.up);
  if (down.length) {
    const upCount = traffic.filter((link) => link.up).length;
    rows.push({
      title:
        down.length === 1
          ? `${down[0].name} is down`
          : `${down.length} interfaces are down`,
      detail: `${upCount} of ${traffic.length} interfaces up.`,
      state: "down",
    });
  }

  for (const message of active) {
    if (!message) continue;
    rows.push({
      title: message,
      state: /fail|down|error|lost|unavailable|critical/i.test(message)
        ? "down"
        : "degraded",
    });
  }

  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = row.title.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export default function Dashboard() {
  const live = useLive();
  const d = live.data;
  const pending = usePendingStore((state) => state.tokens.length);
  const inbox = useInbox();
  const [nowMs, tick] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const stale =
    live.isError || (!!d && nowMs / 1000 - d.sampled_at > 20);
  const stateLabel = stale
    ? d
      ? "Stale"
      : "Offline"
    : d
      ? "Connected"
      : "Connecting";
  const alerts = buildAlerts(
    d,
    stale,
    live.isError,
    inbox.data?.active ?? [],
    inbox.data?.limits,
    nowMs,
  );

  function openPending() {
    window.dispatchEvent(new Event("vyos:open-pending"));
    requestAnimationFrame(() => {
      const tray = document.querySelector<HTMLElement>(
        '[aria-label="Pending configuration"]',
      );
      tray?.scrollIntoView({ block: "nearest" });
      tray?.focus();
    });
  }

  return (
    <div className="page-shell">
      <PageHeader
        title={
          <span className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span className="break-words">
              Manage {d?.hostname || "router"}
            </span>
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold",
                stale
                  ? "border-warning/40 bg-warning/10 text-warning"
                  : d
                    ? "border-success/35 bg-success/5 text-success"
                    : "border-border bg-muted text-muted-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "state-mark",
                  stale || !d ? "state-off" : "state-live",
                )}
              />
              {stateLabel}
            </span>
          </span>
        }
        description={
          d
            ? `${d.version} · ${d.uptime} · ${pending} pending ${pending === 1 ? "change" : "changes"}`
            : live.isError
              ? "Router telemetry is unavailable."
              : "Waiting for router telemetry."
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/diagnostics">
                <Radio size={13} aria-hidden />
                Run diagnostics
              </Link>
            </Button>
            {pending > 0 ? (
              <Button size="sm" onClick={openPending}>
                Review {pending} staged{" "}
                {pending === 1 ? "change" : "changes"}
              </Button>
            ) : (
              <Button asChild variant="outline" size="sm">
                <Link to="/system">Router settings</Link>
              </Button>
            )}
          </>
        }
      />

      {live.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-[0.8125rem] text-warning"
        >
          <span>
            {d
              ? "Router readings are stale. Showing the last successful sample."
              : "Router readings are unavailable."}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => live.refetch()}
          >
            <RefreshCw size={13} aria-hidden />
            Retry
          </Button>
        </div>
      )}

      <ManagementPorts
        data={d}
        stale={stale}
        limits={inbox.data?.limits}
      />

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(310px,1fr)]">
        <LinkStatus
          data={d}
          isLoading={live.isLoading}
          isError={live.isError}
          nowMs={nowMs}
        />
        <aside
          className="grid min-w-0 content-start gap-4"
          aria-label="Review and alerts"
        >
          <StagedChangesPanel />
          <AlertsPanel
            alerts={alerts}
            loading={inbox.isLoading}
            unavailable={inbox.isError}
          />
        </aside>
      </div>

      <DailyHealth
        data={d}
        stale={stale}
        nowMs={nowMs}
        alerts={alerts}
        alertHistoryUnavailable={inbox.isError}
      />
    </div>
  );
}
