import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase-client";
import { useMyChildren } from "@/lib/parent";
import { Empty, PageHeader, Panel } from "@/components/app/bits";
import { ChildCard, ContactCard } from "@/components/app/parent-ui";

export const Route = createFileRoute("/_authenticated/parent/children")({
  head: () => ({
    meta: [
      { title: "My Children – Bright Stop Tracker" },
      {
        name: "description",
        content: "Profiles, bus details and boarding history for your children.",
      },
    ],
  }),
  component: Children,
});

function History({ studentId }: { studentId: string }) {
  const { data } = useQuery({
    queryKey: ["boarding-history", studentId],
    queryFn: async () =>
      (
        await supabase
          .from("boarding_events")
          .select("*")
          .eq("student_id", studentId)
          .order("occurred_at", { ascending: false })
          .limit(10)
      ).data ?? [],
  });
  return (
    <Panel>
      <h3 className="mb-2 font-semibold">Boarding history</h3>
      <ul className="space-y-2 text-sm">
        {(data ?? []).map((e) => (
          <li key={e.id} className="flex justify-between">
            <span className="capitalize">
              {e.event} <span className="text-xs text-muted-foreground">({e.method})</span>
            </span>
            <span className="text-muted-foreground">
              {new Date(e.occurred_at).toLocaleString("en-IN", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </span>
          </li>
        ))}
        {data?.length === 0 && <li className="text-muted-foreground">No boarding records yet.</li>}
      </ul>
    </Panel>
  );
}

function Children() {
  const { data: kids, isLoading } = useMyChildren();
  if (isLoading) return null;
  return (
    <div>
      <PageHeader title="My children" subtitle="Each child is tracked individually." />
      {!kids?.length && <Empty>No children linked yet.</Empty>}
      <div className="space-y-8">
        {kids?.map((c) => (
          <div key={c.id} className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <ChildCard child={c} />
            </div>
            <ContactCard child={c} />
            <div className="lg:col-span-3">
              <History studentId={c.id} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
