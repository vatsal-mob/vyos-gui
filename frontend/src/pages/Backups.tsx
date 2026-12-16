import { confirmationKey } from "../hooks/useConfirmation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Download, Plus, Upload } from "lucide-react";
import api from "../api/client";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import ConfirmDialog from "../components/shared/ConfirmDialog";
import PageHeader from "../components/shared/PageHeader";
import { message } from "../hooks/usePendingChanges";
import { usePendingStore } from "../store/pending";
import { cn } from "../lib/utils";

interface Version {
  id: number;
  created: number;
  kind: string;
  operator: string;
  state: string;
  note: string;
}
interface Comparison {
  revision: string;
  diff: string;
  identical: boolean;
  timed_commit: boolean;
}
type Target = number | File;

async function upload(file: File, revision?: string) {
  const form = new FormData();
  form.append("file", file);
  if (revision) form.append("revision", revision);
  return (await api.post("/vyos/config/restore", form)).data;
}

const stateMark = (state: string) =>
  state === "saved"
    ? "state-live"
    : state === "locked"
      ? "state-off"
      : "state-degraded";

export default function Backups() {
  const qc = useQueryClient();
  const pending = usePendingStore((s) => s.tokens.length);
  const [base, setBase] = useState("");
  const [note, setNote] = useState("");
  const history = useQuery({
    queryKey: ["snapshots"],
    queryFn: async () =>
      (
        await api.get<{ versions: Version[]; scheduled: boolean }>(
          "/vyos/snapshots",
        )
      ).data,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["snapshots"] });
  const capture = useMutation({
    mutationFn: async () => (await api.post("/vyos/snapshots")).data,
    onSuccess: refresh,
  });
  const compare = useMutation({
    mutationFn: async (target: Target) => {
      const result: Comparison =
        typeof target === "number"
          ? (
              await api.get(`/vyos/snapshots/${target}/compare`, {
                params: { base: base || undefined },
              })
            ).data
          : await upload(target);
      return { target, ...result };
    },
  });
  const restore = useMutation({
    mutationFn: async ({
      target,
      revision,
    }: Comparison & { target: Target }) => {
      const result =
        typeof target === "number"
          ? (
              await api.post(`/vyos/snapshots/${target}/restore`, {
                revision,
                note,
              })
            ).data
          : await upload(target, revision);
      if (["awaiting_confirmation", "unknown"].includes(result.state)) {
        qc.setQueryData(confirmationKey, result);
        return null;
      }
      if (result.state !== "saved") throw new Error();
      return result.snapshot;
    },
    onSuccess: () => {
      compare.reset();
      setNote("");
      qc.invalidateQueries();
    },
    onError: () => {
      refresh();
      qc.invalidateQueries({ queryKey: confirmationKey });
    },
  });
  const busy = capture.isPending || compare.isPending || restore.isPending;
  const error =
    history.error ?? restore.error ?? compare.error ?? capture.error;
  const rows = history.data?.versions ?? [];
  const preview = compare.data;

  function review(target: Target) {
    restore.reset();
    capture.reset();
    setNote("");
    compare.mutate(target);
  }

  return (
    <div className="page-shell">
      <PageHeader
        title="Configuration backups"
        description={`Encrypted at rest · ${
          history.data?.scheduled
            ? "Daily backups enabled"
            : "Daily backups off for this router"
        }`}
        actions={
          <Button
            size="sm"
            disabled={busy}
            onClick={() => {
              restore.reset();
              compare.reset();
              capture.mutate();
            }}
          >
            <Plus size={14} aria-hidden />
            {capture.isPending ? "Capturing…" : "Create backup"}
          </Button>
        }
      />

      <section className="panel">
        <div className="panel-header flex-wrap gap-x-4 gap-y-1">
          <h2 className="panel-title">Snapshot review</h2>
          <span className="panel-meta">
            Compare or restore a snapshot · uploaded files are reviewed first
          </span>
        </div>
        <div className="panel-body">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
              <span>Compare from</span>
              <select
                value={base}
                disabled={busy}
                onChange={(e) => {
                  setBase(e.target.value);
                  compare.reset();
                  restore.reset();
                }}
              >
                <option value="">Running configuration</option>
                {rows.map((v) => (
                  <option key={v.id} value={v.id}>
                    #{v.id} · {v.kind}
                  </option>
                ))}
              </select>
            </label>
            <Button variant="outline" size="sm" asChild>
              <label className="cursor-pointer focus-within:ring-2 focus-within:ring-ring/40">
                <Upload size={14} aria-hidden />
                Review file
                <input
                  type="file"
                  className="sr-only"
                  accept=".conf,.txt,.boot"
                  disabled={busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) {
                      setBase("");
                      review(file);
                    }
                  }}
                />
              </label>
            </Button>
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Pre-change snapshots contain the configuration before the recorded
            operation. Downloaded files include secrets. Store them securely.
          </p>

          {capture.isSuccess && (
            <p role="status" className="notice notice-ok">
              Created backup #{capture.data.id}
            </p>
          )}
          {restore.isSuccess && restore.data && (
            <p role="status" className="notice notice-ok">
              Restored and saved. Recovery snapshot #{restore.data}
            </p>
          )}
          {compare.isPending && (
            <p role="status" className="text-xs text-muted-foreground">
              Comparing…
            </p>
          )}
          {error && (
            <p role="alert" className="notice notice-fault">
              {message(error)}
            </p>
          )}

          {preview && (
            <div className="space-y-3 border-t border-border pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="panel-title break-all">
                  {base ? `#${base}` : "Running"} →{" "}
                  {typeof preview.target === "number"
                    ? `#${preview.target}`
                    : preview.target.name}
                </h3>
                <Button
                  disabled={busy}
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    compare.reset();
                    restore.reset();
                  }}
                >
                  Close
                </Button>
              </div>
              <pre className="max-h-80 overflow-auto border border-border bg-muted/40 p-3 font-mono text-[0.6875rem] leading-relaxed">
                {preview.diff
                  ? preview.diff.split("\n").map((line, i) => (
                      <div
                        key={i}
                        className={cn(
                          "whitespace-pre-wrap break-words",
                          line.startsWith("+")
                            ? "font-semibold text-success"
                            : line.startsWith("-")
                              ? "font-semibold text-destructive"
                              : "text-foreground",
                        )}
                      >
                        {line}
                      </div>
                    ))
                  : preview.identical
                    ? "Configurations match."
                    : "Only hidden values or formatting differ."}
              </pre>
              {!base && !preview.identical && (
                <>
                  {typeof preview.target === "number" && (
                    <Input
                      maxLength={240}
                      aria-label="Restore description"
                      placeholder="Optional restore description"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  )}
                  {!!pending && (
                    <p className="text-xs text-warning">
                      Resolve pending changes before restoring.
                    </p>
                  )}
                  <ConfirmDialog
                    destructive
                    title="Replace running configuration?"
                    description={
                      preview.timed_commit
                        ? "Restore temporarily. Confirm within 3 minutes or VyOS will revert."
                        : "The current configuration will be backed up first. Restoring and saving may disconnect you. Automatic rollback is unavailable."
                    }
                    confirmLabel={
                      preview.timed_commit
                        ? "Restore temporarily"
                        : "Restore and save"
                    }
                    onConfirm={() => restore.mutate(preview)}
                    trigger={
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={busy || !!pending || restore.isError}
                      >
                        {restore.isPending
                          ? "Restoring…"
                          : "Restore configuration"}
                      </Button>
                    }
                  />
                </>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Version history</h2>
          <span className="panel-meta">{rows.length} snapshots</span>
        </div>
        {history.isLoading && (
          <p className="empty-state">Loading backups…</p>
        )}
        {history.isSuccess && !rows.length && (
          <div className="empty-state">
            <Archive className="mx-auto mb-2" size={18} aria-hidden />
            No backups yet. Create one or stage a configuration change.
          </div>
        )}
        <div className="divide-y divide-border">
          {rows.map((v) => (
            <article
              key={v.id}
              className="flex flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-4"
            >
              <div className="min-w-0 flex-1 basis-[240px]">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-primary">
                    #{v.id}
                  </span>
                  <span className="capitalize">{v.kind}</span>
                  <span className="chip">
                    <span
                      aria-hidden
                      className={cn("state-mark", stateMark(v.state))}
                    />
                    {v.state}
                  </span>
                </div>
                <p className="mt-1 break-all font-mono text-[0.6875rem] text-muted-foreground">
                  {new Date(v.created * 1000).toLocaleString()} · {v.operator}
                </p>
                {v.note && (
                  <p className="mt-1 break-words text-xs">{v.note}</p>
                )}
              </div>
              {v.state !== "locked" && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy || base === String(v.id)}
                    onClick={() => {
                      review(v.id);
                      document.querySelector("main")?.scrollTo(0, 0);
                    }}
                  >
                    Compare
                  </Button>
                  <Button asChild variant="ghost" size="sm">
                    <a href={`/api/vyos/snapshots/${v.id}/download`} download>
                      <Download size={14} aria-hidden />
                      Download
                    </a>
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
