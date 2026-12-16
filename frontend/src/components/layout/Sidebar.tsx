import { useQueryClient } from "@tanstack/react-query";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight, LogOut } from "lucide-react";
import { adguard, navGroups, navItems } from "../../lib/navigation";
import { useNavigation } from "../../store/navigation";
import { cn } from "../../lib/utils";
import api from "../../api/client";
import { useAuthStore } from "../../store/auth";
import { useAdGuardStatus } from "../../hooks/useVyos";
import { useLive } from "../../hooks/useMonitoring";

export default function Sidebar() {
  const queryClient = useQueryClient();
  const logout = useAuthStore((s) => s.logout);
  const username = useAuthStore((s) => s.username);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { data: adguardStatus } = useAdGuardStatus();
  const adguardConfigured = adguardStatus?.configured ?? false;
  const cachedLive = useLive(false);
  const { favorites, recent, collapsed, toggleGroup } = useNavigation();
  const byPath = new Map(
    navItems
      .filter((item) => adguardConfigured || item !== adguard)
      .map((item) => [item.to, item]),
  );
  function saved(paths: string[]) {
    return paths.flatMap((path) => byPath.get(path) ?? []);
  }

  const groups = [
    { label: "Favorites", items: saved(favorites) },
    ...navGroups,
    { label: "Add-ons", items: adguardConfigured ? [adguard] : [] },
    {
      label: "Recent pages",
      items: saved(recent.filter((path) => path !== pathname)),
    },
  ].filter((group) => group.items.length);

  async function handleLogout() {
    await api.post("/auth/logout").catch(() => {});
    queryClient.clear();
    logout();
    navigate("/login");
  }

  const hostLabel = pathname !== "/dashboard" && cachedLive.data?.hostname
    ? `${cachedLive.data.hostname}${cachedLive.data.version ? ` / ${cachedLive.data.version}` : ""}`
    : "Single-router console";

  return (
    <aside className="flex h-full w-[232px] shrink-0 flex-col border-r border-rail-border bg-rail text-rail-foreground">
      <div className="flex h-[62px] items-center gap-2.5 border-b border-rail-border px-4 pr-9">
        <svg
          width="26"
          height="26"
          viewBox="0 0 26 26"
          fill="none"
          aria-hidden
          className="shrink-0"
        >
          <rect
            x="3"
            y="8"
            width="20"
            height="11"
            rx="2"
            stroke="hsl(var(--rail-muted))"
            strokeWidth="1.5"
          />
          <path
            d="M7 12v3M10.5 12v3M14 12v3M17.5 12v3"
            stroke="hsl(var(--orange))"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path
            d="M8 5l5 5 5-5"
            stroke="white"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className="min-w-0">
          <div className="truncate text-[14.5px] font-bold leading-tight text-white">
            VyOS GUI
          </div>
          <div className="mt-0.5 truncate font-mono text-[9.5px] font-medium text-rail-muted">
            {hostLabel}
          </div>
        </div>
      </div>

      <nav
        aria-label="Main navigation"
        className="flex-1 overflow-y-auto px-2 py-2"
      >
        {groups.map(({ label: group, items }) => {
          const expanded = !collapsed.includes(group);
          const Chevron = expanded ? ChevronDown : ChevronRight;
          return (
            <section key={group} className="mb-1 last:mb-0">
              <button
                className="flex w-full items-center justify-between rounded px-2 py-1.5 text-[11px] font-semibold text-rail-muted transition-colors hover:text-rail-foreground"
                aria-expanded={expanded}
                onClick={() => toggleGroup(group)}
              >
                <span>{group}</span>
                <span className="flex items-center gap-1 font-mono text-[9.5px] font-medium text-rail-port">
                  {items.length}
                  <Chevron aria-hidden size={11} />
                </span>
              </button>
              {expanded && (
                <div className="mt-0.5 space-y-0.5">
                  {items.map(({ to, icon: Icon, label }) => (
                    <NavLink
                      key={to}
                      to={to}
                      aria-label={
                        group === "Favorites" || group === "Recent pages"
                          ? `${group} · ${label}`
                          : undefined
                      }
                      className={({ isActive }) =>
                        cn(
                          "flex items-center gap-2 rounded px-2 py-1.5 text-[11.5px] leading-tight transition-colors",
                          isActive
                            ? "rail-link-active bg-rail-active font-semibold text-white"
                            : "text-rail-foreground/80 hover:bg-rail-hover hover:text-white",
                        )
                      }
                    >
                      <span className="rail-port" aria-hidden />
                      <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                      <span className="truncate">{label}</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </nav>

      <div className="border-t border-rail-border px-3 py-2.5">
        {username && (
          <div className="mb-1.5 truncate px-2 font-mono text-[9.5px] text-rail-muted">
            {username}
          </div>
        )}
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-[11.5px] font-medium text-rail-foreground/80 transition-colors hover:bg-rail-hover hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
