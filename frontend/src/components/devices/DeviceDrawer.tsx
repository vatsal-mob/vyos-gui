import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  Monitor,
  Printer,
  Server,
  Smartphone,
  Box,
  X,
} from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import api from "../../api/client";
import { useCreateStaticMapping } from "../../hooks/useVyos";
import { message } from "../../hooks/usePendingChanges";
import {
  dailyCoverage,
  History,
  Item,
  nameOf,
  when,
  Profile,
} from "../../lib/devices";
import { cn } from "../../lib/utils";

const icons = {
  computer: Monitor,
  phone: Smartphone,
  printer: Printer,
  server: Server,
  camera: Camera,
  other: Box,
};

export function DeviceIcon({
  icon,
  inverted = false,
}: {
  icon?: string;
  inverted?: boolean;
}) {
  const Icon = icons[icon as keyof typeof icons] ?? Monitor;
  return (
    <span
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border",
        inverted
          ? "border-rail-border bg-rail-active text-white"
          : "border-border bg-secondary text-foreground",
      )}
    >
      <Icon size={17} aria-hidden />
    </span>
  );
}

function Reservation({ d, close }: { d: Item; close: () => void }) {
  const stage = useCreateStaticMapping();
  const leases = d.entries.filter(
    (e) =>
      e.kind === "active" &&
      e.ip &&
      e.pool &&
      !d.entries.some(
        (r) => r.kind === "reserved" && r.pool === e.pool && r.ip === e.ip,
      ),
  );
  const [selected, select] = useState(0);
  const lease = leases[selected];
  const [name, setName] = useState(
    () => "device-" + d.mac.replace(/:/g, "").slice(-6),
  );
  if (!lease) return null;
  return (
    <form
      className="space-y-3 border border-border bg-muted/40 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        stage.mutate(
          { pool: lease.pool, mac: d.mac, ip: lease.ip, name },
          { onSuccess: close },
        );
      }}
    >
      <div>
        <h4 className="section-label">Reserve a lease</h4>
        <p className="mt-1 text-[0.6875rem] text-muted-foreground">
          Create a static mapping for this device.
        </p>
      </div>
      <label className="block space-y-1 text-[0.6875rem] font-semibold text-muted-foreground">
        <span>Lease to reserve</span>
        <select
          aria-label="Lease to reserve"
          className="w-full"
          value={selected}
          onChange={(e) => select(Number(e.target.value))}
        >
          {leases.map((l, i) => (
            <option key={i} value={i}>
              {l.ip} · {l.pool}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1 text-[0.6875rem] font-semibold text-muted-foreground">
        <span>Mapping name</span>
        <Input
          required
          pattern={"[A-Za-z0-9_][A-Za-z0-9_.\\-]{0,62}"}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <p className="text-[0.6875rem] text-muted-foreground">
        Review the pending changes before applying this reservation to {d.mac}.
      </p>
      {stage.isError && (
        <p role="alert" className="text-xs text-warning">
          {message(stage.error)}
        </p>
      )}
      <Button disabled={stage.isPending}>Stage reservation</Button>
    </form>
  );
}

function Traffic({ history, enabled }: { history: History; enabled: boolean }) {
  const days = dailyCoverage(history.samples);
  const peak = Math.max(1, ...days.map(([, day]) => day.peak));
  return (
    <section className="space-y-3 border-t border-border pt-4">
      <div>
        <h3 className="section-label">Traffic history · 7 days</h3>
        {!enabled && (
          <p className="mt-1 text-xs text-muted-foreground">
            Flow sampling disabled
          </p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Daily usage unavailable. Outbound flow snapshots can overlap and omit
        traffic.
      </p>
      {!!days.length && (
        <div className="space-y-2">
          <p className="font-mono text-[0.625rem] text-muted-foreground">
            Day (UTC) · Samples · Largest snapshot
          </p>
          {days.map(([date, day]) => (
            <div key={date} className="space-y-1">
              <div className="flex justify-between gap-2 font-mono text-[0.6875rem]">
                <span>{date}</span>
                <span className="text-muted-foreground">{day.count}</span>
                <span>{day.peak.toLocaleString()} B</span>
              </div>
              <div className="h-1.5 bg-muted">
                <div
                  className="h-1.5 bg-primary"
                  style={{ width: (100 * day.peak) / peak + "%" }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
      {!days.length && enabled && (
        <p className="text-xs text-muted-foreground">No matching flow samples</p>
      )}
    </section>
  );
}

export default function DeviceDrawer({
  d,
  flow,
  close,
  canStage,
}: {
  d: Item;
  flow: boolean;
  close: () => void;
  canStage: boolean;
}) {
  const [profile, edit] = useState<Profile>({
    alias: d.profile?.alias ?? "",
    group: d.profile?.group ?? "",
    icon: d.profile?.icon ?? "computer",
  });
  const path = "/dhcp/inventory/" + d.mac;
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: () => api.put(path, profile),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dhcp", "inventory"] }),
  });
  const history = useQuery({
    queryKey: ["dhcp", "history", d.mac],
    queryFn: async () => (await api.get<History>(path)).data,
    refetchInterval: 60000,
    retry: false,
  });

  return (
    <Dialog.Root
      open
      onOpenChange={(value) => {
        if (!value) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[hsl(var(--overlay)/0.68)]" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col overflow-hidden border-l border-border bg-card text-[0.8125rem]">
          <div className="flex shrink-0 items-center gap-3 border-b border-rail-border bg-rail p-4 text-rail-foreground">
            <DeviceIcon icon={profile.icon} inverted />
            <div className="min-w-0 flex-1">
              <Dialog.Title className="truncate text-base font-semibold text-white">
                {nameOf(d)}
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 truncate font-mono text-[0.6875rem] text-rail-muted">
                {d.mac} · {d.vendor || "Unknown vendor"}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close device"
              className="grid h-8 w-8 shrink-0 place-items-center rounded text-rail-muted transition-colors hover:bg-rail-hover hover:text-white"
            >
              <X size={18} aria-hidden />
            </Dialog.Close>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
            <section className="space-y-3">
              <div>
                <h3 className="section-label">Device identity</h3>
                <p className="mt-1 text-[0.6875rem] text-muted-foreground">
                  Labels are stored in this browser’s device inventory.
                </p>
              </div>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  save.mutate();
                }}
                onChange={() => save.reset()}
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block min-w-0 space-y-1 text-[0.6875rem] font-semibold text-muted-foreground">
                    <span>Alias</span>
                    <Input
                      value={profile.alias}
                      maxLength={64}
                      onChange={(e) =>
                        edit({ ...profile, alias: e.target.value })
                      }
                    />
                  </label>
                  <label className="block min-w-0 space-y-1 text-[0.6875rem] font-semibold text-muted-foreground">
                    <span>Group</span>
                    <Input
                      value={profile.group}
                      maxLength={48}
                      onChange={(e) =>
                        edit({ ...profile, group: e.target.value })
                      }
                    />
                  </label>
                </div>
                <div>
                  <span className="mb-1.5 block text-[0.6875rem] font-semibold text-muted-foreground">
                    Device icon
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {Object.keys(icons).map((icon) => (
                      <button
                        key={icon}
                        type="button"
                        aria-label={icon + " icon"}
                        aria-pressed={profile.icon === icon}
                        className="rounded border border-border p-0.5 transition-colors hover:border-muted-foreground/60 aria-pressed:border-primary aria-pressed:bg-secondary"
                        onClick={() => {
                          save.reset();
                          edit({ ...profile, icon });
                        }}
                      >
                        <DeviceIcon icon={icon} />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button disabled={save.isPending}>Save profile</Button>
                  {save.isSuccess && (
                    <span role="status" className="text-xs text-success">
                      Profile saved
                    </span>
                  )}
                  {save.isError && (
                    <span role="alert" className="text-xs text-destructive">
                      Could not save profile
                    </span>
                  )}
                </div>
              </form>
            </section>

            <section className="space-y-2 border-t border-border pt-4">
              <h3 className="section-label">Network observations</h3>
              <dl className="space-y-1 text-xs">
                <div className="flex flex-wrap justify-between gap-x-4 border-b border-border/70 pb-1">
                  <dt className="text-muted-foreground">First observed</dt>
                  <dd className="font-mono text-[0.6875rem]">
                    {when(d.first_seen)}
                  </dd>
                </div>
                <div className="flex flex-wrap justify-between gap-x-4 border-b border-border/70 pb-1">
                  <dt className="text-muted-foreground">Last observed</dt>
                  <dd className="font-mono text-[0.6875rem]">
                    {when(d.last_seen)}
                  </dd>
                </div>
              </dl>
              {d.addresses?.map((a) => (
                <p
                  key={a.ip + a.interface}
                  className="break-all font-mono text-[0.6875rem]"
                >
                  {a.ip} · {a.interface} · VLAN {a.vlan ?? "unknown"}
                </p>
              ))}
            </section>

            <section className="space-y-3 border-t border-border pt-4">
              <h3 className="section-label">DHCP addresses</h3>
              {!d.entries.length && (
                <p className="text-xs text-muted-foreground">
                  No current DHCP records
                </p>
              )}
              {d.entries.map((e, i) => (
                <div
                  key={i}
                  className="border-l-0 border-b border-border/70 pb-2 last:border-b-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="state-label">
                      <span
                        aria-hidden
                        className={cn(
                          "state-mark",
                          e.kind === "active" ? "state-live" : "state-off",
                        )}
                      />
                      {e.kind === "active" ? "Active lease" : "Reserved"}
                    </span>
                    <span className="font-mono">{e.ip || "—"}</span>
                    <span className="text-muted-foreground">· {e.pool}</span>
                  </div>
                  <p className="mt-1 break-words text-[0.6875rem] text-muted-foreground">
                    {e.name}
                    {e.expiry && " · Expires " + e.expiry}
                  </p>
                </div>
              ))}
              {canStage && <Reservation d={d} close={close} />}
            </section>

            {history.data ? (
              <>
                <Traffic history={history.data} enabled={flow} />
                <section className="space-y-2 border-t border-border pt-4">
                  <h3 className="section-label">Observation changes · 7 days</h3>
                  {!history.data.events.length && (
                    <p className="text-xs text-muted-foreground">
                      No changes recorded
                    </p>
                  )}
                  {history.data.events.map((e) => (
                    <div
                      className="break-words border-b border-border/70 pb-1.5 text-[0.6875rem] last:border-b-0"
                      key={e.ts}
                    >
                      <span className="font-mono text-muted-foreground">
                        {when(e.ts)}
                      </span>{" "}
                      ·{" "}
                      {e.addresses
                        .map((a) => a.ip + " on " + a.interface)
                        .join(", ") || "No longer observed"}
                    </div>
                  ))}
                </section>
              </>
            ) : history.isError ? (
              <p className="border-t border-border pt-4 text-xs text-warning">
                History unavailable
              </p>
            ) : (
              <p className="border-t border-border pt-4 text-xs text-muted-foreground">
                Loading history…
              </p>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
