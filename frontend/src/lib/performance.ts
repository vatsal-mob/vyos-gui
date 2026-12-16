import type { Sample } from "../hooks/useMonitoring";

export const seriesKeys = [
  "download_mbps",
  "upload_mbps",
  "cpu_percent",
  "memory_percent",
  "latency_ms",
  "jitter_ms",
  "loss_percent",
  "connections",
  "connected_devices",
  "disk_percent",
  "temperature_c",
  "wan_available",
  "reachable",
] as const;
export type Metric = (typeof seriesKeys)[number];
export type WindowRange = [number, number];

export function selectRange(
  saved: Sample[],
  recent: Sample[],
  range: WindowRange,
  hourly: boolean,
) {
  const cutoff = saved[saved.length - 1]?.ts ?? -Infinity;
  const points = hourly
    ? saved
    : [...saved, ...recent.filter((p) => p.ts > cutoff)];
  return points.filter((p) => p.ts >= range[0] && p.ts <= range[1]);
}

export function csv(rows: Sample[]) {
  return [
    ["timestamp_utc", "observations", ...seriesKeys].join(","),
    ...rows.map((p) =>
      [
        new Date(p.ts * 1000).toISOString(),
        p.count ?? 1,
        ...seriesKeys.map((key) => p[key] ?? ""),
      ].join(","),
    ),
  ].join("\r\n");
}

export function exportRows(rows: Sample[]) {
  const url = URL.createObjectURL(new Blob([csv(rows)], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "vyos-performance.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mean(rows: Sample[], key: Metric) {
  let total = 0,
    n = 0;
  for (const row of rows) {
    const value = row[key];
    if (value == null) continue;
    const count = row.counts?.[key] ?? 1;
    total += Number(value) * count;
    n += count;
  }
  return n ? total / n : null;
}

// Reduce only adjacent readings. Preserve outages and individual missing values.
export function chartRows(rows: Sample[], hourly: boolean, keys: Metric[]) {
  const stride = Math.max(1, Math.ceil(rows.length / 800));
  const output: Sample[] = [];
  for (let i = 0; i < rows.length; ) {
    const first = rows[i];
    const gap = hourly ? 5400 : 100;
    const prev = rows[i - 1];
    if (prev && first.ts - prev.ts > gap)
      output.push({ ts: prev.ts + 1 } as Sample);
    let end = i + 1;
    while (
      end < rows.length &&
      end - i < stride &&
      rows[end].ts - rows[end - 1].ts <= gap &&
      keys.every((k) => (rows[end][k] == null) === (first[k] == null))
    )
      end++;
    if (end === i + 1) output.push(first);
    else {
      const bucket = rows.slice(i, end);
      output.push({
        ...first,
        ...Object.fromEntries(keys.map((k) => [k, mean(bucket, k)])),
      });
    }
    i = end;
  }
  return output;
}
