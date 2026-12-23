import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase-client";
import { useBuses, useRoutes, useSchool, useSchoolId } from "@/lib/admin";
import { isGpsStale } from "@/lib/status";
import { BusMap } from "@/components/app/BusMap";
import { PageHeader, Panel, StatusBadge, timeAgo } from "@/components/app/bits";

export const Route = createFileRoute("/_authenticated/admin/live")({
  head: () => ({
    meta: [
      { title: "Live Monitoring – Bright Stop Tracker" },
      { name: "description", content: "All buses on the map in real time." },
    ],
  }),
  component: Live,
});

function Live() {
  const sid = useSchoolId();
  const school = useSchool().data;
  const buses = useBuses(sid).data ?? [];
  const routes = useRoutes(sid).data ?? [];
  const { data: trips } = useQuery({
    queryKey: ["live-trips", sid, buses.length],
    enabled: buses.length > 0,
    refetchInterval: 4000,
    queryFn: async () =>
      (
        await supabase
          .from("trips")
          .select("*")
          .in(
            "bus_id",
            buses.map((b) => b.id),
          )
          .is("ended_at", null)
      ).data ?? [],
  });
  const live = (trips ?? []).filter((t) => t.last_lat != null);
  return (
    <div>
      <PageHeader
        title="Live monitoring"
        subtitle={`${live.length} of ${buses.length} buses sharing location`}
      />
      <BusMap
        className="h-[60vh]"
        follow={false}
        stops={routes.flatMap((r) => r.stops)}
        school={school ? { lat: school.lat, lng: school.lng, name: school.name } : null}
        buses={live.map((t) => ({
          id: t.bus_id,
          label: buses.find((b) => b.id === t.bus_id)?.bus_number ?? "",
          lat: t.last_lat!,
          lng: t.last_lng!,
          heading: t.last_heading,
          stale: isGpsStale(t.last_update_at),
        }))}
      />
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {buses.map((b) => {
          const t = trips?.find((x) => x.bus_id === b.id);
          return (
            <Panel key={b.id} className="flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold">
                  {b.bus_number}{" "}
                  <span className="text-xs text-muted-foreground">{b.registration_number}</span>
                </div>
                <div className="text-xs text-muted-foreground">
                  {b.route?.name}{" "}
                  {t && `· ${Math.round(t.last_speed ?? 0)} km/h · ${timeAgo(t.last_update_at)}`}
                </div>
                {t && isGpsStale(t.last_update_at) && (
                  <div className="text-xs font-semibold text-warning-foreground dark:text-warning">
                    GPS not updating
                  </div>
                )}
              </div>
              <StatusBadge status={t?.status ?? "not_started"} />
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
