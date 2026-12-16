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
import PageHeader from "../components/shared/PageHeader";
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
import { cn } from "../lib/utils";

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
    <div className="page-shell">
      <PageHeader
        title="Devices"
        description="Observed devices appeared in the router’s reachable neighbour table. A lease alone does not prove connectivity."
        actions={
          <>
            <Link className="text-link" to="/dhcp">
              Manage DHCP
            </Link>
            <Button
              variant="outline"
              size="sm"
              disabled={!rows.length || isError}
              onClick={() => download(deviceCSV(rows, fresh, available))}
            >
              <Download size={14} aria-hidden /> CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-label="Refresh devices"
              onClick={() => inventory.refetch()}
            >
              <RefreshCw
                size={14}
                aria-hidden
                className={inventory.isFetching ? "animate-spin" : ""}
              />
            </Button>
          </>
        }
      />

      {isError && (
        <div role="alert" className="notice notice-warn">
          Inventory unavailable · Refresh to retry. Cached records may be stale.
        </div>
      )}

      <section className="panel" aria-label="Device filters">
        <div className="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-3 xl:grid-cols-5">
          {Object.keys(filters).map((f) => {
            const active = filter === f;
            const unavailable =
              isLoading || isError || (f === "Observed" ? !fresh : f !== "All" && !available);
            return (
              <button
                key={f}
                className={cn(
                  "last:col-span-2 min-w-0 p-3 text-left transition-colors xl:last:col-span-1",
                  active
                    ? "bg-secondary"
                    : "bg-card hover:bg-accent/60",
                )}
                aria-pressed={active}
                onClick={() => setParams({ filter: f })}
              >
                <span className="flex items-center gap-1.5 text-[0.6875rem] font-semibold text-muted-foreground">
                  <span
                    aria-hidden
                    className={cn(
                      "state-mark",
                      active ? "state-live" : "state-off",
                    )}
                  />
                  {labels[f]}
                </span>
                <strong
                  className={cn(
                    "mt-1.5 block font-mono text-[1.35rem] font-semibold leading-none",
                    active ? "text-primary" : "text-foreground",
                  )}
                >
                  {unavailable ? "—" : devices.filter(filters[f]).length}
                </strong>
              </button>
            );
          })}
        </div>

        <div className="space-y-3 p-3 sm:p-4">
          {data && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] text-muted-foreground">
              <span className="state-label">
                <span
                  aria-hidden
                  className={cn(
                    "state-mark",
                    fresh && data.enabled ? "state-live" : "state-off",
                  )}
                />
                {!data.enabled
                  ? "Observation history disabled"
                  : fresh
                    ? "Observed at " + when(data.scanned_at)
                    : "Waiting for fresh observations"}
              </span>
              {!available && (
                <span className="text-warning">
                  DHCP unavailable · Lease status unknown
                </span>
              )}
            </div>
          )}

          <div className="toolbar">
            <Input
              className="min-w-0 flex-1 basis-[220px] bg-card"
              aria-label="Search devices"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, MAC, IP, group, vendor or pool"
            />
            <select
              aria-label="Sort by"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              {["Name", "IP", "MAC", "Pool", "Group", "Last observed"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <Button
              variant="outline"
              size="sm"
              aria-label="Reverse sort"
              onClick={() => setReverse(!reverse)}
            >
              {reverse ? "↓" : "↑"}
            </Button>
            <Button variant="outline" size="sm" onClick={() => toggle(!saving)}>
              <Bookmark size={14} aria-hidden />
              Save filter
            </Button>
          </div>

          {saving && (
            <form
              className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row"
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
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              {saved.map((s) => (
                <div
                  className="flex items-center gap-2 rounded border border-border bg-card px-2 py-1 text-xs"
                  key={s.name}
                >
                  <button
                    className="break-all font-medium hover:text-primary"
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
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() =>
                      persist(saved.filter((item) => item.name !== s.name))
                    }
                  >
                    <Trash2 size={13} aria-hidden />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header flex-wrap gap-x-4 gap-y-1">
          <h2 className="panel-title">Device inventory</h2>
          <span className="panel-meta">
            {rows.length} matching devices · Select a device for details
          </span>
        </div>
        <div className="divide-y divide-border">
          {rows.map((d) => {
            const observed = fresh && !!d.observed;
            const deviceIps = ips(d);
            return (
              <button
                key={d.mac}
                onClick={() => select(d.mac)}
                className="grid w-full min-w-0 grid-cols-1 items-center gap-2 px-3 py-3 text-left text-sm transition-colors hover:bg-accent/50 sm:grid-cols-2 sm:px-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] lg:gap-3"
              >
                <div className="flex min-w-0 items-center gap-3 sm:col-span-2 lg:col-span-1">
                  <DeviceIcon icon={d.profile?.icon} />
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{nameOf(d)}</div>
                    <div className="truncate font-mono text-[0.6875rem] text-muted-foreground">
                      {d.mac}
                    </div>
                    {(d.profile?.group || d.vendor) && (
                      <div className="truncate text-[0.6875rem] text-muted-foreground">
                        {[d.profile?.group, d.vendor].filter(Boolean).join(" · ")}
                      </div>
                    )}
                  </div>
                </div>

                <div className="min-w-0 text-xs">
                  <div className="truncate font-mono">
                    {deviceIps[0] || "—"}
                    {deviceIps.length > 1 && (
                      <span className="text-muted-foreground">
                        {" "}+{deviceIps.length - 1}
                      </span>
                    )}
                  </div>
                  <div className="truncate text-muted-foreground">
                    {pools(d).join(", ") || "No pool"}
                  </div>
                </div>

                <div className="min-w-0 text-xs">
                  <span
                    className={cn(
                      "state-label text-[0.6875rem]",
                      observed ? "text-success" : "text-muted-foreground",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "state-mark",
                        observed ? "state-live" : "state-off",
                      )}
                    />
                    {observed ? "Observed" : "Connectivity unknown"}
                  </span>
                  <div className="mt-1 truncate text-muted-foreground">
                    {available
                      ? [d.active && "Active lease", d.reserved && "Reserved"]
                          .filter(Boolean)
                          .join(" · ") || "No DHCP record"
                      : "DHCP unknown"}
                  </div>
                </div>

                <div className="min-w-0 text-[0.6875rem] text-muted-foreground">
                  <span className="block text-[0.625rem]">Last observed</span>
                  <span className="block truncate">{when(d.last_seen)}</span>
                </div>

                <ChevronRight
                  className="hidden text-muted-foreground lg:block"
                  size={16}
                  aria-hidden
                />
              </button>
            );
          })}
          {!rows.length && (
            <p className="empty-state">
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
      </section>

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
