import { useQueryClient } from "@tanstack/react-query";
import { NavLink, useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight, LogOut } from "lucide-react";
import { adguard, navGroups, navItems } from "../../lib/navigation";
import { useNavigation } from "../../store/navigation";
import { cn } from "../../lib/utils";
import api from "../../api/client";
import { useAuthStore } from "../../store/auth";
import { useAdGuardStatus } from "../../hooks/useVyos";

export default function Sidebar() {
  const queryClient = useQueryClient();
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const { data: adguardStatus } = useAdGuardStatus();
  const adguardConfigured = adguardStatus?.configured ?? false;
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
    { label: "Recent pages", items: saved(recent) },
  ].filter((group) => group.items.length);

  async function handleLogout() {
    await api.post("/auth/logout").catch(() => {});
    queryClient.clear();
    logout();
    navigate("/login");
  }

  return (
    <aside className="flex h-full w-56 flex-col bg-card border-r border-border">
      {/* Logo */}
      <div className="flex h-12 items-center gap-2 px-4 border-b border-border">
        <div className="flex items-center justify-center w-6 h-6 bg-primary/10 border border-primary/30 rounded-sm">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path
              d="M2 2L6 10L10 2"
              stroke="hsl(199,95%,52%)"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div className="flex items-baseline gap-0.5">
          <span className="font-display text-sm font-semibold tracking-tight text-primary">
            VyOS
          </span>
          <span className="font-display text-sm font-light tracking-tight text-muted-foreground/70">
            GUI
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto py-2">
        {groups.map(({ label: group, items }, index) => {
          const expanded = !collapsed.includes(group);
          const Chevron = expanded ? ChevronDown : ChevronRight;
          return (
            <section
              key={group}
              className={cn("px-2", index > 0 && "sidebar-group")}
            >
              <button
                className="section-label flex w-full items-center justify-between px-2 py-1.5"
                aria-expanded={expanded}
                onClick={() => toggleGroup(group)}
              >
                {group}
                <Chevron aria-hidden size={13} />
              </button>
              {expanded &&
                items.map(({ to, icon: Icon, label }) => (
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
                        "nav-link flex items-center gap-2.5 rounded px-2 py-1.5 text-xs font-medium",
                        isActive
                          ? "nav-item-active bg-primary/8 text-primary"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground",
                      )
                    }
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {label}
                  </NavLink>
                ))}
            </section>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-border p-2">
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-destructive transition-all duration-150"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
