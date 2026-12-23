import { Clock, Gauge, Navigation, Phone, Route as RouteIcon, WifiOff } from "lucide-react";
import { BusMap } from "@/components/app/BusMap";
import { Avatar, Panel, StatusBadge, timeAgo } from "@/components/app/bits";
import { etaMinutes, formatDistance, haversineM } from "@/lib/geo";
import { isGpsStale } from "@/lib/status";
import { boardingLabel, useBusTrip, useDriver, useTodayBoarding, type Child } from "@/lib/parent";
import { cn } from "@/lib/utils";

export function ChildSelector({
  items,
  selectedId,
  onSelect,
}: {
  items: Child[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  if (items.length < 2) return null;
  return (
    <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
      {items.map((c) => (
        <button
          key={c.id}
          onClick={() => onSelect(c.id)}
          className={cn(
            "flex shrink-0 items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-4 text-sm font-medium transition-colors",
            c.id === selectedId ? "border-primary bg-primary-soft text-primary" : "bg-card",
          )}
        >
          <Avatar name={c.full_name} path={c.photo_path} className="size-7 text-xs" />
          {c.full_name.split(" ")[0]}
        </button>
      ))}
    </div>
  );
}

export function useLive(child: Child | null) {
  const trip = useBusTrip(child?.bus?.id).data;
  const boarding = useTodayBoarding(child?.id).data ?? [];
  const last = boarding[0];
  const active = !!trip && !trip.ended_at;
  const bus =
    active && trip?.last_lat != null
      ? {
          lat: trip.last_lat,
          lng: trip.last_lng!,
          heading: trip.last_heading,
          speed: trip.last_speed,
        }
      : null;
  const toSchool = trip?.direction !== "from_school";
  const boardedNow = last?.event === "boarded";
  const target = !child ? null : toSchool ? (boardedNow ? child.school : child.pickup) : child.drop;
  const targetName = !child
    ? ""
    : toSchool
      ? boardedNow
        ? child.school?.name
        : child.pickup?.name
      : child.drop?.name;
  const dist = bus && target ? haversineM(bus, target) : null;
  const eta = dist != null ? etaMinutes(dist, bus?.speed) : null;
  const stale = active && isGpsStale(trip?.last_update_at);
  return { trip, active, bus, target, targetName, dist, eta, stale, last, boarding };
}

export function LiveMap({ child, className }: { child: Child; className?: string }) {
  const { bus, target, stale } = useLive(child);
  const stops = (child.bus?.route?.stops ?? []).map((s) => ({
    ...s,
    highlight: s.id === child.pickup_stop_id || s.id === child.drop_stop_id,
  }));
  return (
    <BusMap
      className={className}
      stops={stops}
      school={
        child.school
          ? { lat: child.school.lat, lng: child.school.lng, name: child.school.name }
          : null
      }
      buses={
        bus
          ? [
              {
                id: child.bus!.id,
                label: child.bus!.bus_number,
                lat: bus.lat,
                lng: bus.lng,
                heading: bus.heading,
                stale,
              },
            ]
          : []
      }
      target={target ? { lat: target.lat, lng: target.lng } : null}
    />
  );
}

export function LiveMetrics({ child }: { child: Child }) {
  const { trip, active, dist, eta, stale, targetName, bus } = useLive(child);
  const items = [
    { icon: <Clock />, label: "ETA", value: active && eta != null ? `${eta} min` : "—" },
    {
      icon: <RouteIcon />,
      label: "Distance",
      value: active && dist != null ? formatDistance(dist) : "—",
    },
    {
      icon: <Gauge />,
      label: "Speed",
      value: active && bus ? `${Math.round(bus.speed ?? 0)} km/h` : "—",
    },
    { icon: <Navigation />, label: "Updated", value: active ? timeAgo(trip?.last_update_at) : "—" },
  ];
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge
          status={
            active ? trip?.status : trip?.status === "completed" ? "completed" : "not_started"
          }
        />
        {active && targetName && (
          <span className="text-xs text-muted-foreground">to {targetName}</span>
        )}
      </div>
      {stale && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-warning/15 px-3 py-2 text-xs font-medium text-warning-foreground dark:text-warning">
          <WifiOff className="size-4" />
          GPS signal lost — last seen {timeAgo(trip?.last_update_at)}
        </div>
      )}
      {trip?.delay_reason && active && (
        <div className="mt-3 rounded-xl bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
          Delay: {trip.delay_reason}
        </div>
      )}
      <div className="mt-3 grid grid-cols-4 gap-2">
        {items.map((i) => (
          <div key={i.label} className="rounded-xl bg-muted p-2.5 text-center">
            <div className="mx-auto flex justify-center text-primary [&_svg]:size-4">{i.icon}</div>
            <div className="mt-1 font-display text-sm font-bold">{i.value}</div>
            <div className="text-[10px] text-muted-foreground">{i.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChildCard({ child }: { child: Child }) {
  const { last } = useLive(child);
  const b = boardingLabel(last);
  const tone = {
    muted: "bg-muted text-muted-foreground",
    success: "bg-success/15 text-success",
    primary: "bg-primary-soft text-primary",
    warning: "bg-warning/20 text-warning-foreground dark:text-warning",
  }[b.tone];
  return (
    <Panel>
      <div className="flex items-center gap-3">
        <Avatar name={child.full_name} path={child.photo_path} className="size-14 text-lg" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-lg font-bold">{child.full_name}</div>
          <div className="text-xs text-muted-foreground">
            Class {child.class_name}-{child.section} · ID {child.student_code}
          </div>
        </div>
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", tone)}>
          {b.label}
        </span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">School</dt>
          <dd className="font-medium">{child.school?.name}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Bus</dt>
          <dd className="font-medium">
            {child.bus?.bus_number} · {child.bus?.registration_number}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Pickup</dt>
          <dd className="font-medium">
            {child.pickup?.name ?? "—"}{" "}
            {child.pickup?.morning_time && (
              <span className="text-muted-foreground">
                · {child.pickup.morning_time.slice(0, 5)}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Drop-off</dt>
          <dd className="font-medium">
            {child.drop?.name ?? "—"}{" "}
            {child.drop?.afternoon_time && (
              <span className="text-muted-foreground">
                · {child.drop.afternoon_time.slice(0, 5)}
              </span>
            )}
          </dd>
        </div>
      </dl>
    </Panel>
  );
}

export function ContactCard({ child }: { child: Child }) {
  const driver = useDriver(child.bus?.driver_id).data;
  const rows = [
    { label: "Driver", name: driver?.full_name ?? "Not assigned", phone: driver?.phone },
    {
      label: "Attendant",
      name: child.bus?.attendant_name ?? "—",
      phone: child.bus?.attendant_phone,
    },
    { label: "School transport desk", name: child.school?.name ?? "", phone: child.school?.phone },
  ];
  return (
    <Panel className="space-y-3">
      <h3 className="font-semibold">Contacts</h3>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs text-muted-foreground">{r.label}</div>
            <div className="truncate text-sm font-medium">{r.name}</div>
          </div>
          {r.phone && (
            <a
              href={`tel:${r.phone}`}
              className="flex size-9 items-center justify-center rounded-full bg-primary-soft text-primary"
              aria-label={`Call ${r.label}`}
            >
              <Phone className="size-4" />
            </a>
          )}
        </div>
      ))}
    </Panel>
  );
}
