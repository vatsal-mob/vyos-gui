import { useState, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Menu, X, PanelLeft } from "lucide-react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import CommitBanner from "../shared/CommitBanner";
import { navItems } from "../../lib/navigation";
import { useNavigation } from "../../store/navigation";
import PageBoundary from "../shared/PageBoundary";

export default function Layout() {
  const [open, setOpen] = useState(false);
  const [collapsed, collapse] = useState(false);
  const location = useLocation();
  const visit = useNavigation((state) => state.visit);
  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    if (navItems.some((item) => item.to === location.pathname))
      visit(location.pathname);
  }, [location.pathname, visit]);
  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded focus:border focus:border-border focus:bg-card focus:px-3 focus:py-2 focus:text-xs focus:font-semibold"
      >
        Skip to content
      </a>
      {!collapsed && (
        <div className="hidden lg:flex">
          <Sidebar />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center border-b border-border bg-card">
          <button
            className="ml-1.5 hidden h-9 w-9 place-items-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:grid"
            aria-label="Toggle sidebar"
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft size={17} />
          </button>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger
              aria-label="Open navigation"
              className="ml-1.5 grid h-9 w-9 place-items-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:hidden"
            >
              <Menu size={19} />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-[hsl(var(--overlay)/0.68)]" />
              <Dialog.Content
                aria-describedby={undefined}
                className="fixed inset-y-0 left-0 z-50 border-r border-rail-border"
              >
                <Dialog.Title className="sr-only">Navigation</Dialog.Title>
                <Sidebar />
                <Dialog.Close
                  aria-label="Close navigation"
                  className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded text-rail-muted transition-colors hover:bg-rail-hover hover:text-white"
                >
                  <X size={17} />
                </Dialog.Close>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <Topbar />
        </div>
        <main
          id="main-content"
          tabIndex={-1}
          className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 pb-20 sm:px-5 sm:py-5 lg:px-6"
        >
          <PageBoundary key={location.pathname}>
            <Outlet />
          </PageBoundary>
        </main>
        <CommitBanner />
      </div>
    </div>
  );
}
