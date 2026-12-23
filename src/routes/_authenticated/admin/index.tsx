import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AlertTriangle, Bus, CheckCircle2, IdCard, Radar, Siren, UserX, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { useSchool, useSchoolId } from "@/lib/admin";
import { PageHeader, Panel, Stat, timeAgo } from "@/components/app/bits";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({
    meta: [
      { title: "Transport Dashboard – Bright Stop Tracker" },
      { name: "description", content: "Today's transport at a glance." },
    ],
  }),
  component: AdminHome,
});

function AdminHome() {
  const sid = useSchoolId();
  const school = useSchool().data;
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin-stats", sid],
    enabled: !!sid,
    refetchInterval: 10000,
    queryFn: async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const { data: buses } = await supabase.from("buses").select("id").eq("school_id", sid!);
      const busIds = (buses ?? []).map((b) => b.id);
      const [students, trips, alerts] = await Promise.all([
        supabase
          .from("students")
          .select("id", { count: "exact", head: true })
          .eq("school_id", sid!),
        busIds.length
          ? supabase
              .from("trips")
              .select("id, ended_at, driver_id")
              .in("bus_id", busIds)
              .gte("started_at", start.toISOString())
          : Promise.resolve({
              data: [] as { id: string; ended_at: string | null; driver_id: string }[],
            }),
        supabase
          .from("alerts")
          .select("*, bus:buses(bus_number)")
          .eq("school_id", sid!)
          .eq("resolved", false)
          .order("created_at", { ascending: false })
          .limit(10),
      ]);
      const t = trips.data ?? [];
      const ev = t.length
        ? ((
            await supabase
              .from("boarding_events")
              .select("event, student_id")
              .in(
                "trip_id",
                t.map((x) => x.id),
              )
          ).data ?? [])
        : [];
      return {
        students: students.count ?? 0,
        buses: busIds.length,
        activeDrivers: new Set(t.filter((x) => !x.ended_at).map((x) => x.driver_id)).size,
        onRoute: t.filter((x) => !x.ended_at).length,
        completed: t.filter((x) => x.ended_at).length,
        boarded: new Set(ev.filter((e) => e.event === "boarded").map((e) => e.student_id)).size,
        absent: new Set(ev.filter((e) => e.event === "absent").map((e) => e.student_id)).size,
        alerts: alerts.data ?? [],
      };
    },
  });

  useEffect(() => {
    if (!sid) return;
    const ch = supabase
      .channel(`alerts-${sid}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "alerts", filter: `school_id=eq.${sid}` },
        (p) => {
          const a = p.new as { kind: string; message: string };
          (a.kind === "sos" ? toast.error : toast.warning)(
            a.kind === "sos" ? "EMERGENCY SOS" : `Alert: ${a.kind}`,
            { description: a.message },
          );
          qc.invalidateQueries({ queryKey: ["admin-stats"] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [sid, qc]);

  async function resolve(id: string) {
    await supabase.from("alerts").update({ resolved: true }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["admin-stats"] });
  }

  return (
    <div>
      <PageHeader
        title={school?.name ?? "Dashboard"}
        subtitle="Today's transport overview"
        action={
          <Button asChild>
            <Link to="/admin/live">
              <Radar />
              Live monitoring
            </Link>
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total students" value={data?.students ?? "–"} icon={<Users />} />
        <Stat label="Total buses" value={data?.buses ?? "–"} icon={<Bus />} />
        <Stat
          label="Active drivers"
          value={data?.activeDrivers ?? "–"}
          icon={<IdCard />}
          tone="success"
        />
        <Stat label="Buses on route" value={data?.onRoute ?? "–"} icon={<Radar />} tone="success" />
        <Stat
          label="Students boarded"
          value={data?.boarded ?? "–"}
          icon={<CheckCircle2 />}
          tone="success"
        />
        <Stat label="Students absent" value={data?.absent ?? "–"} icon={<UserX />} tone="warning" />
        <Stat label="Completed trips" value={data?.completed ?? "–"} icon={<CheckCircle2 />} />
        <Stat
          label="Open alerts"
          value={data?.alerts.length ?? "–"}
          icon={<Siren />}
          tone="destructive"
        />
      </div>
      <Panel className="mt-5">
        <h3 className="mb-3 font-semibold">Emergency & safety alerts</h3>
        {data?.alerts.length === 0 && <p className="text-sm text-muted-foreground">All clear.</p>}
        <ul className="divide-y">
          {data?.alerts.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-2.5">
              <div
                className={`flex size-9 items-center justify-center rounded-lg ${a.kind === "sos" ? "bg-destructive/15 text-destructive" : "bg-warning/20 text-warning-foreground dark:text-warning"}`}
              >
                {a.kind === "sos" ? (
                  <Siren className="size-4" />
                ) : (
                  <AlertTriangle className="size-4" />
                )}
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold uppercase">
                  {a.kind} · {a.bus?.bus_number}
                </div>
                <div className="text-xs text-muted-foreground">
                  {a.message} · {timeAgo(a.created_at)}
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => resolve(a.id)}>
                Resolve
              </Button>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
