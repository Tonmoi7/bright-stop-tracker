import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase-client";
import { PageHeader, Panel } from "@/components/app/bits";

export const Route = createFileRoute("/_authenticated/super/audit")({
  head: () => ({
    meta: [
      { title: "Audit Log – Super Admin" },
      { name: "description", content: "Sensitive actions across the platform." },
    ],
  }),
  component: Audit,
});

function Audit() {
  const { data } = useQuery({
    queryKey: ["audit"],
    queryFn: async () =>
      (
        await supabase
          .from("audit_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200)
      ).data ?? [],
  });
  return (
    <div>
      <PageHeader title="Audit log" subtitle="Trips, boarding, SOS, staff and guardian changes." />
      <Panel className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-1">When</th>
              <th>Action</th>
              <th>Entity</th>
              <th>Actor</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((a) => (
              <tr key={a.id} className="border-t">
                <td className="whitespace-nowrap py-1.5">
                  {new Date(a.created_at).toLocaleString("en-IN")}
                </td>
                <td className="font-medium">{a.action}</td>
                <td className="text-muted-foreground">
                  {a.entity} {a.entity_id?.slice(0, 8)}
                </td>
                <td className="text-muted-foreground">{a.actor_id?.slice(0, 8)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
