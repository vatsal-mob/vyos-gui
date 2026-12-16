export function simulation() {
  let unread = 1;
  let limits = {
    cpu_percent: 90,
    memory_percent: 90,
    temperature_c: 85,
    disk_percent: 90,
    loss_percent: 5,
    jitter_ms: 40,
    latency_ms: 150,
  };
  const created = Math.floor(Date.now() / 1000);
  return (url: URL, body?: typeof limits) => {
    const now = Math.floor(Date.now() / 1000);
    const point = (ts: number, i: number) => ({
      ts,
      reachable: true,
      cpu_percent: 31 + 10 * Math.sin(i * 1.5),
      memory_percent: 52 + 3 * Math.sin(i / 5),
      download_mbps: 135 + 45 * Math.cos(i / 5) + 32 * Math.sin(i * 1.7),
      upload_mbps: 25 + 14 * Math.sin(i / 2),
      wan_available: true,
      latency_ms: 18,
      jitter_ms: 2,
      loss_percent: 0,
      connections: 1284,
    });
    switch (url.pathname) {
      case "/api/metrics/live":
        return {
          ...point(now, 60),
          hostname: "edge-lab",
          version: "VyOS 1.5",
          uptime: "up 12 days",
          sampled_at: now,
          wan: "eth0",
          history_enabled: true,
          probe_enabled: true,
          probed_at: now,
          connected_devices: 42,
          active_leases: 38,
          static_reservations: 12,
          router_latency_ms: 4,
          memory_total: 8 * 2 ** 30,
          memory_used: 4.2 * 2 ** 30,
          load_1m: 0.7,
          load_5m: 0.61,
          load_15m: 0.42,
          temperature_c: 51,
          disk_percent: 26,
          cores: { cpu0: 25, cpu1: 32 },
          wireguard: { wg0: { recent: 2, total: 3 } },
          interfaces_up: 2,
          interfaces_down: 1,
          traffic: ["eth0", "eth1", "eth2"].map((name, i) => ({
            name,
            up: i < 2,
            speed_mbps: 1000,
            rx: i === 2 ? 0 : 136,
            tx: i === 2 ? 0 : 31,
            utilization: i === 2 ? 0 : 13.6,
            errors: 0,
            drops: i,
          })),
        };
      case "/api/metrics/history": {
        const h = Number(url.searchParams.get("hours"));
        const step = h === 720 ? 3600 : 60;
        return Array.from({ length: (h * 3600) / step }, (_, i) =>
          point(now - (now % step) - h * 3600 + i * step, i),
        );
      }
      case "/api/metrics/comparison":
        return {
          current: { ...point(now, 1), count: 41200 },
          previous: { ...point(now, 2), count: 42000 },
        };
      case "/api/metrics/thresholds":
      case "/api/metrics/notifications/read":
      case "/api/metrics/notifications":
        if (body) limits = body;
        if (url.pathname.endsWith("/read")) unread = 0;
        return {
          unread,
          limits,
          active: [],
          events: [
            {
              id: 2,
              message: "eth1 · up",
              ts: created - 90,
              category: "interface",
              seen: 1 - unread,
            },
            {
              id: 1,
              message: "Snapshot #12 · saved",
              ts: created - 540,
              category: "configuration",
              seen: 1,
            },
          ],
        };
      case "/api/system/reachable":
        return { reachable: true };
      case "/api/dhcp/devices":
        return [];
      case "/api/diag/top-talkers":
        return {
          by_bytes: [{ ip: "192.0.2.39", connections: 12, bytes: 12900000 }],
          talkers: [
            { ip: "192.0.2.8", connections: 168, bytes: 9200000 },
            { ip: "192.0.2.37", connections: 91, bytes: 8350000 },
          ],
        };
      case "/api/system/firewall-log":
        return { lines: [] };
      case "/api/vyos/confirmation":
        return { state: "idle" };
    }
  };
}
