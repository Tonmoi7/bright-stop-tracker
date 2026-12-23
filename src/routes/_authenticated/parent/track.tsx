import { createFileRoute } from "@tanstack/react-router";
import { useMyChildren, useSelectedChild } from "@/lib/parent";
import { Empty, Panel } from "@/components/app/bits";
import { ChildSelector, LiveMap, LiveMetrics } from "@/components/app/parent-ui";

export const Route = createFileRoute("/_authenticated/parent/track")({
  head: () => ({
    meta: [
      { title: "Live Tracking – Bright Stop Tracker" },
      { name: "description", content: "Follow your child's school bus on the map in real time." },
    ],
  }),
  component: Track,
});

function Track() {
  const { data: kids, isLoading } = useMyChildren();
  const { child, setSelected } = useSelectedChild(kids);
  if (isLoading) return null;
  if (!child) return <Empty>No children linked yet.</Empty>;
  return (
    <div>
      <ChildSelector items={kids!} selectedId={child.id} onSelect={setSelected} />
      <div className="relative">
        <LiveMap child={child} className="h-[calc(100vh-15rem)] min-h-96" />
        <Panel className="absolute inset-x-3 bottom-3 sm:left-auto sm:w-96">
          <div className="mb-2 text-sm font-semibold">
            {child.bus?.bus_number} · {child.full_name}
          </div>
          <LiveMetrics child={child} />
        </Panel>
      </div>
    </div>
  );
}
