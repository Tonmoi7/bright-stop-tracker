import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Building2, LayoutDashboard, LifeBuoy, ScrollText } from "lucide-react";
import { AppShell, type NavItem } from "@/components/app/AppShell";

export const Route = createFileRoute("/_authenticated/super")({
  head: () => ({
    meta: [
      { title: "Super Admin – Bright Stop Tracker" },
      { name: "description", content: "Platform administration." },
    ],
  }),
  component: () => (
    <AppShell role="super_admin" nav={NAV}>
      <Outlet />
    </AppShell>
  ),
});

const NAV: NavItem[] = [
  { to: "/super", label: "Overview", icon: <LayoutDashboard />, exact: true },
  { to: "/super/schools", label: "Schools", icon: <Building2 /> },
  { to: "/super/support", label: "Support", icon: <LifeBuoy /> },
  { to: "/super/audit", label: "Audit", icon: <ScrollText /> },
];
