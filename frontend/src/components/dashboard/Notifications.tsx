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
      <p className="py-6 text-[0.8125rem] text-muted-foreground">
        No events recorded yet.
      </p>
    );
  return (
    <ul className="divide-y divide-border border-y border-border">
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
            ? "text-destructive"
            : row.category === "recovery"
              ? "text-success"
              : "text-primary";
        return (
          <li key={row.id} className="flex items-start gap-2.5 py-2.5">
            <Icon size={15} className={color + " mt-0.5 shrink-0"} />
            <div className="min-w-0 flex-1">
              <p className="break-words text-[0.8125rem] leading-snug text-foreground">
                {row.message}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                {row.category} · {new Date(row.ts * 1000).toLocaleString()}
              </p>
            </div>
            {!row.seen && (
              <span
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-[1px] bg-orange"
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
        className="relative grid h-8 w-8 place-items-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        aria-label={`Notifications, ${data?.unread ?? 0} unread`}
      >
        <Bell size={16} />
        {!!data?.unread && (
          <span className="absolute right-0 top-0 grid min-w-[14px] place-items-center rounded-full bg-destructive px-1 font-mono text-[9px] font-semibold leading-[14px] text-destructive-foreground">
            {data.unread > 99 ? "99+" : data.unread}
          </span>
        )}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[hsl(var(--overlay)/0.55)]" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 w-full max-w-md overflow-y-auto border-l border-border bg-card p-4 text-card-foreground sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-[1.05rem] font-semibold leading-tight">
                Notifications
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-xs text-muted-foreground">
                Router events and monitoring thresholds
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close notifications"
              className="grid h-8 w-8 shrink-0 place-items-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X size={17} />
            </Dialog.Close>
          </div>

          <div className="my-4 flex gap-1 rounded border border-border bg-background p-1">
            {["History", "Thresholds"].map((title, i) => (
              <button
                key={title}
                type="button"
                aria-pressed={settings === Boolean(i)}
                className={`flex-1 rounded border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  settings === Boolean(i)
                    ? "border-border bg-card text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
                onClick={() => {
                  setSettings(!!i);
                  edit.reset();
                }}
              >
                {title}
              </button>
            ))}
          </div>

          {(isError || edit.isError) && (
            <p role="alert" className="text-[0.8125rem] text-destructive">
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
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Alert at or above each value. Changes take effect on the next
                  minute sample for the configured router.
                </p>
                {Object.entries(data.limits).map(([key, value]) => (
                  <label
                    key={key}
                    className="grid grid-cols-[1fr_112px] items-center gap-2 text-xs font-medium"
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
                  <p role="status" className="text-[0.8125rem] text-success">
                    Thresholds saved
                  </p>
                )}
              </form>
            ) : (
              <>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <select
                    aria-label="Event type"
                    className="h-8 max-w-[180px] capitalize"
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
