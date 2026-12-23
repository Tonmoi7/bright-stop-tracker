import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Bell, CheckCheck, Siren } from "lucide-react";
import { supabase } from "@/lib/supabase-client";
import { Empty, PageHeader, Panel, timeAgo } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/parent/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications – Bright Stop Tracker" },
      { name: "description", content: "All bus and boarding alerts for your children." },
    ],
  }),
  component: Notifications,
});

function Notifications() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["notifications", "all"],
    queryFn: async () =>
      (
        await supabase
          .from("notifications")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100)
      ).data ?? [],
  });
  async function markAll() {
    const { data: u } = await supabase.auth.getUser();
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", u.user!.id)
      .is("read_at", null);
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }
  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Live alerts arrive here instantly."
        action={
          <Button variant="outline" size="sm" onClick={markAll}>
            <CheckCheck />
            Mark all read
          </Button>
        }
      />
      {data?.length === 0 && <Empty>No notifications yet.</Empty>}
      <div className="space-y-2">
        {data?.map((n) => {
          const icon =
            n.severity === "critical" ? (
              <Siren />
            ) : n.severity === "warning" ? (
              <AlertTriangle />
            ) : (
              <Bell />
            );
          const tone =
            n.severity === "critical"
              ? "bg-destructive/15 text-destructive"
              : n.severity === "warning"
                ? "bg-warning/20 text-warning-foreground dark:text-warning"
                : "bg-primary-soft text-primary";
          return (
            <Panel
              key={n.id}
              className={cn("flex gap-3 p-3 sm:p-4", !n.read_at && "border-primary/40")}
            >
              <div
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5",
                  tone,
                )}
              >
                {icon}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2">
                  <span className="font-semibold">{n.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {timeAgo(n.created_at)}
                  </span>
                </div>
                {n.body && <p className="text-sm text-muted-foreground">{n.body}</p>}
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
