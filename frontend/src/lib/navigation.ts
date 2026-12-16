import {
  Archive,
  LayoutDashboard,
  Network,
  Route,
  Shield,
  ArrowLeftRight,
  Server,
  Globe,
  Settings,
  Activity,
  KeyRound,
  ToggleLeft,
  ScrollText,
  ClipboardList,
  ShieldAlert,
  Waves,
  ShieldCheck,
  Radio,
} from "lucide-react";

export const adguard = {
  to: "/adguard",
  icon: ShieldCheck,
  label: "AdGuard Home",
};

export const navGroups = [
  {
    label: "Overview",
    items: [
      { to: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
      { to: "/devices", icon: Server, label: "Devices" },
      { to: "/connections", icon: Activity, label: "Connections" },
    ],
  },
  {
    label: "Network",
    items: [
      { to: "/interfaces", icon: Network, label: "Interfaces" },
      { to: "/routing", icon: Route, label: "Routing" },
      { to: "/nat", icon: ArrowLeftRight, label: "NAT" },
      { to: "/dhcp", icon: Server, label: "DHCP" },
      { to: "/dns", icon: Globe, label: "DNS" },
      { to: "/vpn", icon: KeyRound, label: "VPN" },
    ],
  },
  {
    label: "Security",
    items: [
      { to: "/firewall", icon: Shield, label: "Firewall" },
      { to: "/ids", icon: ShieldAlert, label: "IDS Alerts" },
    ],
  },
  {
    label: "Observability",
    items: [
      { to: "/flow", icon: Waves, label: "Flow" },
      { to: "/logs", icon: ScrollText, label: "Logs" },
      { to: "/diagnostics", icon: Radio, label: "Diagnostics" },
      { to: "/audit", icon: ClipboardList, label: "Audit Log" },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/services", icon: ToggleLeft, label: "Services" },
      { to: "/backups", icon: Archive, label: "Backups" },
      { to: "/system", icon: Settings, label: "System" },
    ],
  },
];

export const navItems = [...navGroups.flatMap((group) => group.items), adguard];
