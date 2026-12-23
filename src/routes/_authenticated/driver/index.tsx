import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Navigation, Play, Siren, Square, Timer, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { useActiveTrip, useBusStudents, useMyBus, useTracker } from "@/lib/driver";
import { useMe } from "@/lib/session";
import { BusMap } from "@/components/app/BusMap";
import { Empty, Panel, Stat, StatusBadge, timeAgo } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/driver/")({
  head: () => ({
    meta: [
      { title: "Driver Dashboard – Bright Stop Tracker" },
      { name: "description", content: "Start trips, share location and send alerts." },
    ],
  }),
  component: DriverHome,
});

function DriverHome() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data: bus, isLoading } = useMyBus();
  const { data: trip } = useActiveTrip(bus?.id);
  const students = useBusStudents(bus?.id, trip?.id).data ?? [];
  const t = useTracker();
  const [delay, setDelay] = useState("");

  if (isLoading) return null;
  if (!bus) return <Empty>No bus is assigned to you yet. Ask your school admin.</Empty>;
  const stops = bus.route?.stops ?? [];
  const nextStop = trip ? stops.find((s) => s.seq >= trip.next_stop_seq) : stops[0];

  async function start(direction: "to_school" | "from_school") {
    if (!me?.profile?.location_consent) {
      if (
        !confirm(
          "Share this device's location with the school and linked parents while the trip is active? It stops automatically when you end the trip.",
        )
      )
        return;
      await supabase.from("profiles").update({ location_consent: true }).eq("id", me!.user.id);
      qc.invalidateQueries({ queryKey: ["me"] });
    }
    const { error } = await supabase
      .from("trips")
      .insert({ bus_id: bus!.id, route_id: bus!.route_id, driver_id: me!.user.id, direction });
    if (error) return void toast.error(error.message);
    toast.success("Trip started — sharing location");
    qc.invalidateQueries({ queryKey: ["active-trip"] });
  }
  async function end() {
    const { error } = await supabase
      .from("trips")
      .update({ ended_at: new Date().toISOString() })
      .eq("id", trip!.id);
    if (error) return void toast.error(error.message);
    toast.success("Trip ended — location sharing stopped");
    qc.invalidateQueries({ queryKey: ["active-trip"] });
  }
  async function sendDelay() {
    if (!delay.trim()) return;
    await supabase.from("trips").update({ delay_reason: delay }).eq("id", trip!.id);
    toast.success("Parents notified of delay");
    setDelay("");
  }
  async function sos() {
    if (!confirm("Send EMERGENCY alert to school and all parents?")) return;
    const { error } = await supabase.rpc("raise_sos", {
      _bus_id: bus!.id,
      _message: `SOS from ${bus!.bus_number}. The school is responding.`,
    });
    if (error) toast.error(error.message);
    else toast.error("Emergency alert sent");
  }

  const boarded = students.filter((s) => s.state === "boarded").length;
  const fix = t.lastFix;

  return (
    <div className="space-y-4">
      <Panel className="bg-hero text-primary-foreground">
        <div className="text-sm opacity-80">{bus.school?.name}</div>
        <div className="font-display text-2xl font-bold">
          {bus.bus_number} · {bus.registration_number}
        </div>
        <div className="text-sm opacity-90">{bus.route?.name}</div>
        <div className="mt-4 flex flex-wrap gap-2">
          {trip ? (
            <Button size="lg" variant="secondary" className="h-12 flex-1 rounded-xl" onClick={end}>
              <Square />
              End trip
            </Button>
          ) : (
            <>
              <Button
                size="lg"
                variant="secondary"
                className="h-12 flex-1 rounded-xl"
                onClick={() => start("to_school")}
              >
                <Play />
                Start morning trip
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="h-12 flex-1 rounded-xl"
                onClick={() => start("from_school")}
              >
                <Play />
                Start return trip
              </Button>
            </>
          )}
        </div>
      </Panel>

      {trip && (
        <Panel className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <StatusBadge status={trip.status} />
            <div className="mt-1 text-xs text-muted-foreground">
              {fix
                ? `Last fix ${timeAgo(new Date(fix.at).toISOString())} · ${Math.round(fix.speed)} km/h`
                : "Waiting for location…"}
            </div>
            {t.gpsError && (
              <div className="mt-1 flex items-center gap-1 text-xs text-destructive">
                <WifiOff className="size-3" />
                {t.gpsError}
              </div>
            )}
          </div>
          {import.meta.env.DEV && (
            <div className="flex rounded-xl bg-muted p-1 text-xs font-semibold">
              {(["gps", "simulate"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => t.setMode(m)}
                  className={`rounded-lg px-3 py-1.5 ${t.mode === m ? "bg-card text-primary shadow-card" : "text-muted-foreground"}`}
                >
                  {m === "gps" ? "Device GPS" : "Demo drive"}
                </button>
              ))}
            </div>
          )}
        </Panel>
      )}

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Students" value={students.length} icon={<Navigation />} />
        <Stat label="Boarded" value={boarded} icon={<Play />} tone="success" />
        <Stat label="Queued offline" value={t.pending} icon={<Timer />} tone="warning" />
      </div>

      <BusMap
        className="h-72"
        stops={stops}
        school={bus.school ? { ...bus.school } : null}
        buses={
          fix
            ? [
                {
                  id: bus.id,
                  label: bus.bus_number,
                  lat: fix.lat,
                  lng: fix.lng,
                  heading: fix.heading,
                },
              ]
            : []
        }
        target={nextStop ?? null}
      />

      {nextStop && (
        <Panel className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs text-muted-foreground">Next stop #{nextStop.seq}</div>
            <div className="font-semibold">{nextStop.name}</div>
          </div>
          <Button asChild>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${nextStop.lat},${nextStop.lng}&travelmode=driving`}
              target="_blank"
              rel="noreferrer"
            >
              <Navigation />
              Navigate
            </a>
          </Button>
        </Panel>
      )}

      {trip && (
        <Panel className="space-y-2">
          <div className="font-semibold">Report a delay</div>
          <div className="flex gap-2">
            <Input
              placeholder="e.g. Heavy traffic at Ultadanga, ~10 min"
              value={delay}
              onChange={(e) => setDelay(e.target.value)}
            />
            <Button onClick={sendDelay}>Send</Button>
          </div>
        </Panel>
      )}

      <button
        onClick={sos}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-destructive py-4 text-lg font-bold text-destructive-foreground shadow-card"
      >
        <Siren />
        Emergency SOS
      </button>
      <p className="text-center text-xs text-muted-foreground">
        Keep this screen open during the trip. Location is shared only while a trip is active.
      </p>
    </div>
  );
}
