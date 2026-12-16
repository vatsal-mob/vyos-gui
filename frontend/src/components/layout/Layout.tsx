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
    <div className="flex h-dvh overflow-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-card focus:p-3"
      >
        Skip to content
      </a>
      {!collapsed && (
        <div className="hidden lg:flex">
          <Sidebar />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center bg-card border-b border-border">
          <button
            className="hidden lg:block p-3"
            aria-label="Toggle sidebar"
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft size={18} />
          </button>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger
              aria-label="Open navigation"
              className="p-3 lg:hidden"
            >
              <Menu size={20} />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 bg-black/60 z-40" />
              <Dialog.Content
                aria-describedby={undefined}
                className="fixed inset-y-0 left-0 z-50"
              >
                <Dialog.Title className="sr-only">Navigation</Dialog.Title>
                <Sidebar />
                <Dialog.Close
                  aria-label="Close navigation"
                  className="absolute top-0 right-0 p-3 bg-card"
                >
                  <X size={18} />
                </Dialog.Close>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <div className="flex-1 min-w-0">
            <Topbar />
          </div>
        </div>
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 overflow-auto p-3 sm:p-6 pb-20"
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
