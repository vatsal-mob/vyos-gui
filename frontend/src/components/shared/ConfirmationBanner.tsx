import { useConfirmation } from "../../hooks/useConfirmation";
import { message } from "../../hooks/usePendingChanges";
import { Button } from "../ui/button";

const outcomes: Record<string, string> = {
  saved: "Confirmed and saved.",
  confirmed_unsaved:
    "Confirmed, but save was not verified. Check the router before saving.",
  rolled_back: "Rollback verified. The original configuration is running.",
  original_verified:
    "Original configuration verified. No save was made by the GUI.",
};

export default function ConfirmationBanner({
  status,
}: {
  status: ReturnType<typeof useConfirmation>;
}) {
  const { info, seconds, terminal, decide, dismiss, offline } = status;
  if (!info?.snapshot) return null;
  const active = info.state === "awaiting_confirmation";
  const closing = seconds <= info.margin;
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const ready = !!info.ready && !offline && !closing;
  const help = offline
    ? "Connection lost. Confirmation is disabled until the router can be verified."
    : (info.reason ??
      (info.state === "awaiting_rollback"
        ? "Confirmation cancelled. Waiting for the router to revert."
        : !active
          ? "Result uncertain. Check the router before any further changes."
          : closing
            ? "Confirmation window closed. Waiting for rollback verification."
            : ready
              ? "SSH and API verified. Confirm to keep these changes or let the router roll back."
              : "Checking router connectivity and running configuration…"));
  return (
    <aside
      className="border-t border-border bg-card p-3 sm:px-4"
      aria-label="Timed configuration"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-[260px] space-y-1">
          <div className="font-display text-[0.8125rem] font-semibold">
            Recovery snapshot #{info.snapshot}
            {!terminal && (
              <span className="ml-3 font-mono font-semibold text-warning" role="timer">
                {time}
              </span>
            )}
          </div>
          <p role="status" className="text-[0.8125rem] leading-relaxed">
            {terminal ? outcomes[info.state] : help}
          </p>
          {decide.error && !terminal && (
            <p role="alert" className="text-[0.8125rem] text-destructive">
              {message(decide.error)}
            </p>
          )}
        </div>
        {terminal ? (
          <Button variant="outline" onClick={dismiss}>
            Dismiss
          </Button>
        ) : (
          active && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={decide.isPending || offline || !seconds}
                onClick={() => decide.mutate("cancel")}
              >
                Let it roll back
              </Button>
              <Button
                disabled={decide.isPending || !ready}
                onClick={() => decide.mutate("confirm")}
              >
                Confirm and save
              </Button>
            </div>
          )
        )}
      </div>
    </aside>
  );
}
