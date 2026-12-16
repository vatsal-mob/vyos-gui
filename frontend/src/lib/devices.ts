import type { Device } from "../hooks/useMonitoring";
export type Profile = { alias?: string; group?: string; icon?: string };
export type Address = { ip: string; interface: string; vlan?: number | null };
export type Item = Device & {
  profile?: Profile;
  vendor?: string | null;
  observed?: boolean;
  first_seen?: number | null;
  last_seen?: number | null;
  addresses?: Address[];
};
export type Inventory = {
  items: Item[];
  enabled: boolean;
  flow_enabled: boolean;
  dhcp_available: boolean;
  scanned_at?: number;
  fresh: boolean;
};
export type History = {
  events: { ts: number; addresses: Address[] }[];
  samples: { ts: number; bytes: number }[];
};
export const nameOf = (d: Item) =>
  d.profile?.alias || d.entries.find((e) => e.name)?.name || "Unnamed device";
export const ips = (d: Item) => [
  ...new Set(
    [
      ...(d.observed ? (d.addresses ?? []) : []).map((a) => a.ip),
      ...d.entries.map((e) => e.ip),
      ...(d.addresses ?? []).map((a) => a.ip),
    ].filter(Boolean),
  ),
];
export const pools = (d: Item) => [
  ...new Set(d.entries.map((e) => e.pool).filter(Boolean)),
];
export const when = (ts?: number | null) =>
  ts ? new Date(ts * 1000).toLocaleString() : "—";
export function deviceCSV(rows: Item[], fresh: boolean, dhcp: boolean) {
  const field = (v: string) =>
    '"' +
    (/^[\s]*[=+@-]|^[\t\r\n]/.test(v) ? "'" : "") +
    v.replace(/"/g, '""') +
    '"';
  const date = (ts?: number | null) =>
    ts ? new Date(ts * 1000).toISOString() : "";
  return [
    [
      "Name",
      "MAC",
      "IPs (including last observed)",
      "Group",
      "Vendor",
      "Recently observed",
      "Active lease",
      "Reserved",
      "Pools",
      "First observed UTC",
      "Last observed UTC",
    ],
    ...rows.map((d) => [
      nameOf(d),
      d.mac,
      ips(d).join(" "),
      d.profile?.group ?? "",
      d.vendor ?? "",
      fresh ? String(!!d.observed) : "Unknown",
      dhcp ? String(d.active) : "Unknown",
      dhcp ? String(d.reserved) : "Unknown",
      pools(d).join(" "),
      date(d.first_seen),
      date(d.last_seen),
    ]),
  ]
    .map((row) => row.map(field).join(","))
    .join("\r\n");
}
export function dailyCoverage(samples: History["samples"]) {
  const days = new Map<string, { count: number; peak: number }>();
  for (const { ts, bytes } of samples) {
    const day = new Date(ts * 1000).toISOString().slice(0, 10);
    const prev = days.get(day);
    days.set(day, {
      count: (prev?.count ?? 0) + 1,
      peak: Math.max(prev?.peak ?? 0, bytes),
    });
  }
  return [...days].reverse();
}
