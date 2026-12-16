import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useDevices, Device } from "../hooks/useMonitoring";

const filters: Record<string, (d: Device) => boolean> = {
  All: () => true,
  Active: (d) => d.active,
  Reserved: (d) => d.reserved,
  "Reservation only": (d) => d.reserved && !d.active,
};
export default function Devices() {
  const { data = [], isLoading, isError, refetch } = useDevices();
  const [params, setParams] = useSearchParams();
  const filter = params.get("filter") || "All";
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("Name");
  const [reverse, setReverse] = useState(false);
  const key = (d: Device) => {
    const e = d.entries[0];
    switch (sort) {
      case "MAC":
        return d.mac;
      case "Pool":
        return e.pool;
      case "IP":
        return e.ip
          .split(".")
          .map((p) => p.padStart(3, "0"))
          .join(".");
      default:
        return e.name;
    }
  };
  const rows = data
    .filter(
      (d) =>
        (Object.hasOwnProperty.call(filters, filter)
          ? filters[filter]
          : filters.All)(d) &&
        [d.mac, ...d.entries.flatMap((e) => [e.ip, e.name, e.pool])]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => key(a).localeCompare(key(b)) * (reverse ? -1 : 1));
  return (
    <div className="space-y-5">
      <div className="flex justify-between items-center">
        <h1 className="text-xl font-semibold">Devices</h1>
        <Link className="text-primary text-sm" to="/dhcp">
          Manage DHCP →
        </Link>
      </div>
      <p className="text-sm text-muted-foreground">
        Active leases and reservations across DHCP pools. A lease can outlast a
        connection.
      </p>
      {isError && (
        <button onClick={() => refetch()} className="text-warning">
          Inventory unavailable · Retry
        </button>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Object.keys(filters).map((f) => (
          <button
            key={f}
            aria-pressed={filter === f}
            onClick={() => setParams({ filter: f })}
            className={
              "text-left rounded-lg border p-4 text-sm " +
              (filter === f
                ? "border-primary bg-primary/10"
                : "bg-card border-border")
            }
          >
            {f}
            <strong className="block text-2xl">
              {isLoading || isError ? "—" : data.filter(filters[f]).length}
            </strong>
          </button>
        ))}
      </div>
      <div className="flex gap-2 flex-wrap">
        <input
          className="rounded border bg-card px-3 py-2 flex-1 min-w-0 text-sm"
          aria-label="Search devices"
          placeholder="Search name, IP, MAC or pool"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Sort by"
          className="bg-card text-sm rounded border px-2"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          {["Name", "IP", "MAC", "Pool"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <button
          aria-label="Reverse sort"
          className="px-3 border rounded"
          onClick={() => setReverse(!reverse)}
        >
          {reverse ? "↓" : "↑"}
        </button>
      </div>
      <div className="rounded-lg bg-card border divide-y">
        {rows.map((d) => (
          <div
            key={d.mac}
            className="grid gap-2 md:grid-cols-[180px_1fr] p-4 text-sm"
          >
            <div>
              <div className="font-mono text-xs mb-1">{d.mac}</div>
              <span className="text-success">
                {d.active ? "Active lease" : ""}
              </span>{" "}
              {d.reserved && <span className="text-primary">Reserved</span>}
            </div>
            <div>
              {d.entries.map((e, i) => (
                <div
                  key={i}
                  className="grid grid-cols-2 xl:grid-cols-4 gap-2 py-1 break-words"
                >
                  <strong>{e.name || "Unnamed"}</strong>
                  <span className="font-mono">{e.ip || "—"}</span>
                  <span>{e.pool}</span>
                  <span className="text-muted-foreground text-xs">
                    {e.kind === "reserved"
                      ? "Static reservation"
                      : e.expiry
                        ? "Expires " + e.expiry
                        : "Active lease"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
        {!rows.length && (
          <p className="p-6">
            {isLoading
              ? "Loading devices…"
              : isError
                ? "No inventory data"
                : "No matching devices"}
          </p>
        )}
      </div>
    </div>
  );
}
