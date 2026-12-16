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

const icons = {
  computer: Monitor,
  phone: Smartphone,
  printer: Printer,
  server: Server,
  camera: Camera,
  other: Box,
};
export function DeviceIcon({ icon }: { icon?: string }) {
  const Icon = icons[icon as keyof typeof icons] ?? Monitor;
  return (
    <span className="p-2 bg-primary/10 text-primary rounded-lg inline-flex">
      <Icon size={18} />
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
      className="rounded-lg border p-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        stage.mutate(
          { pool: lease.pool, mac: d.mac, ip: lease.ip, name },
          { onSuccess: close },
        );
      }}
    >
      <h3 className="font-semibold">Reserve a lease</h3>
      <select
        aria-label="Lease to reserve"
        className="border p-2 bg-card rounded w-full"
        value={selected}
        onChange={(e) => select(Number(e.target.value))}
      >
        {leases.map((l, i) => (
          <option key={i} value={i}>
            {l.ip} · {l.pool}
          </option>
        ))}
      </select>
      <label className="block">
        Mapping name
        <Input
          required
          pattern={"[A-Za-z0-9_][A-Za-z0-9_.\\-]{0,62}"}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        Review the pending changes before applying this reservation to {d.mac}.
      </p>
      {stage.isError && (
        <p role="alert" className="text-warning">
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
    <div className="space-y-2">
      <h3 className="font-semibold">Traffic history · 7 days</h3>
      {!enabled && <p>Flow sampling disabled</p>}
      <p className="text-xs text-muted-foreground">
        Daily usage unavailable. Outbound flow snapshots can overlap and omit
        traffic.
      </p>
      {!!days.length && (
        <>
          <p className="text-xs">Day (UTC) · Samples · Largest snapshot</p>
          {days.map(([date, day]) => (
            <div key={date}>
              <div className="flex justify-between text-xs font-mono">
                <span>{date}</span>
                <span>{day.count}</span>
                <span>{day.peak.toLocaleString()} B</span>
              </div>
              <div className="bg-muted rounded my-1">
                <div
                  className="h-1.5 rounded bg-primary"
                  style={{ width: (100 * day.peak) / peak + "%" }}
                />
              </div>
            </div>
          ))}
        </>
      )}
      {!days.length && enabled && <p>No matching flow samples</p>}
    </div>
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
        <Dialog.Overlay className="fixed inset-0 bg-black/40 z-50" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 bg-card w-full max-w-lg p-5 overflow-y-auto border-l shadow-xl text-sm space-y-5 break-words">
          <div className="flex gap-3 items-center">
            <DeviceIcon icon={profile.icon} />
            <div className="flex-1 min-w-0">
              <Dialog.Title className="font-display font-semibold text-lg">
                {nameOf(d)}
              </Dialog.Title>
              <Dialog.Description className="text-xs text-muted-foreground">
                {d.mac} · {d.vendor || "Unknown vendor"}
              </Dialog.Description>
            </div>
            <Dialog.Close aria-label="Close device" className="p-2">
              <X size={18} />
            </Dialog.Close>
          </div>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
            onChange={() => save.reset()}
          >
            <div className="grid grid-cols-2 gap-2">
              <label>
                Alias
                <Input
                  value={profile.alias}
                  maxLength={64}
                  onChange={(e) => edit({ ...profile, alias: e.target.value })}
                />
              </label>
              <label>
                Group
                <Input
                  value={profile.group}
                  maxLength={48}
                  onChange={(e) => edit({ ...profile, group: e.target.value })}
                />
              </label>
            </div>
            <div className="flex gap-2 flex-wrap">
              {Object.keys(icons).map((icon) => (
                <button
                  key={icon}
                  type="button"
                  aria-label={icon + " icon"}
                  aria-pressed={profile.icon === icon}
                  className="border rounded-lg aria-pressed:border-primary"
                  onClick={() => {
                    save.reset();
                    edit({ ...profile, icon });
                  }}
                >
                  <DeviceIcon icon={icon} />
                </button>
              ))}
            </div>
            <Button disabled={save.isPending}>Save profile</Button>{" "}
            {save.isSuccess && (
              <span role="status" className="text-success">
                Profile saved
              </span>
            )}
            {save.isError && <span role="alert">Could not save profile</span>}
          </form>
          <section className="border-t pt-4 space-y-2">
            <h3 className="font-semibold">Network observations</h3>
            <p>First observed · {when(d.first_seen)}</p>
            <p>Last observed · {when(d.last_seen)}</p>
            {d.addresses?.map((a) => (
              <p key={a.ip + a.interface} className="font-mono text-xs">
                {a.ip} · {a.interface} · VLAN {a.vlan ?? "unknown"}
              </p>
            ))}
          </section>
          <section className="border-t pt-4 space-y-2">
            <h3 className="font-semibold">DHCP addresses</h3>
            {!d.entries.length && <p>No current DHCP records</p>}
            {d.entries.map((e, i) => (
              <div key={i}>
                <div>
                  {e.ip || "—"} · {e.pool} ·{" "}
                  {e.kind === "active" ? "Active lease" : "Reserved"}
                </div>
                <p className="text-xs text-muted-foreground">
                  {e.name} {e.expiry && " · Expires " + e.expiry}
                </p>
              </div>
            ))}
            {canStage && <Reservation d={d} close={close} />}
          </section>
          {history.data ? (
            <>
              <Traffic history={history.data} enabled={flow} />
              <section className="border-t pt-4 space-y-2">
                <h3 className="font-semibold">Observation changes · 7 days</h3>
                {!history.data.events.length && <p>No changes recorded</p>}
                {history.data.events.map((e) => (
                  <div className="text-xs" key={e.ts}>
                    <span className="text-muted-foreground">{when(e.ts)}</span>{" "}
                    ·{" "}
                    {e.addresses
                      .map((a) => a.ip + " on " + a.interface)
                      .join(", ") || "No longer observed"}
                  </div>
                ))}
              </section>
            </>
          ) : history.isError ? (
            "History unavailable"
          ) : (
            "Loading history…"
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
