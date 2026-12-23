import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase-client";
import { Empty, PageHeader, Panel, timeAgo } from "@/components/app/bits";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/super/support")({
  head: () => ({
    meta: [
      { title: "Support – Super Admin" },
      { name: "description", content: "Support requests and complaints." },
    ],
  }),
  component: Support,
});

function Support() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["support"],
    queryFn: async () =>
      (
        await supabase
          .from("support_requests")
          .select("*, school:schools(name)")
          .order("created_at", { ascending: false })
      ).data ?? [],
  });
  async function close(id: string) {
    await supabase.from("support_requests").update({ status: "closed" }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["support"] });
  }
  return (
    <div>
      <PageHeader title="Support requests" />
      {data?.length === 0 && <Empty>No requests.</Empty>}
      <div className="space-y-2">
        {data?.map((r) => (
          <Panel key={r.id} className="flex items-start justify-between gap-3">
            <div>
              <div className="font-semibold">{r.subject}</div>
              <div className="text-xs text-muted-foreground">
                {r.school?.name} · {r.kind} · {timeAgo(r.created_at)}
              </div>
              <p className="mt-1 text-sm">{r.message}</p>
            </div>
            {r.status === "open" ? (
              <Button size="sm" variant="outline" onClick={() => close(r.id)}>
                Close
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">closed</span>
            )}
          </Panel>
        ))}
      </div>
    </div>
  );
}
