import { useState, useEffect, useCallback } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { navItems, adguard } from "../../lib/navigation";
import { useAdGuardStatus } from "../../hooks/useVyos";
import { useThemeStore } from "../../store/theme";

type PaletteItem = { id: string; label: string; sublabel?: string } & (
  | { path: string }
  | { action: () => void }
);

function buildItems(
  qc: ReturnType<typeof useQueryClient>,
  items: PaletteItem[],
) {
  // Interfaces from query cache
  const ifaces = qc.getQueryData<{ name: string; description?: string }[]>([
    "interfaces",
  ]);
  if (Array.isArray(ifaces)) {
    for (const iface of ifaces) {
      items.push({
        id: `iface-${iface.name}`,
        label: iface.name,
        sublabel: iface.description ?? "Interface",
        path: `/interfaces/${encodeURIComponent(iface.name)}`,
      });
    }
  }

  // DHCP leases from query cache
  const leases = qc.getQueryData<{ ip: string; hostname?: string }[]>([
    "dhcp",
    "leases",
  ]);
  if (Array.isArray(leases)) {
    for (const lease of leases) {
      items.push({
        id: `lease-${lease.ip}`,
        label: lease.ip,
        sublabel: lease.hostname ?? "DHCP Lease",
        path: "/dhcp",
      });
    }
  }

  // Routes from query cache
  const routes = qc.getQueryData<{ prefix: string; nexthop?: string }[]>([
    "routing",
    "static",
  ]);
  if (Array.isArray(routes)) {
    for (const route of routes) {
      items.push({
        id: `route-${route.prefix}-${route.nexthop ?? ""}`,
        label: route.prefix,
        sublabel: "Static Route",
        path: "/routing",
      });
    }
  }

  return items;
}

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, select] = useState(0);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: adguardStatus } = useAdGuardStatus();
  const toggleTheme = useThemeStore((state) => state.toggle);
  const { theme } = useThemeStore();

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "k") {
      e.preventDefault();
      setOpen((o) => !o);
      setQuery("");
      select(0);
    }
  }, []);

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const items = open
    ? buildItems(qc, [
        {
          id: "action-theme",
          label:
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
          action: toggleTheme,
        },
        {
          id: "action-refresh",
          label: "Refresh current page data",
          action: () => void qc.invalidateQueries({ type: "active" }),
        },
        ...navItems
          .filter((item) => item !== adguard || adguardStatus?.configured)
          .map(({ label, to }) => ({ id: to, label, path: to })),
      ])
    : [];
  const filtered = query.trim()
    ? items.filter(
        (item) =>
          item.label.toLowerCase().includes(query.toLowerCase()) ||
          (item.sublabel ?? "").toLowerCase().includes(query.toLowerCase()),
      )
    : items.slice(0, 12);

  function handleSelect(item: PaletteItem) {
    if ("path" in item) navigate(item.path);
    else item.action();
    setOpen(false);
    setQuery("");
    select(0);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
        aria-label="Open command palette"
        title="Command palette (Ctrl+K)"
      >
        <Search size={16} />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/60 z-50 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[18%] z-50 w-full max-w-md -translate-x-1/2 rounded border border-border bg-card shadow-2xl shadow-black/60 overflow-hidden"
        >
          <Dialog.Title className="sr-only">Command Palette</Dialog.Title>
          {/* Top accent */}
          <div className="h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
          <div className="flex items-center border-b border-border px-4 py-2.5 gap-3">
            <Search className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
            <input
              role="combobox"
              aria-label="Search commands"
              aria-expanded={open}
              aria-controls="command-results"
              aria-activedescendant={
                filtered[selected] ? `command-${selected}` : undefined
              }
              onKeyDown={(event) => {
                if (event.key === "Enter" && filtered[selected]) {
                  event.preventDefault();
                  handleSelect(filtered[selected]);
                }
                if (
                  (event.key === "ArrowDown" || event.key === "ArrowUp") &&
                  filtered.length
                ) {
                  event.preventDefault();
                  const index =
                    (selected +
                      (event.key === "ArrowDown" ? 1 : -1) +
                      filtered.length) %
                    filtered.length;
                  select(index);
                  document
                    .getElementById(`command-${index}`)
                    ?.scrollIntoView({ block: "nearest" });
                }
              }}
              className="flex-1 bg-transparent text-sm font-mono outline-none placeholder:text-muted-foreground/40"
              placeholder="Search pages, interfaces, routes…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                select(0);
              }}
            />
            <kbd className="hidden sm:inline-flex h-5 select-none items-center gap-1 rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground/60">
              ESC
            </kbd>
          </div>
          <ul
            id="command-results"
            role="listbox"
            aria-label="Commands"
            className="max-h-64 overflow-y-auto py-1"
          >
            {filtered.length === 0 && (
              <li className="px-4 py-3 text-xs font-mono text-muted-foreground">
                No results found.
              </li>
            )}
            {filtered.map((item, index) => (
              <li
                key={item.id}
                id={`command-${index}`}
                role="option"
                aria-selected={index === selected}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  className={`flex w-full items-center gap-3 px-4 py-2 hover:bg-accent text-left ${index === selected ? "bg-accent" : ""}`}
                  onClick={() => handleSelect(item)}
                >
                  <span className="text-xs font-mono font-medium text-foreground">
                    {item.label}
                  </span>
                  {item.sublabel && (
                    <span className="text-2xs font-mono text-muted-foreground">
                      {item.sublabel}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
