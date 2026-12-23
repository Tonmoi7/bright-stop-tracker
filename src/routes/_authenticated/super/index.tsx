import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, Bus, IndianRupee, Radar, Users } from "lucide-react";
import { supabase } from "@/lib/supabase-client";
import { planPrice } from "@/lib/status";
import { WhatsappSetup } from "@/components/app/WhatsappControls";
import { PageHeader, Panel, Stat } from "@/components/app/bits";

export const Route = createFileRoute("/_authenticated/super/")({
  head: () => ({
    meta: [
      { title: "Platform Overview – Super Admin" },
      { name: "description", content: "Platform-wide statistics." },
    ],
  }),
  component: Overview,
});

function Overview() {
  const { data } = useQuery({
    queryKey: ["platform-stats"],
    queryFn: async () => {
      const [schools, students, buses, active] = await Promise.all([
        supabase.from("schools").select("id, name, plan, billing_cycle, status"),
        supabase.from("students").select("school_id"),
        supabase.from("buses").select("id", { count: "exact", head: true }),
        supabase.from("trips").select("id", { count: "exact", head: true }).is("ended_at", null),
      ]);
      const counts = new Map<string, number>();
      (students.data ?? []).forEach((s) =>
        counts.set(s.school_id, (counts.get(s.school_id) ?? 0) + 1),
      );
      const mrr = (schools.data ?? []).reduce(
        (sum, s) => sum + planPrice(s.plan, counts.get(s.id) ?? 0, "monthly"),
        0,
      );
      return {
        schools: schools.data ?? [],
        students: students.data?.length ?? 0,
        buses: buses.count ?? 0,
        active: active.count ?? 0,
        mrr,
        counts,
      };
    },
  });
  return (
    <div>
      <PageHeader title="Platform overview" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Schools" value={data?.schools.length ?? "–"} icon={<Building2 />} />
        <Stat label="Students" value={data?.students ?? "–"} icon={<Users />} />
        <Stat label="Buses" value={data?.buses ?? "–"} icon={<Bus />} />
        <Stat label="Trips live now" value={data?.active ?? "–"} icon={<Radar />} tone="success" />
        <Stat
          label="Est. monthly revenue"
          value={`₹${(data?.mrr ?? 0).toLocaleString("en-IN")}`}
          icon={<IndianRupee />}
          tone="warning"
        />
      </div>
      <Panel className="mt-4 overflow-x-auto">
        <h3 className="mb-2 font-semibold">Schools</h3>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-1">School</th>
              <th>Plan</th>
              <th>Students</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {data?.schools.map((s) => (
              <tr key={s.id} className="border-t">
                <td className="py-2">{s.name}</td>
                <td className="capitalize">
                  {s.plan} · {s.billing_cycle}
                </td>
                <td>{data.counts.get(s.id) ?? 0}</td>
                <td className="capitalize">{s.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      <div className="mt-4">
        <WhatsappSetup />
      </div>
    </div>
  );
}
