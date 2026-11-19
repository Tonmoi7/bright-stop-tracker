import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { bearing, pathLengthM, pointAlong, type LatLng } from "@/lib/geo";

export function useMyBus() {
  return useQuery({
    queryKey: ["my-bus"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data } = await supabase.from("buses").select("*, school:schools(id,name,lat,lng,phone), route:routes(id,name,distance_km,stops(*))").eq("driver_id", u.user!.id).limit(1).maybeSingle();
      if (data?.route?.stops) data.route.stops.sort((a, b) => a.seq - b.seq);
      return data;
    },
  });
}
export type MyBus = NonNullable<ReturnType<typeof useMyBus>["data"]>;

export function useActiveTrip(busId?: string) {
  return useQuery({
    queryKey: ["active-trip", busId],
    enabled: !!busId,
    refetchInterval: 5000,
    queryFn: async () => (await supabase.from("trips").select("*").eq("bus_id", busId!).is("ended_at", null).maybeSingle()).data,
  });
}

export function useBusStudents(busId?: string, tripId?: string) {
  return useQuery({
    queryKey: ["bus-students", busId, tripId],
    enabled: !!busId,
    queryFn: async () => {
      const { data: students } = await supabase.from("students").select("*, pickup:stops!students_pickup_stop_id_fkey(name,seq), drop:stops!students_drop_stop_id_fkey(name,seq)").eq("bus_id", busId!).order("full_name");
      let events: { student_id: string; event: string; occurred_at: string }[] = [];
      if (tripId) events = (await supabase.from("boarding_events").select("student_id,event,occurred_at").eq("trip_id", tripId).order("occurred_at")).data ?? [];
      const last = new Map<string, string>();
      events.forEach((e) => last.set(e.student_id, e.event));
      return (students ?? []).map((s) => ({ ...s, state: last.get(s.id) ?? null }));
    },
  });
}

/* ---------- offline boarding queue ---------- */
type Queued = { student_id?: string; qr?: string; event: "boarded" | "dropped" | "absent"; method: string; at: string };
const QKEY = "ssb-boarding-queue";
const readQ = (): Queued[] => JSON.parse(localStorage.getItem(QKEY) ?? "[]");
const writeQ = (q: Queued[]) => localStorage.setItem(QKEY, JSON.stringify(q));

async function sendBoarding(q: Queued) {
  const { data, error } = await supabase.rpc("record_boarding", { _qr_token: q.qr ?? (null as unknown as string), _student_id: q.student_id ?? (null as unknown as string), _event: q.event, _method: q.method, _occurred_at: q.at });
  if (error) throw error;
  return data as { ok: boolean; error?: string; student?: string };
}

/* ---------- tracker context ---------- */
type Mode = "gps" | "simulate";
type TrackerCtx = {
  sending: boolean;
  mode: Mode;
  setMode: (m: Mode) => void;
  lastFix: (LatLng & { speed: number; heading: number; at: number }) | null;
  gpsError: string | null;
  pending: number;
  board: (q: Omit<Queued, "at">) => Promise<void>;
};
const Ctx = createContext<TrackerCtx | null>(null);
export const useTracker = () => useContext(Ctx)!;

const INTERVAL = 4000;

export function TrackerProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const bus = useMyBus().data;
  const trip = useActiveTrip(bus?.id).data;
  const [mode, setMode] = useState<Mode>("simulate");
  const [lastFix, setLastFix] = useState<TrackerCtx["lastFix"]>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const sim = useRef(0);

  const push = useCallback(
    async (p: LatLng & { speed: number; heading: number }) => {
      if (!trip || !bus) return;
      setLastFix({ ...p, at: Date.now() });
      const { error } = await supabase.from("bus_locations").insert({ trip_id: trip.id, bus_id: bus.id, lat: p.lat, lng: p.lng, speed: p.speed, heading: p.heading });
      if (error) setGpsError(error.message);
    },
    [trip?.id, bus?.id],
  );

  // GPS / simulation loop — only runs while a trip is active
  useEffect(() => {
    if (!trip || !bus) return;
    setGpsError(null);
    let wake: { release: () => Promise<void> } | null = null;
    (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<typeof wake> } }).wakeLock?.request("screen").then((w) => (wake = w)).catch(() => {});
    const stops = bus.route?.stops ?? [];
    const school = bus.school ? { lat: bus.school.lat, lng: bus.school.lng } : null;
    let path: LatLng[] = stops.map((s) => ({ lat: s.lat, lng: s.lng }));
    if (school) path = trip.direction === "from_school" ? [school, ...[...path].reverse()] : [...path, school];
    // start a little before the first stop
    const first = path[0];
    if (first) path = [{ lat: first.lat + 0.006, lng: first.lng - 0.006 }, ...path];

    if (mode === "simulate") {
      const total = pathLengthM(path) || 1;
      const step = 45; // metres per tick ≈ 40 km/h
      const tick = () => {
        const prev = pointAlong(path, sim.current / total);
        sim.current = Math.min(total, sim.current + step);
        const cur = pointAlong(path, sim.current / total);
        push({ ...cur, speed: sim.current >= total ? 0 : 38 + Math.random() * 6, heading: bearing(prev, cur) });
      };
      tick();
      const id = setInterval(tick, INTERVAL);
      return () => {
        clearInterval(id);
        wake?.release().catch(() => {});
      };
    }
    if (!("geolocation" in navigator)) {
      setGpsError("This device has no GPS");
      return;
    }
    let latest: GeolocationPosition | null = null;
    const watch = navigator.geolocation.watchPosition(
      (pos) => (latest = pos),
      (err) => setGpsError(err.message),
      { enableHighAccuracy: true, maximumAge: 2000 },
    );
    const id = setInterval(() => {
      if (!latest) return;
      const c = latest.coords;
      push({ lat: c.latitude, lng: c.longitude, speed: (c.speed ?? 0) * 3.6, heading: c.heading ?? 0 });
    }, INTERVAL);
    return () => {
      navigator.geolocation.clearWatch(watch);
      clearInterval(id);
      wake?.release().catch(() => {});
    };
  }, [trip?.id, bus?.id, mode, push]);

  useEffect(() => {
    if (!trip) sim.current = 0;
  }, [trip?.id]);

  const flush = useCallback(async () => {
    const q = readQ();
    if (!q.length || !navigator.onLine) return void setPending(q.length);
    const left: Queued[] = [];
    for (const item of q) {
      try {
        const r = await sendBoarding(item);
        if (!r.ok) toast.error(r.error ?? "Rejected");
      } catch {
        left.push(item);
      }
    }
    writeQ(left);
    setPending(left.length);
    if (left.length < q.length) {
      toast.success(`Synced ${q.length - left.length} queued boarding event(s)`);
      qc.invalidateQueries({ queryKey: ["bus-students"] });
    }
  }, [qc]);

  useEffect(() => {
    flush();
    window.addEventListener("online", flush);
    const id = setInterval(flush, 15000);
    return () => {
      window.removeEventListener("online", flush);
      clearInterval(id);
    };
  }, [flush]);

  const board = useCallback(
    async (q: Omit<Queued, "at">) => {
      const item = { ...q, at: new Date().toISOString() };
      if (!navigator.onLine) {
        writeQ([...readQ(), item]);
        setPending(readQ().length);
        toast.info("Offline — saved and will sync automatically");
        return;
      }
      try {
        const r = await sendBoarding(item);
        if (r.ok) toast.success(`${r.student} — ${q.event}`);
        else toast.error(r.error ?? "Could not verify");
      } catch (e) {
        writeQ([...readQ(), item]);
        setPending(readQ().length);
        toast.info("Network issue — queued for sync", { description: (e as Error).message });
      }
      qc.invalidateQueries({ queryKey: ["bus-students"] });
    },
    [qc],
  );

  return <Ctx.Provider value={{ sending: !!trip, mode, setMode, lastFix, gpsError, pending, board }}>{children}</Ctx.Provider>;
}
