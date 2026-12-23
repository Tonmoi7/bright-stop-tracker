import { createFileRoute, Outlet } from "@tanstack/react-router";
import { History, LayoutDashboard, Map, User, Users } from "lucide-react";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { TrackerProvider } from "@/lib/driver";

export const Route = createFileRoute("/_authenticated/driver")({
  head: () => ({
    meta: [
      { title: "Driver – Bright Stop Tracker" },
      { name: "description", content: "Run your school bus trip and verify boarding." },
    ],
  }),
  component: () => (
    <TrackerProvider>
      <AppShell role="driver" nav={NAV}>
        <Outlet />
      </AppShell>
    </TrackerProvider>
  ),
});

const NAV: NavItem[] = [
  { to: "/driver", label: "Dashboard", icon: <LayoutDashboard />, exact: true },
  { to: "/driver/route-map", label: "My Route", icon: <Map /> },
  { to: "/driver/students", label: "Students", icon: <Users /> },
  { to: "/driver/history", label: "History", icon: <History /> },
  { to: "/driver/profile", label: "Profile", icon: <User /> },
];
