import CommandPalette from "../shared/CommandPalette";
import Notifications from "../dashboard/Notifications";
import { useReachable } from "../../hooks/useVyos";
import { useAuthStore } from "../../store/auth";
import { useThemeStore } from "../../store/theme";
import { useLocation } from "react-router-dom";
import { useLive } from "../../hooks/useMonitoring";
import { navItems } from "../../lib/navigation";
import { useNavigation } from "../../store/navigation";
import { Moon, Star, Sun, User } from "lucide-react";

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
    <header className="flex h-12 items-center justify-between border-b border-border bg-card px-2 sm:px-5 shrink-0">
      <div>
        {current && (
          <button
            aria-label={`Favorite ${current.label}`}
            aria-pressed={favorite}
            onClick={() => toggleFavorite(pathname)}
            className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <Star size={16} fill={favorite ? "currentColor" : "none"} />
          </button>
        )}
      </div>

      {/* Right side — status + user + theme */}
      <div className="flex items-center gap-3">
        {/* Router connection status */}
        {reachable !== null && (
          <div
            className={`flex items-center gap-1.5 rounded px-2 py-0.5 text-2xs font-mono font-medium border ${
              reachable
                ? "text-success border-success/20 bg-success/5"
                : "text-destructive border-destructive/20 bg-destructive/5"
            }`}
          >
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                reachable ? "bg-success status-dot-live" : "bg-destructive"
              }`}
            />
            {reachable ? "Connected" : "Unreachable"}
          </div>
        )}

        {/* Username */}
        {username && (
          <div className="hidden sm:flex items-center gap-1.5 text-2xs font-mono text-muted-foreground">
            <User className="h-3 w-3" />
            {username}
          </div>
        )}

        <CommandPalette />
        <Notifications />
        {/* Divider */}
        <div className="h-4 w-px bg-border" />

        {/* Theme toggle */}
        <button
          onClick={toggle}
          className="flex items-center justify-center rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
          title={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
        >
          {theme === "dark" ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </header>
  );
}
