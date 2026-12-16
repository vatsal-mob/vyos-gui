import {
  createBrowserRouter,
  createRoutesFromElements,
  RouterProvider,
  Route,
  Navigate,
} from "react-router-dom";
import { Suspense, lazy } from "react";
import Login from "./pages/Login";
import { useAuthStore } from "./store/auth";
import Layout from "./components/layout/Layout";
import { PageError, PageSkeleton } from "./components/shared/PageBoundary";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Devices = lazy(() => import("./pages/Devices"));
const Interfaces = lazy(() => import("./pages/Interfaces"));
const InterfaceDetail = lazy(() => import("./pages/InterfaceDetail"));
const Routing = lazy(() => import("./pages/Routing"));
const Firewall = lazy(() => import("./pages/Firewall"));
const NAT = lazy(() => import("./pages/NAT"));
const DHCP = lazy(() => import("./pages/DHCP"));
const DNS = lazy(() => import("./pages/DNS"));
const VPN = lazy(() => import("./pages/VPN"));
const Diagnostics = lazy(() => import("./pages/Diagnostics"));
const System = lazy(() => import("./pages/System"));
const Services = lazy(() => import("./pages/Services"));
const Connections = lazy(() => import("./pages/Connections"));
const Logs = lazy(() => import("./pages/Logs"));
const Backups = lazy(() => import("./pages/Backups"));
const Audit = lazy(() => import("./pages/Audit"));
const IDS = lazy(() => import("./pages/IDS"));
const FlowAccounting = lazy(() => import("./pages/FlowAccounting"));
const AdGuard = lazy(() => import("./pages/AdGuard"));

function RequireAuth({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function wrap(element: React.ReactNode) {
  return <Suspense fallback={<PageSkeleton />}>{element}</Suspense>;
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route path="/login" element={<Login />} errorElement={<PageError />} />
      <Route
        path="/"
        errorElement={<PageError />}
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={wrap(<Dashboard />)} />
        <Route path="devices" element={wrap(<Devices />)} />
        <Route path="interfaces" element={wrap(<Interfaces />)} />
        <Route path="interfaces/:name" element={wrap(<InterfaceDetail />)} />
        <Route path="routing" element={wrap(<Routing />)} />
        <Route path="firewall" element={wrap(<Firewall />)} />
        <Route path="nat" element={wrap(<NAT />)} />
        <Route path="dhcp" element={wrap(<DHCP />)} />
        <Route path="dns" element={wrap(<DNS />)} />
        <Route path="vpn" element={wrap(<VPN />)} />
        <Route path="diagnostics" element={wrap(<Diagnostics />)} />
        <Route path="system" element={wrap(<System />)} />
        <Route path="services" element={wrap(<Services />)} />
        <Route path="connections" element={wrap(<Connections />)} />
        <Route path="logs" element={wrap(<Logs />)} />
        <Route path="backups" element={wrap(<Backups />)} />
        <Route path="audit" element={wrap(<Audit />)} />
        <Route path="ids" element={wrap(<IDS />)} />
        <Route path="flow" element={wrap(<FlowAccounting />)} />
        <Route path="adguard" element={wrap(<AdGuard />)} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </>,
  ),
);

export default function App() {
  return <RouterProvider router={router} />;
}
