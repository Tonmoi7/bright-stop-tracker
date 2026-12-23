import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase-client";
import { useMyBus } from "@/lib/driver";
import { Empty, PageHeader, Panel, StatusBadge } from "@/components/app/bits";

export const Route = createFileRoute("/_authenticated/driver/history")({
  head: () => ({
    meta: [
      { title: "Trip History – Bright Stop Tracker" },
      { name: "description", content: "Your past trips." },
    ],
  }),
  component: History,
});

function History() {
  const bus = useMyBus().data;
  const { data } = useQuery({
    queryKey: ["trip-history", bus?.id],
    enabled: !!bus,
    queryFn: async () =>
      (
        await supabase
          .from("trips")
          .select("*, boarding_events(event)")
          .eq("bus_id", bus!.id)
          .order("started_at", { ascending: false })
          .limit(30)
      ).data ?? [],
  });
  return (
    <div>
      <PageHeader title="Trip history" />
      {data?.length === 0 && <Empty>No trips yet.</Empty>}
      <div className="space-y-2">
        {data?.map((t) => (
          <Panel key={t.id} className="flex items-center justify-between gap-3 p-3 sm:p-4">
            <div>
              <div className="font-semibold">
                {t.direction === "to_school" ? "Morning trip" : "Return trip"}
              </div>
              <div className="text-xs text-muted-foreground">
                {new Date(t.started_at).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
                {t.ended_at &&
                  ` – ${new Date(t.ended_at).toLocaleTimeString("en-IN", { timeStyle: "short" })}`}{" "}
                · {t.boarding_events.filter((e) => e.event === "boarded").length} boarded
              </div>
            </div>
            <StatusBadge status={t.status} />
          </Panel>
        ))}
      </div>
    </div>
  );
}
