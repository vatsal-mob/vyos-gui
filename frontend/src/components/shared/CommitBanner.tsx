import ConfirmationBanner from "./ConfirmationBanner";
import { useConfirmation } from "../../hooks/useConfirmation";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { message, usePendingChanges } from "../../hooks/usePendingChanges";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

export default function CommitBanner() {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const { tokens, clear, remove, preview, commit } = usePendingChanges(open);
  const status = useConfirmation();
  const busy = commit.isPending;
  const error = preview.error ?? commit.error;

  useEffect(() => {
    function openTray() {
      setOpen(true);
      requestAnimationFrame(() => {
        const tray = document.querySelector<HTMLElement>(
          '[aria-label="Pending configuration"]',
        );
        tray?.scrollIntoView({ block: "nearest" });
        tray?.focus();
      });
    }
    window.addEventListener("vyos:open-pending", openTray);
    return () => window.removeEventListener("vyos:open-pending", openTray);
  }, []);

  if (status.info?.snapshot) return <ConfirmationBanner status={status} />;
  if (!tokens.length && (!commit.isSuccess || commit.data.timed)) return null;
  return (
    <aside
      aria-label="Pending configuration"
      tabIndex={-1}
      className="max-h-[75dvh] overflow-auto border-t border-border bg-card focus:outline-none"
    >
      <div className="mx-auto max-w-5xl space-y-3 p-3 sm:p-4">
        {!tokens.length ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 text-[0.8125rem]"
          >
            Applied and saved · Recovery snapshot #{commit.data?.version}
            <Button variant="ghost" onClick={() => commit.reset()}>
              Dismiss
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="chip chip-pending">{tokens.length} pending</span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    clear();
                    commit.reset();
                    setNote("");
                    setOpen(false);
                  }}
                >
                  Discard
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setOpen(!open)}
                >
                  {open ? "Collapse" : "Review changes"}
                </Button>
              </div>
            </div>
            {open && (
              <>
                {preview.isFetching && (
                  <p role="status" className="text-[0.8125rem] text-muted-foreground">
                    Reading running configuration…
                  </p>
                )}
                {error && (
                  <div role="alert" className="flex flex-wrap items-center gap-2 text-[0.8125rem] text-destructive">
                    {message(error)}{" "}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        commit.reset();
                        preview.refetch();
                      }}
                    >
                      Review again
                    </Button>
                  </div>
                )}
                {tokens.map((token, i) => {
                  const item = preview.data?.changes[i];
                  if (!item && !preview.isError) return null;
                  return (
                    <div
                      key={token}
                      className="flex gap-2 rounded-md border border-border p-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-1 break-all font-mono">
                        <div className="font-medium">
                          <span className="font-sans text-muted-foreground">
                            {item?.kind ?? "Change"} {i + 1}
                          </span>{" "}
                          {item?.path}
                        </div>
                        {item?.before.map((row, j) => (
                          <div
                            key={j}
                            className="rounded bg-destructive/10 p-1.5 text-destructive"
                          >
                            − {row}
                          </div>
                        ))}
                        {item?.after.map((row, j) => (
                          <div
                            key={j}
                            className="rounded bg-success/10 p-1.5 text-success"
                          >
                            + {row}
                          </div>
                        ))}
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={busy}
                        aria-label={`Remove change ${i + 1}`}
                        onClick={() => {
                          remove(token);
                          commit.reset();
                          if (tokens.length === 1) {
                            setNote("");
                            setOpen(false);
                          }
                        }}
                      >
                        <X size={14} />
                      </Button>
                    </div>
                  );
                })}
                <Input
                  aria-label="Change description"
                  placeholder="Optional description · omit secrets"
                  maxLength={240}
                  disabled={busy}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
                    {preview.data?.timed_commit
                      ? "A snapshot will be taken. Confirm within 3 minutes or VyOS will revert."
                      : "Estimated changes. A snapshot will be taken. Automatic rollback is unavailable."}
                  </p>
                  <Button
                    disabled={
                      busy ||
                      !!error ||
                      preview.isFetching ||
                      !preview.data ||
                      preview.data.changes.every((c) => c.kind === "unchanged")
                    }
                    onClick={() =>
                      commit.mutate(note, {
                        onSuccess: () => {
                          setNote("");
                          setOpen(false);
                        },
                      })
                    }
                  >
                    {busy
                      ? "Applying…"
                      : preview.data?.timed_commit
                        ? "Apply temporarily"
                        : "Apply and save"}
                  </Button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
