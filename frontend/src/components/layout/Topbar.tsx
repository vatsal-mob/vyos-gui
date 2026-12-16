import CommandPalette from "../shared/CommandPalette";
import Notifications from "../dashboard/Notifications";
import { useReachable } from "../../hooks/useVyos";
import { useAuthStore } from "../../store/auth";
import { useThemeStore } from "../../store/theme";
import { useLocation } from "react-router-dom";
import { useLive } from "../../hooks/useMonitoring";
import { navItems } from "../../lib/navigation";
import { useNavigation } from "../../store/navigation";
import { Moon, Star, Sun } from "lucide-react";
import { cn } from "../../lib/utils";

export default function Topbar() {
  const username = useAuthStore((s) => s.username);
  const { pathname } = useLocation();
  const dashboard = pathname === "/dashboard";
  const live = useLive(dashboard);
  const health = useReachable(!dashboard);
  const source = dashboard ? live : health;
  const reachable = source.isError ? false : (source.data?.reachable ?? null);
  const current = navItems.find((item) => item.to === pathname);
  const favorite = useNavigation((state) => state.favorites.includes(pathname));
  const toggleFavorite = useNavigation((state) => state.toggleFavorite);
  const { theme, toggle } = useThemeStore();
  return (
    <header className="flex h-14 min-w-0 flex-1 items-center justify-between gap-3 px-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-2 sm:gap-4">
        {current && (
          <div className="hidden min-w-0 items-center gap-2 text-[11.5px] text-muted-foreground md:flex">
            <span className="max-w-[160px] truncate font-semibold text-foreground">
              Router console
            </span>
            <span aria-hidden className="text-border">
              /
            </span>
            <span className="truncate">{current.label}</span>
          </div>
        )}
        <CommandPalette />
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {reachable !== null && (
          <div
            role="status"
            aria-label={reachable ? "Router connected" : "Router unreachable"}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded border px-2 text-[10.5px] font-semibold",
              reachable
                ? "border-success/30 bg-success/5 text-success"
                : "border-destructive/30 bg-destructive/5 text-destructive",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "state-mark",
                reachable ? "state-live" : "state-down",
              )}
            />
            <span className="hidden sm:inline">
              {reachable ? "Connected" : "Unreachable"}
            </span>
            {dashboard && reachable && live.data?.router_latency_ms != null && (
              <span className="hidden font-mono text-[9.5px] font-medium text-muted-foreground lg:inline">
                API {Math.round(live.data.router_latency_ms)} ms
              </span>
            )}
          </div>
        )}

        {current && (
          <button
            aria-label={`Favorite ${current.label}`}
            aria-pressed={favorite}
            onClick={() => toggleFavorite(pathname)}
            className="grid h-8 w-8 place-items-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Star size={15} fill={favorite ? "currentColor" : "none"} />
          </button>
        )}

        <Notifications />

        <button
          onClick={toggle}
          aria-label={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        {username && (
          <div className="ml-1 hidden items-center gap-2 border-l border-border pl-2 sm:flex">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-secondary font-mono text-[10px] font-semibold text-secondary-foreground">
              {username.slice(0, 1).toUpperCase()}
            </span>
            <span className="hidden max-w-[96px] truncate text-[11px] text-muted-foreground lg:block">
              {username}
            </span>
          </div>
        )}
      </div>
    </header>
  );
}
