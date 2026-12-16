import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useThemeStore } from "../store/theme";
import Chart from "react-apexcharts";
import {
  Activity,
  Cpu,
  MemoryStick,
  Network,
  MonitorSmartphone,
} from "lucide-react";
import { useLive, useHistory, Sample } from "../hooks/useMonitoring";
import TopTalkers from "../components/dashboard/TopTalkers";
import FirewallFeed from "../components/dashboard/FirewallFeed";

const panel = "bg-card rounded-lg border border-border p-4 min-w-0";
const muted = "text-xs text-muted-foreground";
const rate = (n: number | null) => (n == null ? "—" : n.toFixed(2));
function Trend({
  samples,
  traffic = false,
  stride,
}: {
  samples: Sample[];
  traffic?: boolean;
  stride: number;
}) {
  const mode = useThemeStore((s) => s.theme);
  const keys = traffic
    ? (["download_mbps", "upload_mbps"] as const)
    : (["cpu_percent", "memory_percent"] as const);
  const names = traffic ? ["Download", "Upload"] : ["CPU", "Memory"];
  const series = keys.map((key, i) => ({
    name: names[i],
    data: samples.flatMap((s, j) => {
      const p = { x: s.ts * 1000, y: s[key] ?? null };
      return j && s.ts - samples[j - 1].ts > stride * 60 + 35
        ? [{ x: p.x - 60000, y: null }, p]
        : [p];
    }),
  }));
  if (!series.some((s) => s.data.some((p) => p.y != null)))
    return (
      <div className="h-44 grid place-items-center text-sm text-muted-foreground">
        Waiting for samples
      </div>
    );
  return (
    <Chart
      type="area"
      height={200}
      series={series}
      options={{
        chart: {
          toolbar: { show: false },
          animations: { enabled: false },
          zoom: { enabled: false },
          foreColor: mode === "dark" ? "#bdc9da" : "#475569",
          background: "transparent",
        },
        theme: { mode },
        colors: ["#0ea5e9", "#f59e0b"],
        dataLabels: { enabled: false },
        stroke: { width: 2, curve: "straight" },
        markers: { size: samples.length < 5 ? 3 : 0 },
        fill: {
          type: "gradient",
          gradient: { opacityFrom: 0.35, opacityTo: 0.03 },
        },
        grid: { borderColor: "rgba(130,150,180,0.15)" },
        xaxis: { type: "datetime", labels: { datetimeUTC: false } },
        yaxis: {
          min: 0,
          max: traffic ? undefined : 100,
          labels: {
            formatter: (v) => v.toFixed(traffic ? 2 : 0) + (traffic ? "" : "%"),
          },
        },
        tooltip: { x: { format: "dd MMM HH:mm:ss" } },
        legend: { position: "top", horizontalAlign: "left" },
      }}
    />
  );
}

export default function Dashboard() {
  const live = useLive();
  const [hours, setHours] = useState(1);
  const history = useHistory(hours);
  const [offline, setOffline] = useState(false);
  const [recent, setRecent] = useState<Sample[]>([]);
  const d = live.data;
  useEffect(() => {
    if (live.isError) setOffline(true);
    else if (offline) {
      const timer = setTimeout(() => setOffline(false), 7000);
      return () => clearTimeout(timer);
    }
  }, [live.isError, offline]);
  useEffect(() => {
    if (d)
      setRecent((prev) =>
        prev[prev.length - 1]?.ts === d.sampled_at
          ? prev
          : [...prev.slice(-59), { ...d, ts: d.sampled_at }],
      );
  }, [d]);
  if (!d)
    return (
      <div className={panel}>
        {live.isLoading ? (
          "Reading router statistics…"
        ) : (
          <button onClick={() => live.refetch()}>
            Router statistics unavailable · Retry
          </button>
        )}
      </div>
    );
  const last = new Date(d.sampled_at * 1000).toLocaleTimeString();
  const cards = [
    {
      name: "CPU usage",
      value: d.cpu_percent + "%",
      info: "1 min load · " + d.load_1m,
      icon: Cpu,
      percent: d.cpu_percent,
    },
    {
      name: "Memory",
      value: d.memory_percent + "%",
      info:
        (d.memory_used / 2 ** 30).toFixed(1) +
        " / " +
        (d.memory_total / 2 ** 30).toFixed(1) +
        " GiB",
      icon: MemoryStick,
      percent: d.memory_percent,
    },
    {
      name: "DHCP devices",
      value: d.connected_devices ?? "—",
      info:
        (d.active_leases ?? "—") +
        " active · " +
        (d.static_reservations ?? "—") +
        " reserved",
      icon: MonitorSmartphone,
      path: "/devices",
    },
    {
      name: "Interfaces",
      value: (d.interfaces_up ?? "—") + " up",
      info: (d.interfaces_down ?? "—") + " down",
      icon: Network,
      path: "/interfaces",
    },
  ];
  const saved = (history.data ?? []).filter(
    (p) => p.ts < (recent[0]?.ts ?? Infinity),
  );
  // Bound the number of SVG points while retaining outage markers.
  const stride = Math.max(1, Math.ceil(saved.length / 900));
  const samples = [
    ...saved.filter(
      (p, i) =>
        i % stride === 0 ||
        (p.cpu_percent == null && saved[i - 1]?.cpu_percent != null),
    ),
    ...recent,
  ];
  return (
    <div className="space-y-4 max-w-[1600px] mx-auto">
      <div className="flex justify-between items-center gap-2">
        <div>
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <Activity className="text-primary" size={20} />
            {d.hostname}
          </h1>
          <p className={muted + " mt-1"}>
            {d.version} · {d.uptime}
          </p>
        </div>
        <div className="flex gap-2 items-center sm:block text-right">
          <p className={live.isError ? "text-warning" : "text-success"}>
            {live.isError
              ? "Stale · retrying"
              : offline
                ? "Reconnected"
                : "Live"}
          </p>
          <p className={muted}>Updated {last}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {cards.map((c) => {
          const content = (
            <>
              <div className="flex gap-2 items-center text-sm">
                <c.icon size={16} className="text-primary" />
                {c.name}
              </div>
              <div className="font-semibold text-2xl my-2 tabular-nums">
                {c.value}
              </div>
              <div className={muted}>{c.info}</div>
              {c.percent != null && (
                <div className="bg-muted rounded h-1 mt-3">
                  <div
                    className={
                      "h-full rounded " +
                      (c.percent > 80 ? "bg-warning" : "bg-primary")
                    }
                    style={{ width: c.percent + "%" }}
                  />
                </div>
              )}
            </>
          );
          return c.path ? (
            <Link
              key={c.name}
              className={panel + " hover:border-primary"}
              to={c.path}
            >
              {content}
            </Link>
          ) : (
            <div key={c.name} className={panel}>
              {content}
            </div>
          );
        })}
      </div>
      <div className="flex justify-between items-center">
        <h2 className="font-semibold">Performance</h2>
        <div className="flex text-xs">
          {[1, 6, 24, 168].map((h) => (
            <button
              key={h}
              aria-pressed={h === hours}
              className={
                "rounded px-3 py-1.5 " +
                (h === hours
                  ? "text-primary bg-primary/10"
                  : "text-muted-foreground")
              }
              onClick={() => setHours(h)}
            >
              {h === 168 ? "7d" : h + "h"}
            </button>
          ))}
        </div>
      </div>
      {history.isError && (
        <p className="text-warning text-sm">
          History unavailable · showing recent samples
        </p>
      )}
      <div className="grid xl:grid-cols-2 gap-4">
        <div className={panel}>
          <h3 className="font-medium">WAN · {d.wan ?? "No default route"}</h3>
          <p className="text-sm my-1">
            <span className="text-primary">↓ {rate(d.download_mbps)}</span>　
            <span className="text-warning">↑ {rate(d.upload_mbps)}</span> Mbps
          </p>
          <Trend stride={stride} samples={samples} traffic />
        </div>
        <div className={panel}>
          <h3 className="font-medium">System utilization</h3>
          <p className="text-sm my-1 text-muted-foreground">
            Load averages · {d.load_1m} / {d.load_5m} / {d.load_15m}
          </p>
          <Trend stride={stride} samples={samples} />
        </div>
      </div>
      <section className={panel}>
        <div className="flex justify-between items-center">
          <h2 className="font-medium">Interface traffic</h2>
          <span className={muted}>Mbps</span>
        </div>
        {d.traffic.map((t) => (
          <Link
            className="grid grid-cols-3 py-2 border-t mt-2 text-sm tabular-nums hover:bg-muted"
            key={t.name}
            to={"/interfaces/" + encodeURIComponent(t.name)}
          >
            <span className="break-all">
              <span className={t.up ? "text-success" : "text-destructive"}>
                {t.up ? "●" : "○"}
              </span>{" "}
              {t.name}
            </span>
            <span className="text-primary text-right">↓ {rate(t.rx)}</span>
            <span className="text-warning text-right">↑ {rate(t.tx)}</span>
          </Link>
        ))}
      </section>
      <div className="grid lg:grid-cols-2 gap-4">
        <TopTalkers />
        <section className={panel}>
          <h2 className="font-medium mb-2">Network health</h2>
          {Object.entries({
            "Last successful sample": last,
            "SSH response":
              d.router_latency_ms == null ? "—" : d.router_latency_ms + " ms",
            "Traffic source": d.wan ?? "Unavailable",
          }).map(([k, v]) => (
            <div key={k} className="flex justify-between py-3 text-sm border-b">
              <span className="text-muted-foreground">{k}</span>
              {v}
            </div>
          ))}
          <div className="flex gap-4 text-sm text-primary mt-4">
            <Link to="/devices?filter=Active">Active leases →</Link>
            <Link to="/devices?filter=Reserved">Reservations →</Link>
          </div>
        </section>
      </div>
      <FirewallFeed />
    </div>
  );
}
