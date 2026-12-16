import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowUpRight,
  MonitorSmartphone,
  Network,
  Download,
  ZoomIn,
  Router,
} from "lucide-react";
import {
  useLive,
  useHistory,
  useComparison,
  useInbox,
  type Sample,
  type Live,
} from "../hooks/useMonitoring";
import { usePendingStore } from "../store/pending";
import TopTalkers from "../components/dashboard/TopTalkers";
import FirewallFeed from "../components/dashboard/FirewallFeed";
import { Timeline } from "../components/dashboard/Timeline";
import { Events } from "../components/dashboard/Notifications";
import Widgets from "../components/dashboard/Widgets";
import {
  mean,
  selectRange,
  exportRows,
  type WindowRange,
} from "../lib/performance";

const muted = "text-xs text-muted-foreground";
const button =
  "rounded-md px-2.5 py-2 text-xs hover:bg-muted disabled:opacity-50 inline-flex items-center gap-1";
const fmt = (v?: number | null, suffix = "", digits = 1) =>
  v == null ? "—" : v.toFixed(digits) + suffix;
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="h-full rounded-xl border bg-card p-4 text-sm">
      <h3 className="font-display font-semibold mb-3">{title}</h3>
      {children}
    </section>
  );
}
function Reading({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-2 py-1.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono text-right">{value}</span>
    </div>
  );
}

function System({ data: d }: { data?: Live }) {
  return (
    <Panel title="System health">
      {Object.entries({
        CPU: d?.cpu_percent,
        Memory: d?.memory_percent,
        "Root disk": d?.disk_percent,
      }).map(([label, v]) => (
        <div key={label} className="mb-2">
          <Reading label={label} value={fmt(v, "%")} />
          <div className="h-1 rounded bg-muted overflow-hidden">
            <div
              className="h-full bg-primary"
              style={{ width: (v ?? 0) + "%" }}
            />
          </div>
        </div>
      ))}
      <Reading label="Temperature" value={fmt(d?.temperature_c, " °C")} />
      <Reading
        label="Memory (GiB)"
        value={
          d
            ? fmt(d.memory_used / 2 ** 30) +
              " / " +
              fmt(d.memory_total / 2 ** 30)
            : "—"
        }
      />
      <Reading
        label="Load · 1 / 5 / 15 min"
        value={[d?.load_1m, d?.load_5m, d?.load_15m]
          .map((n) => fmt(n, "", 2))
          .join(" / ")}
      />
      <div className="flex gap-2 flex-wrap mt-2">
        {Object.entries(d?.cores ?? {}).map(([name, v]) => (
          <span
            key={name}
            className="rounded bg-muted px-2 py-1 text-xs font-mono"
          >
            {name} {fmt(v, "%")}
          </span>
        ))}
      </div>
    </Panel>
  );
}
function Interfaces({ data: d }: { data?: Live }) {
  return (
    <Panel title="Interfaces">
      <p className={muted}>
        {d?.interfaces_up ?? "—"} up · {d?.interfaces_down ?? "—"} down · Rates
        in Mbps · Errors and drops are cumulative
      </p>
      {d?.traffic?.map((t) => (
        <div
          key={t.name}
          className="border-t mt-3 pt-3 grid grid-cols-2 sm:grid-cols-4 items-center gap-2 text-xs font-mono"
        >
          <div className="break-all">
            <span className={t.up ? "text-success" : "text-warning"}>
              {t.up ? "● Up" : "○ Down"}
            </span>{" "}
            {t.name} {t.name === d.wan && "· WAN"}
          </div>
          <div>
            ↓ {fmt(t.rx, "", 2)} ↑ {fmt(t.tx, "", 2)}
          </div>
          <div>
            {fmt(t.utilization, "%")} of {fmt(t.speed_mbps, " Mbps", 0)}
          </div>
          <div>
            {t.errors ?? "—"} errors · {t.drops ?? "—"} drops
          </div>
        </div>
      ))}
      <div className="mt-4 border-t pt-3">
        WireGuard · Handshakes in the last 3 minutes
        {Object.entries(d?.wireguard ?? {}).map(([name, p]) => (
          <Reading
            key={name}
            label={name}
            value={p.recent + " / " + p.total + " peers"}
          />
        ))}
        {!Object.keys(d?.wireguard ?? {}).length && (
          <p className={muted}>{d?.wireguard ? "No peers" : "Unavailable"}</p>
        )}
      </div>
    </Panel>
  );
}

const periods = [1, 6, 24, 168, 720];
function Performance({ data: d }: { data?: Live }) {
  const [hours, setHours] = useState(1);
  const [zoom, setZoom] = useState<WindowRange | null>(null);
  const [cursor, point] = useState<number | null>(null);
  const [recent, setRecent] = useState<Sample[]>([]);
  const history = useHistory(hours);
  const hourly = hours === 720;
  const comparison = useComparison(hourly);
  useEffect(() => {
    if (!d) return;
    setRecent((rows) => [
      ...rows.filter((p) => p.ts < d.sampled_at).slice(-119),
      { ...d, ts: d.sampled_at },
    ]);
  }, [d]);
  const now = Date.now() / 1000;
  const end = hourly
    ? Math.floor(now / 3600) * 3600
    : Math.max(now, d?.sampled_at ?? 0);
  const range: WindowRange = zoom ?? [end - hours * 3600, end];
  const rows = selectRange(history.data ?? [], recent, range, hourly);
  const shared = { rows, range, hourly, cursor, point, zoom: setZoom };
  const availability = mean(
    history.data?.length
      ? history.data.filter((p) => p.ts >= range[0] && p.ts <= range[1])
      : rows,
    "wan_available",
  );
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display font-semibold mr-auto">Performance</h2>
        <div className="flex bg-muted p-1 rounded-lg">
          {periods.map((h, i) => (
            <button
              key={h}
              className={
                button + (h === hours ? " bg-card shadow-sm text-primary" : "")
              }
              aria-pressed={h === hours}
              onClick={() => {
                setHours(h);
                setZoom(null);
              }}
            >
              {["1h", "6h", "24h", "7d", "30d"][i]}
            </button>
          ))}
        </div>
        <button
          className={button}
          disabled={range[1] - range[0] < (hourly ? 14400 : 120)}
          onClick={() => setZoom([(range[0] + range[1]) / 2, range[1]])}
        >
          <ZoomIn size={15} />
          Zoom in
        </button>
        {zoom && (
          <button className={button} onClick={() => setZoom(null)}>
            Reset zoom
          </button>
        )}
        <button
          className={button}
          disabled={!rows.length}
          onClick={() => exportRows(rows)}
        >
          <Download size={15} />
          CSV
        </button>
      </div>
      <div className={muted}>
        {history.isError
          ? "History unavailable. "
          : history.isLoading
            ? "Loading history… "
            : d && !d.history_enabled
              ? "History disabled · Session readings only. "
              : ""}
        {hourly
          ? "Completed hourly averages"
          : "Drag across either chart to zoom"}{" "}
        · {rows.length.toLocaleString()} points
      </div>
      {hourly && (
        <Panel title="30-day averages · Current / previous period">
          {comparison.data ? (
            <div className="grid sm:grid-cols-3 gap-4">
              {(
                [
                  "download_mbps",
                  "upload_mbps",
                  "cpu_percent",
                  "memory_percent",
                  "connections",
                  "count",
                ] as const
              ).map((k, i) => (
                <div key={k}>
                  <div className={muted}>
                    {
                      [
                        "Download (Mbps)",
                        "Upload (Mbps)",
                        "CPU (%)",
                        "Memory (%)",
                        "Connections",
                        "Samples",
                      ][i]
                    }
                  </div>
                  {[comparison.data.current, comparison.data.previous]
                    .map((p) => fmt(p[k], "", i >= 4 ? 0 : 2))
                    .join(" / ")}
                </div>
              ))}
            </div>
          ) : comparison.isError ? (
            "Comparison unavailable"
          ) : (
            "Loading…"
          )}
        </Panel>
      )}
      <div className="grid xl:grid-cols-2 gap-4">
        <Timeline
          {...shared}
          title="WAN traffic"
          unit="Mbps"
          traces={[
            { key: "download_mbps", label: "Download", color: "#0ea5e9" },
            { key: "upload_mbps", label: "Upload", color: "#9064ee" },
          ]}
        />
        <Timeline
          {...shared}
          title="System utilization"
          fixed={100}
          unit="%"
          traces={[
            { key: "cpu_percent", label: "CPU", color: "#14b8a6" },
            { key: "memory_percent", label: "Memory", color: "#f59e0b" },
          ]}
        />
      </div>
      <Widgets
        items={{
          "Internet health": (
            <Panel title="Internet health">
              <p className={muted}>
                {!d
                  ? "Waiting for router"
                  : !d.probe_enabled
                    ? "WAN probe not configured"
                    : d.wan_available == null
                      ? "Probe unavailable"
                      : d.wan_available
                        ? "Probe responding"
                        : "Probe failed"}
                {d?.probed_at &&
                  " · " + new Date(d.probed_at * 1000).toLocaleTimeString()}
              </p>
              <Reading
                label="Availability · selected range"
                value={
                  availability == null ? "—" : fmt(availability * 100, "%")
                }
              />
              <Reading label="Latency" value={fmt(d?.latency_ms, " ms")} />
              <Reading label="Jitter" value={fmt(d?.jitter_ms, " ms")} />
              <Reading label="Packet loss" value={fmt(d?.loss_percent, "%")} />
              <Reading
                label="Router SSH response"
                value={fmt(d?.router_latency_ms, " ms")}
              />
            </Panel>
          ),
          "System health": <System data={d} />,
          "Top consumers": <TopTalkers />,
          Alerts: <Alerts enabled={d?.history_enabled} />,
          Interfaces: <Interfaces data={d} />,
          "Recent events": <RecentEvents />,
          Firewall: <FirewallFeed />,
        }}
      />
    </>
  );
}
function Alerts({ enabled }: { enabled?: boolean }) {
  const inbox = useInbox();
  return (
    <Panel title="Active alerts">
      {enabled === false && (
        <p className={muted}>
          Monitoring disabled · Showing last recorded state
        </p>
      )}
      {inbox.data?.active.map((m) => (
        <p className="py-2 text-warning" key={m}>
          {m}
        </p>
      ))}
      {!inbox.data?.active.length &&
        (inbox.isError
          ? "Alerts unavailable"
          : inbox.data
            ? "No active alerts"
            : "Loading…")}
    </Panel>
  );
}
function RecentEvents() {
  const inbox = useInbox();
  return (
    <Panel title="Recent events">
      {inbox.data ? (
        <Events rows={inbox.data.events.slice(0, 5)} />
      ) : inbox.isError ? (
        "Events unavailable"
      ) : (
        "Loading…"
      )}
    </Panel>
  );
}
export default function Dashboard() {
  const live = useLive();
  const d = live.data;
  const pending = usePendingStore((s) => s.tokens.length);
  const inbox = useInbox();
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  const stale = live.isError || (!!d && now / 1000 - d.sampled_at > 20);
  const issues = [
    stale ? "Router readings unavailable" : null,
    d && !d.wan ? "WAN interface unknown" : null,
    d?.wan_available === false ? "WAN probe failed" : null,
    ...(inbox.data?.active ?? []),
  ].filter(Boolean);
  const cards = [
    {
      name: "WAN download",
      icon: ArrowDownLeft,
      value: fmt(d?.download_mbps, "", 2),
      color: "text-sky-500",
      detail: d?.wan ?? "WAN",
    },
    {
      name: "WAN upload",
      icon: ArrowUpRight,
      value: fmt(d?.upload_mbps, "", 2),
      color: "text-violet-500",
      detail: d?.wan ?? "WAN",
    },
    {
      name: "DHCP devices",
      icon: MonitorSmartphone,
      value: d?.connected_devices ?? "—",
      color: "text-teal-500",
      detail: (
        <>
          <Link to="/devices?filter=Active">
            {d?.active_leases ?? "—"} active
          </Link>{" "}
          ·{" "}
          <Link to="/devices?filter=Reserved">
            {d?.static_reservations ?? "—"} reserved
          </Link>
        </>
      ),
      path: "/devices",
    },
    {
      name: "Connections",
      icon: Network,
      value: d?.connections?.toLocaleString() ?? "—",
      color: "text-amber-500",
      detail: "Tracked sessions",
      path: "/connections",
    },
  ];
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap gap-3 items-center justify-between">
        <div>
          <h1 className="flex gap-2 items-center text-xl font-display font-semibold break-all">
            <Router className="text-primary shrink-0" />
            {d?.hostname || "Dashboard"}
            <span
              className={
                "shrink-0 text-xs px-2 py-1 rounded-full " +
                (stale ? "bg-warning/10 text-warning" : "bg-muted text-primary")
              }
            >
              {stale
                ? d
                  ? "Stale"
                  : "Offline"
                : d
                  ? "Connected"
                  : "Connecting"}
            </span>
          </h1>
          <p className={muted + " mt-1"}>
            {d?.version} {d && " · " + d.uptime + " · "}
            {pending} pending changes
          </p>
        </div>
        <div className={muted}>
          Last successful update ·{" "}
          {d ? new Date(d.sampled_at * 1000).toLocaleString() : "—"}
          {stale && (
            <button
              className={button + " text-primary"}
              onClick={() => live.refetch()}
            >
              Retry
            </button>
          )}
        </div>
      </header>
      {issues.length > 0 && (
        <div
          role="alert"
          className="rounded-lg bg-warning/10 text-warning p-3 text-sm"
        >
          {Array.from(new Set(issues)).join(" · ")}
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <section
            className="border bg-card rounded-xl p-3 sm:p-4 min-w-0"
            key={c.name}
          >
            <div className="flex gap-1.5 items-center text-xs sm:text-sm">
              <c.icon size={17} className={c.color} />
              {c.path ? <Link to={c.path}>{c.name}</Link> : c.name}
            </div>
            <div className="font-display font-semibold text-xl sm:text-2xl my-2 tabular-nums break-all">
              {c.value} {!c.path && <span className={muted}>Mbps</span>}
            </div>
            <div className={muted}>{c.detail}</div>
          </section>
        ))}
      </div>
      <Performance data={d} />
    </div>
  );
}
