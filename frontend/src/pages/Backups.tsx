import { confirmationKey } from "../hooks/useConfirmation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Download, Plus, Upload } from "lucide-react";
import api from "../api/client";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import ConfirmDialog from "../components/shared/ConfirmDialog";
import { message } from "../hooks/usePendingChanges";
import { usePendingStore } from "../store/pending";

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
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold">
            Configuration backups
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Encrypted at rest ·{" "}
            {history.data?.scheduled
              ? "Daily backups enabled"
              : "Daily backups off for this router"}
          </p>
        </div>
        <Button
          disabled={busy}
          onClick={() => {
            restore.reset();
            compare.reset();
            capture.mutate();
          }}
        >
          <Plus size={15} />
          {capture.isPending ? "Capturing…" : "Create backup"}
        </Button>
      </div>
      <div className="rounded-lg border bg-card p-4 space-y-3">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <label className="flex flex-wrap gap-2 items-center text-sm">
            Compare from
            <select
              className="border rounded bg-background p-2 text-xs"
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
          <Button variant="outline" asChild>
            <label className="cursor-pointer focus-within:ring-2">
              <Upload size={14} />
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
        <p className="text-xs text-muted-foreground">
          Pre-change snapshots contain the configuration before the recorded
          operation. Downloaded files include secrets. Store them securely.
        </p>
        {capture.isSuccess && (
          <p role="status" className="text-sm">
            Created backup #{capture.data.id}
          </p>
        )}
        {restore.isSuccess && restore.data && (
          <p role="status" className="text-sm">
            Restored and saved. Recovery snapshot #{restore.data}
          </p>
        )}
        {compare.isPending && <p role="status">Comparing…</p>}
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {message(error)}
          </p>
        )}
        {preview && (
          <div className="space-y-3 border-t pt-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium break-all">
                {base ? `#${base}` : "Running"} →{" "}
                {typeof preview.target === "number"
                  ? `#${preview.target}`
                  : preview.target.name}
              </h2>
              <Button
                disabled={busy}
                variant="ghost"
                onClick={() => {
                  compare.reset();
                  restore.reset();
                }}
              >
                Close
              </Button>
            </div>
            <pre className="text-xs overflow-auto max-h-80 rounded bg-muted p-3">
              {preview.diff
                ? preview.diff.split("\n").map((line, i) => (
                    <div
                      key={i}
                      className={
                        line.startsWith("+")
                          ? "text-success"
                          : line.startsWith("-")
                            ? "text-destructive"
                            : ""
                      }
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
      <section className="rounded-lg border bg-card">
        <h2 className="font-display font-semibold text-sm border-b px-4 py-3">
          Version history
        </h2>
        {history.isLoading && <p className="p-4 text-sm">Loading backups…</p>}
        {history.isSuccess && !rows.length && (
          <div className="p-8 text-center text-sm text-muted-foreground">
            <Archive className="mx-auto mb-2" />
            No backups yet. Create one or stage a configuration change.
          </div>
        )}
        {rows.map((v) => (
          <article
            key={v.id}
            className="border-b last:border-0 px-4 py-3 flex flex-wrap gap-3 items-center justify-between"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap gap-2 items-center text-sm">
                <span className="font-mono text-primary">#{v.id}</span>
                <span className="capitalize">{v.kind}</span>
                <span className="text-xs bg-muted rounded px-2 py-1">
                  {v.state}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1 break-all">
                {new Date(v.created * 1000).toLocaleString()} · {v.operator}
              </p>
              {v.note && <p className="text-sm mt-1 break-words">{v.note}</p>}
            </div>
            {v.state !== "locked" && (
              <div className="flex gap-2">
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
                    <Download size={14} />
                    Download
                  </a>
                </Button>
              </div>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
