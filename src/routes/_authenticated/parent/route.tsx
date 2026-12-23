import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Bell, Home, MapPin, User, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { ChildCtx } from "@/lib/parent";

export const Route = createFileRoute("/_authenticated/parent")({
  head: () => ({
    meta: [
      { title: "Parent – Bright Stop Tracker" },
      { name: "description", content: "Track your child's school bus live." },
    ],
  }),
  component: ParentLayout,
});

const NAV: NavItem[] = [
  { to: "/parent", label: "Home", icon: <Home />, exact: true },
  { to: "/parent/track", label: "Live", icon: <MapPin /> },
  { to: "/parent/children", label: "Children", icon: <Users /> },
  { to: "/parent/notifications", label: "Alerts", icon: <Bell /> },
  { to: "/parent/profile", label: "Profile", icon: <User /> },
];

function ParentLayout() {
  const [selected, setSelected] = useState<string | null>(null);
  const qc = useQueryClient();
  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      channel = supabase
        .channel(`notif-${data.user.id}-${Math.random().toString(36).slice(2)}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${data.user.id}`,
          },
          (p) => {
            const n = p.new as { title: string; body: string | null; severity: string };
            (n.severity === "critical"
              ? toast.error
              : n.severity === "warning"
                ? toast.warning
                : toast.info)(n.title, { description: n.body ?? undefined });
            qc.invalidateQueries({ queryKey: ["notifications"] });
            qc.invalidateQueries({ queryKey: ["boarding-today"] });
          },
        )
        .subscribe();
    });
    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [qc]);
  return (
    <ChildCtx.Provider value={{ selected, setSelected }}>
      <AppShell role="parent" nav={NAV}>
        <Outlet />
      </AppShell>
    </ChildCtx.Provider>
  );
}
