import { createFileRoute } from "@tanstack/react-router";
import { Navigation } from "lucide-react";
import { useMyBus } from "@/lib/driver";
import { BusMap } from "@/components/app/BusMap";
import { Empty, PageHeader, Panel } from "@/components/app/bits";

export const Route = createFileRoute("/_authenticated/driver/route-map")({
  head: () => ({
    meta: [
      { title: "My Route – Bright Stop Tracker" },
      { name: "description", content: "Your stops, order and timings." },
    ],
  }),
  component: MyRoute,
});

function MyRoute() {
  const bus = useMyBus().data;
  if (!bus?.route) return <Empty>No route assigned.</Empty>;
  const stops = bus.route.stops ?? [];
  return (
    <div>
      <PageHeader
        title={bus.route.name}
        subtitle={`${stops.length} stops · ${bus.route.distance_km} km`}
      />
      <BusMap className="h-80" stops={stops} school={bus.school} />
      <div className="mt-4 space-y-2">
        {stops.map((s) => (
          <Panel key={s.id} className="flex items-center gap-3 p-3 sm:p-3">
            <div className="flex size-8 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">
              {s.seq}
            </div>
            <div className="flex-1">
              <div className="font-semibold">{s.name}</div>
              <div className="text-xs text-muted-foreground">
                Pickup {s.morning_time?.slice(0, 5)} · Drop {s.afternoon_time?.slice(0, 5)}
              </div>
            </div>
            <a
              className="text-primary"
              aria-label="Navigate"
              href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`}
              target="_blank"
              rel="noreferrer"
            >
              <Navigation className="size-5" />
            </a>
          </Panel>
        ))}
      </div>
    </div>
  );
}
