import { useQuery } from "@tanstack/react-query";
import api from "../api/client";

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
  cpu_percent: number;
  memory_percent: number;
  download_mbps: number | null;
  upload_mbps: number | null;
};
export type Live = Sample & {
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
    rx: number | null;
    tx: number | null;
  }[];
};

function usePoll<T>(path: string, interval: number) {
  return useQuery<T>({
    queryKey: path.startsWith("dhcp") ? ["dhcp", "devices"] : ["metrics", path],
    queryFn: async () => (await api.get("/" + path)).data,
    refetchInterval: interval,
    retry: false,
    refetchIntervalInBackground: false,
  });
}
export const useDevices = () => usePoll<Device[]>("dhcp/devices", 30000);
export const useLive = () => usePoll<Live>("metrics/live", 5000);
export const useHistory = (hours: number) =>
  usePoll<Sample[]>("metrics/history?hours=" + hours, 60000);
