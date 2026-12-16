import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bookmark,
  ChevronRight,
  Download,
  RefreshCw,
  Trash2,
} from "lucide-react";
import api from "../api/client";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import DeviceDrawer, { DeviceIcon } from "../components/devices/DeviceDrawer";
import {
  deviceCSV,
  Inventory,
  ips,
  Item,
  nameOf,
  pools,
  when,
} from "../lib/devices";
import { useAuthStore } from "../store/auth";

const filters: Record<string, (d: Item) => boolean> = {
  All: () => true,
  Observed: (d) => !!d.observed,
  Active: (d) => d.active,
  Reserved: (d) => d.reserved,
  "Reservation only": (d) => d.reserved && !d.active,
};
const labels: Record<string, string> = {
  All: "All devices",
  Observed: "Observed",
  Active: "Active leases",
  Reserved: "Reserved",
  "Reservation only": "Reservation only",
};
type Saved = {
  name: string;
  filter: string;
  search: string;
  sort: string;
  reverse: boolean;
};
const control = "rounded border bg-card px-2 h-8 text-xs";
function download(csv: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "devices.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export default function Devices() {
  const inventory = useQuery({
    queryKey: ["dhcp", "inventory"],
    queryFn: async () => (await api.get<Inventory>("/dhcp/inventory")).data,
    refetchInterval: 30000,
    retry: false,
  });
  const { data, isError, isLoading } = inventory;
  const devices = data?.items ?? [];
  const [params, setParams] = useSearchParams();
  const choice = params.get("filter") || "All";
  const filter = Object.prototype.hasOwnProperty.call(filters, choice)
    ? choice
    : "All";
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("Name");
  const [reverse, setReverse] = useState(false);
  const [mac, select] = useState("");
  const selected = devices.find((d) => d.mac === mac);
  const storageKey = "device-filters-" + useAuthStore((s) => s.username);
  const [saved, save] = useState<Saved[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) ?? "[]") ?? [];
    } catch {
      return [];
    }
  });
  const [saving, toggle] = useState(false);
  const [name, rename] = useState("");
  function persist(items: Saved[]) {
    localStorage.setItem(storageKey, JSON.stringify(items));
    save(items);
  }
  const available = !!data?.dhcp_available && !isError;
  const fresh = !!data?.fresh && !isError;
  const key = (d: Item) => {
    switch (sort) {
      case "Last observed":
        return String(d.last_seen ?? 0).padStart(12, "0");
      case "Group":
        return d.profile?.group || "";
      case "MAC":
        return d.mac;
      case "Pool":
        return pools(d).join(" ");
      case "IP":
        return ips(d)[0] ?? "";
      default:
        return nameOf(d);
    }
  };
  const rows = devices
    .filter(
      (d) =>
        filters[filter](d) &&
        [
          d.mac,
          d.profile?.alias,
          d.profile?.group,
          d.vendor,
          ...ips(d),
          ...d.entries.flatMap((e) => [e.name, e.pool]),
          ...(d.addresses?.map((a) => a.interface) ?? []),
        ]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        key(a).localeCompare(key(b), undefined, { numeric: true }) *
        (reverse ? -1 : 1),
    );
  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="font-display text-xl font-semibold">Devices</h1>
        <div className="flex items-center gap-3">
          <Link className="text-xs text-primary" to="/dhcp">
            Manage DHCP →
          </Link>
          <Button
            variant="outline"
            disabled={!rows.length || isError}
            onClick={() => download(deviceCSV(rows, fresh, available))}
          >
            <Download size={14} />
            CSV
          </Button>
          <button
            aria-label="Refresh devices"
            onClick={() => inventory.refetch()}
          >
            <RefreshCw
              size={16}
              className={inventory.isFetching ? "animate-spin" : ""}
            />
          </button>
        </div>
      </header>
      <p className="text-xs text-muted-foreground">
        Observed devices appeared in the router’s reachable neighbour table. A
        lease alone does not prove connectivity.
      </p>
      {isError ? (
        <p className="text-warning text-sm" role="alert">
          Inventory unavailable · Refresh to retry. Cached records may be stale.
        </p>
      ) : (
        data && (
          <div className="text-xs flex flex-wrap gap-2">
            <span className={fresh ? "text-success" : "text-muted-foreground"}>
              {!data.enabled
                ? "Observation history disabled"
                : fresh
                  ? "● Observed at " + when(data.scanned_at)
                  : "Waiting for fresh observations"}
            </span>
            {!available && (
              <span className="text-warning">
                DHCP unavailable · Lease status unknown
              </span>
            )}
          </div>
        )
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
        {Object.keys(filters).map((f) => (
          <button
            key={f}
            className="last:col-span-2 xl:last:col-span-1 rounded-xl bg-card p-3 border text-left aria-pressed:bg-primary/10 aria-pressed:border-primary"
            aria-pressed={filter === f}
            onClick={() => setParams({ filter: f })}
          >
            <span className="text-xs">{labels[f]}</span>
            <strong className="block text-xl font-display">
              {isLoading ||
              isError ||
              (f === "Observed" ? !fresh : f !== "All" && !available)
                ? "—"
                : devices.filter(filters[f]).length}
            </strong>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          className="bg-card min-w-0 sm:flex-1"
          aria-label="Search devices"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, MAC, IP, group, vendor or pool"
        />
        <select
          className={control}
          aria-label="Sort by"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          {["Name", "IP", "MAC", "Pool", "Group", "Last observed"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button
          className={control}
          aria-label="Reverse sort"
          onClick={() => setReverse(!reverse)}
        >
          {reverse ? "↓" : "↑"}
        </button>
        <Button variant="outline" onClick={() => toggle(!saving)}>
          <Bookmark size={14} />
          Save filter
        </Button>
      </div>
      {saving && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            persist([
              ...saved.filter((s) => s.name !== name.trim()),
              { name: name.trim(), search, filter, sort, reverse },
            ]);
            rename("");
            toggle(false);
          }}
        >
          <Input
            placeholder="Filter name in this browser"
            aria-label="Filter name"
            maxLength={40}
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
          <Button disabled={!name.trim()}>Save</Button>
        </form>
      )}
      {!!saved.length && (
        <div className="flex flex-wrap gap-2">
          {saved.map((s) => (
            <div
              className="flex items-center gap-2 rounded border px-2 py-1 text-xs bg-card"
              key={s.name}
            >
              <button
                className="break-all"
                onClick={() => {
                  setParams({ filter: s.filter });
                  setSearch(s.search);
                  setSort(s.sort);
                  setReverse(s.reverse);
                }}
              >
                {s.name}
              </button>
              <button
                aria-label={"Delete filter " + s.name}
                onClick={() =>
                  persist(saved.filter((item) => item.name !== s.name))
                }
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="rounded-xl border bg-card divide-y">
        <div className="flex justify-between px-4 py-3 text-xs text-muted-foreground">
          <span>{rows.length} matching devices</span>
          <span>Select a device for details</span>
        </div>
        {rows.map((d) => (
          <button
            key={d.mac}
            onClick={() => select(d.mac)}
            className="grid text-left items-center grid-cols-[1fr_auto] lg:grid-cols-[1.5fr_1fr_1fr_1fr_auto] w-full p-4 gap-3 text-sm hover:bg-muted/50"
          >
            <div className="flex gap-3 items-center min-w-0">
              <DeviceIcon icon={d.profile?.icon} />
              <div className="min-w-0">
                <div className="font-medium truncate">{nameOf(d)}</div>
                <div className="font-mono text-xs text-muted-foreground">
                  {d.mac}
                </div>
                <div className="text-xs truncate text-muted-foreground">
                  {[d.profile?.group, d.vendor].filter(Boolean).join(" · ")}
                </div>
              </div>
            </div>
            <div className="text-xs min-w-0 break-words">
              <div className="font-mono">
                {ips(d)[0] || "—"}{" "}
                {ips(d).length > 1 && "+" + (ips(d).length - 1)}
              </div>
              <span className="text-muted-foreground">
                {pools(d).join(", ")}
              </span>
            </div>
            <div className="text-xs">
              <span
                className={
                  fresh && d.observed ? "text-success" : "text-muted-foreground"
                }
              >
                {fresh && d.observed ? "● Observed" : "Connectivity unknown"}
              </span>
              <div className="mt-1">
                {available
                  ? [d.active && "Active lease", d.reserved && "Reserved"]
                      .filter(Boolean)
                      .join(" · ") || "No DHCP record"
                  : "DHCP unknown"}
              </div>
            </div>
            <div className="text-xs text-muted-foreground">
              Last observed<div>{when(d.last_seen)}</div>
            </div>
            <ChevronRight
              className="hidden lg:block text-muted-foreground"
              size={16}
            />
          </button>
        ))}
        {!rows.length && (
          <p className="p-6 text-sm">
            {isLoading
              ? "Loading devices…"
              : isError
                ? "No inventory data"
                : filter === "Observed" && !fresh
                  ? "Observations unavailable"
                  : filter !== "All" && filter !== "Observed" && !available
                    ? "DHCP unavailable"
                    : "No matching devices"}
          </p>
        )}
      </div>
      {selected && (
        <DeviceDrawer
          key={selected.mac}
          d={selected}
          close={() => select("")}
          flow={!!data?.flow_enabled}
          canStage={available}
        />
      )}
    </div>
  );
}
