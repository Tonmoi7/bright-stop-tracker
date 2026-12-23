import { createFileRoute, Outlet } from "@tanstack/react-router";
import { BarChart3, Bus, LayoutDashboard, Map, Radar, Settings, Users, IdCard } from "lucide-react";
import { AppShell, type NavItem } from "@/components/app/AppShell";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "School Admin – Bright Stop Tracker" },
      { name: "description", content: "Manage your school's transport." },
    ],
  }),
  component: () => (
    <AppShell role="school_admin" nav={NAV}>
      <Outlet />
    </AppShell>
  ),
});

const NAV: NavItem[] = [
  { to: "/admin", label: "Dashboard", icon: <LayoutDashboard />, exact: true },
  { to: "/admin/live", label: "Live", icon: <Radar /> },
  { to: "/admin/students", label: "Students", icon: <Users /> },
  { to: "/admin/buses", label: "Buses", icon: <Bus /> },
  { to: "/admin/routes", label: "Routes", icon: <Map /> },
  { to: "/admin/drivers", label: "Drivers", icon: <IdCard /> },
  { to: "/admin/reports", label: "Reports", icon: <BarChart3 /> },
  { to: "/admin/settings", label: "Settings", icon: <Settings /> },
];
