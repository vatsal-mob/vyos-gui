import { useQuery } from "@tanstack/react-query";
import api from "../api/client";
import { pollInterval } from "../lib/polling";

export type Device = {
  mac: string;
  active: boolean;
  reserved: boolean;
  entries: {
    name: string;
    ip: string;
    pool: string;
    expiry: string;
    kind: string;
  }[];
};
export type Sample = {
  ts: number;
  reachable?: boolean | number;
  connected_devices?: number | null;
  connections?: number | null;
  wan_available?: boolean | number | null;
  jitter_ms?: number | null;
  latency_ms?: number | null;
  loss_percent?: number | null;
  disk_percent?: number | null;
  temperature_c?: number | null;
  count?: number;
  counts?: Record<string, number>;
  cpu_percent?: number;
  memory_percent?: number;
  download_mbps?: number | null;
  upload_mbps?: number | null;
};
export type Live = Omit<Sample, "ts"> & {
  history_enabled: boolean;
  probe_enabled: boolean;
  probed_at?: number;
  cores: Record<string, number | null>;
  wireguard: Record<string, { recent: number; total: number }> | null;
  hostname: string;
  version: string;
  uptime: string;
  sampled_at: number;
  wan: string | null;
  active_leases: number | null;
  static_reservations: number | null;
  connected_devices: number | null;
  interfaces_up: number | null;
  interfaces_down: number | null;
  router_latency_ms: number | null;
  memory_used: number;
  memory_total: number;
  load_1m: number;
  load_5m: number;
  load_15m: number;
  traffic: {
    name: string;
    up: boolean;
    speed_mbps?: number | null;
    utilization?: number | null;
    errors?: number;
    drops?: number;
    rx: number | null;
    tx: number | null;
  }[];
};

function usePoll<T>(path: string, interval: number, enabled = true) {
  return useQuery<T>({
    queryKey: path.startsWith("dhcp") ? ["dhcp", "devices"] : ["metrics", path],
    queryFn: async ({ signal }) => (await api.get("/" + path, { signal })).data,
    staleTime: interval,
    enabled,
    refetchInterval: (query) =>
      pollInterval(interval, query.state.fetchFailureCount),
    retry: false,
    refetchIntervalInBackground: false,
  });
}
export const useDevices = () => usePoll<Device[]>("dhcp/devices", 30000);
export const useLive = (enabled = true) =>
  usePoll<Live>("metrics/live", 5000, enabled);
export const useHistory = (hours: number) =>
  usePoll<Sample[]>("metrics/history?hours=" + hours, 60000);

export type Notice = {
  id: number;
  category: string;
  message: string;
  ts: number;
  seen: number;
};
export type Inbox = {
  active: string[];
  events: Notice[];
  unread: number;
  limits: Record<string, number>;
};
export const useInbox = () => usePoll<Inbox>("metrics/notifications", 30000);
export const useComparison = (enabled: boolean) =>
  useQuery({
    queryKey: ["metrics", "comparison"],
    queryFn: async ({ signal }) =>
      (
        await api.get<{ current: Partial<Sample>; previous: Partial<Sample> }>(
          "/metrics/comparison",
          { signal },
        )
      ).data,
    enabled,
    refetchInterval: 60000,
    retry: false,
  });
