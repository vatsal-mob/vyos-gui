import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import {
  Bell,
  X,
  CircleAlert,
  CheckCircle2,
  Network,
  Settings2,
  KeyRound,
  MonitorSmartphone,
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import api from "../../api/client";
import { Inbox, Notice, useInbox } from "../../hooks/useMonitoring";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

const labels: Record<string, string> = {
  cpu_percent: "CPU (%)",
  memory_percent: "Memory (%)",
  disk_percent: "Disk (%)",
  temperature_c: "Temperature (°C)",
  latency_ms: "Latency (ms)",
  jitter_ms: "Jitter (ms)",
  loss_percent: "Packet loss (%)",
};

export function Events({ rows }: { rows: Notice[] }) {
  if (!rows.length)
    return (
      <p className="py-5 text-sm text-muted-foreground">
        No events recorded yet.
      </p>
    );
  return (
    <ul className="divide-y">
      {rows.map((row) => {
        const Icon =
          {
            alert: CircleAlert,
            recovery: CheckCircle2,
            interface: Network,
            vpn: KeyRound,
            device: MonitorSmartphone,
          }[row.category] ?? Settings2;
        const color =
          row.category === "alert"
            ? "text-warning"
            : row.category === "recovery"
              ? "text-success"
              : "text-primary";
        return (
          <li key={row.id} className="flex items-start gap-3 py-3">
            <Icon size={16} className={color + " mt-0.5 shrink-0"} />
            <div className="min-w-0 flex-1">
              <p className="text-sm break-words">{row.message}</p>
              <p className="text-xs text-muted-foreground capitalize">
                {row.category} · {new Date(row.ts * 1000).toLocaleString()}
              </p>
            </div>
            {!row.seen && (
              <span
                className="size-2 mt-1 rounded-full bg-primary"
                aria-label="Unread"
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function Notifications() {
  const { data, isError } = useInbox();
  const qc = useQueryClient();
  const [settings, setSettings] = useState(false);
  const [filter, setFilter] = useState("all");
  const edit = useMutation({
    mutationFn: async (payload: number | Record<string, number>) =>
      (typeof payload === "number"
        ? await api.post<Inbox>("/metrics/notifications/read", null, {
            params: { through: payload },
          })
        : await api.put<Inbox>("/metrics/thresholds", payload)
      ).data,
    onSuccess: (next) =>
      qc.setQueryData(["metrics", "metrics/notifications"], next),
  });
  return (
    <Dialog.Root
      onOpenChange={() => {
        setSettings(false);
        edit.reset();
      }}
    >
      <Dialog.Trigger
        className="relative p-1 hover:bg-muted rounded"
        aria-label={`Notifications, ${data?.unread ?? 0} unread`}
      >
        <Bell size={16} />
        {!!data?.unread && (
          <span className="absolute -top-1.5 -right-1.5 rounded-full bg-primary text-primary-foreground px-1 text-[10px] font-semibold">
            {data.unread > 99 ? "99+" : data.unread}
          </span>
        )}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/40 z-50" />
        <Dialog.Content className="fixed right-0 inset-y-0 z-50 bg-card p-5 w-full max-w-md shadow-xl overflow-y-auto border-l">
          <div className="flex justify-between items-center">
            <Dialog.Title className="text-lg font-semibold">
              Notifications
            </Dialog.Title>
            <Dialog.Close aria-label="Close notifications" className="p-1">
              <X size={18} />
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-xs text-muted-foreground mt-1">
            Router events and monitoring thresholds
          </Dialog.Description>
          <div className="flex gap-2 my-5">
            {["History", "Thresholds"].map((title, i) => (
              <Button
                key={title}
                variant={settings === Boolean(i) ? "secondary" : "ghost"}
                onClick={() => {
                  setSettings(!!i);
                  edit.reset();
                }}
              >
                {title}
              </Button>
            ))}
          </div>
          {(isError || edit.isError) && (
            <p role="alert" className="text-sm text-destructive">
              Could not update notifications.
            </p>
          )}
          {data &&
            (settings ? (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  edit.mutate(
                    Object.fromEntries(
                      Array.from(
                        new FormData(e.currentTarget).entries(),
                        ([key, v]) => [key, Number(v)],
                      ),
                    ),
                  );
                }}
              >
                <p className="text-xs text-muted-foreground">
                  Alert at or above each value. Changes take effect on the next
                  minute sample for the configured router.
                </p>
                {Object.entries(data.limits).map(([key, value]) => (
                  <label
                    key={key}
                    className="grid items-center grid-cols-[1fr_110px] gap-2 text-sm"
                  >
                    {labels[key]}
                    <Input
                      name={key}
                      type="number"
                      step="any"
                      min="0.01"
                      max={
                        key.endsWith("ms")
                          ? 60000
                          : key === "temperature_c"
                            ? 150
                            : 100
                      }
                      required
                      defaultValue={value}
                    />
                  </label>
                ))}
                <Button disabled={edit.isPending}>Save thresholds</Button>
                {edit.isSuccess && (
                  <p role="status" className="text-success text-sm">
                    Thresholds saved
                  </p>
                )}
              </form>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <select
                    aria-label="Event type"
                    className="p-2 border rounded bg-background text-xs capitalize"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    {[
                      "all",
                      "unread",
                      "alert",
                      "recovery",
                      "interface",
                      "configuration",
                      "vpn",
                      "device",
                    ].map((f) => (
                      <option key={f} value={f}>
                        {f === "all" ? "All events" : f}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!data.unread || edit.isPending}
                    onClick={() => edit.mutate(data.events[0].id)}
                  >
                    Mark all read
                  </Button>
                </div>
                <Events
                  rows={data.events.filter(
                    (e) =>
                      filter === "all" ||
                      filter === e.category ||
                      (filter === "unread" && !e.seen),
                  )}
                />
              </>
            ))}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
