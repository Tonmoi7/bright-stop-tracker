import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { bearing, pathLengthM, pointAlong, type LatLng } from "@/lib/geo";

export function useMyBus() {
  return useQuery({
    queryKey: ["my-bus"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();

      if (!u.user) throw new Error("Authentication required");

      const { data, error } = await supabase
        .from("buses")
        .select(
          "*, school:schools(id,name,lat,lng,phone), route:routes(id,name,distance_km,stops(*))",
        )
        .eq("driver_id", u.user.id)
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      if (data?.route?.stops) {
        data.route.stops.sort((a, b) => a.seq - b.seq);
      }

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
    queryFn: async () => {
      const { data, error } = await supabase
        .from("trips")
        .select("*")
        .eq("bus_id", busId!)
        .is("ended_at", null)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });
}

export function useBusStudents(busId?: string, tripId?: string) {
  return useQuery({
    queryKey: ["bus-students", busId, tripId],
    enabled: !!busId,
    queryFn: async () => {
      const { data: students, error: studentsError } = await supabase
        .from("students")
        .select(
          "*, pickup:stops!students_pickup_stop_id_fkey(name,seq), drop:stops!students_drop_stop_id_fkey(name,seq)",
        )
        .eq("bus_id", busId!)
        .order("full_name");

      if (studentsError) throw studentsError;

      let events: {
        student_id: string;
        event: string;
        occurred_at: string;
      }[] = [];

      if (tripId) {
        const { data, error } = await supabase
          .from("boarding_events")
          .select("student_id,event,occurred_at")
          .eq("trip_id", tripId)
          .order("occurred_at");

        if (error) throw error;
        events = data ?? [];
      }

      const last = new Map<string, string>();

      events.forEach((event) => {
        last.set(event.student_id, event.event);
      });

      return (students ?? []).map((student) => ({
        ...student,
        state: last.get(student.id) ?? null,
      }));
    },
  });
}

/* ---------- offline boarding queue ---------- */

type Queued = {
  request_id: string;
  student_id?: string;
  qr?: string;
  event: "boarded" | "dropped" | "absent";
  method: "manual" | "qr";
  at: string;
};

const QKEY = "ssb-boarding-queue";

const writeQ = (queue: Queued[]) => {
  localStorage.setItem(QKEY, JSON.stringify(queue));
};

// Preserve existing queued events and repair older events
// that are missing a request ID or valid timestamp.
const readQ = (): Queued[] => {
  const stored = JSON.parse(localStorage.getItem(QKEY) ?? "[]") as Array<Partial<Queued>>;

  let changed = false;

  const queue = stored.map((item) => {
    let request_id = item.request_id;
    let at = item.at;

    if (typeof request_id !== "string" || request_id.length === 0) {
      request_id = crypto.randomUUID();
      changed = true;
    }

    if (typeof at !== "string" || Number.isNaN(Date.parse(at))) {
      at = new Date().toISOString();
      changed = true;
    }

    return {
      ...item,
      request_id,
      at,
    } as Queued;
  });

  if (changed) {
    writeQ(queue);
  }

  return queue;
};

async function sendBoarding(q: Queued) {
  const { data, error } = await supabase.rpc("record_boarding", {
    _request_id: q.request_id,
    _qr_token: q.qr ?? (null as unknown as string),
    _student_id: q.student_id ?? (null as unknown as string),
    _event: q.event,
    _method: q.method,
    _occurred_at: q.at,
  });

  if (error) throw error;

  return data as {
    ok: boolean;
    error?: string;
    student?: string;
    duplicate?: boolean;
  };
}

/* ---------- tracker context ---------- */

type Mode = "gps" | "simulate";

type TrackerCtx = {
  sending: boolean;
  mode: Mode;
  setMode: (m: Mode) => void;
  lastFix:
    | (LatLng & {
        speed: number;
        heading: number;
        at: number;
      })
    | null;
  gpsError: string | null;
  pending: number;
  board: (q: Omit<Queued, "at" | "request_id">) => Promise<void>;
};

const Ctx = createContext<TrackerCtx | null>(null);

export const useTracker = () => useContext(Ctx)!;

const INTERVAL = 4000;

export function TrackerProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();

  const bus = useMyBus().data;
  const trip = useActiveTrip(bus?.id).data;

  const busId = bus?.id;
  const tripId = trip?.id;

  const routeStops = bus?.route?.stops;
  const schoolLat = bus?.school?.lat;
  const schoolLng = bus?.school?.lng;
  const tripDirection = trip?.direction;

  const [mode, setMode] = useState<Mode>("gps");
  const [lastFix, setLastFix] = useState<TrackerCtx["lastFix"]>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [pending, setPending] = useState(0);

  const sim = useRef(0);
  const flushing = useRef(false);

  /* ---------- GPS location upload ---------- */

  const push = useCallback(
    async (
      p: LatLng & {
        speed: number;
        heading: number;
      },
    ) => {
      if (!tripId || !busId) return;

      setLastFix({
        ...p,
        at: Date.now(),
      });

      const { error } = await supabase.from("bus_locations").insert({
        trip_id: tripId,
        bus_id: busId,
        lat: p.lat,
        lng: p.lng,
        speed: p.speed,
        heading: p.heading,
      });

      if (error) {
        setGpsError(error.message);
      }
    },
    [tripId, busId],
  );

  const updatePreview = useCallback(
    (
      p: LatLng & {
        speed: number;
        heading: number;
      },
    ) => {
      setLastFix({
        ...p,
        at: Date.now(),
      });
    },
    [],
  );

  /* ---------- GPS / simulation loop ---------- */

  useEffect(() => {
    if (!tripId || !busId) return;

    setGpsError(null);

    const school =
      schoolLat != null && schoolLng != null ? { lat: schoolLat, lng: schoolLng } : null;

    let path: LatLng[] = (routeStops ?? []).map((stop) => ({
      lat: stop.lat,
      lng: stop.lng,
    }));

    if (school) {
      path = tripDirection === "from_school" ? [school, ...[...path].reverse()] : [...path, school];
    }

    const first = path[0];

    if (first) {
      path = [
        {
          lat: first.lat + 0.006,
          lng: first.lng - 0.006,
        },
        ...path,
      ];
    }

    if (mode === "simulate") {
      const total = pathLengthM(path) || 1;
      const step = 45;

      const tick = () => {
        const prev = pointAlong(path, sim.current / total);

        sim.current = Math.min(total, sim.current + step);

        const cur = pointAlong(path, sim.current / total);

        updatePreview({
          ...cur,
          speed: sim.current >= total ? 0 : 38 + Math.random() * 6,
          heading: bearing(prev, cur),
        });
      };

      tick();

      const id = setInterval(tick, INTERVAL);

      return () => clearInterval(id);
    }

    if (!("geolocation" in navigator)) {
      setGpsError("This device has no GPS");
      return;
    }

    let wake: { release: () => Promise<void> } | null = null;
    let disposed = false;

    const wakeLock = (
      navigator as unknown as {
        wakeLock?: {
          request: (type: string) => Promise<typeof wake>;
        };
      }
    ).wakeLock;

    void wakeLock
      ?.request("screen")
      .then((lock) => {
        if (disposed) {
          void lock?.release().catch(() => {});
          return;
        }

        wake = lock;
      })
      .catch(() => {});

    let latest: GeolocationPosition | null = null;

    const watch = navigator.geolocation.watchPosition(
      (position) => {
        latest = position;
      },
      (error) => {
        setGpsError(error.message);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
      },
    );

    const id = setInterval(() => {
      if (!latest) return;

      const coords = latest.coords;

      push({
        lat: coords.latitude,
        lng: coords.longitude,
        speed: (coords.speed ?? 0) * 3.6,
        heading: coords.heading ?? 0,
      });
    }, INTERVAL);

    return () => {
      disposed = true;

      navigator.geolocation.clearWatch(watch);
      clearInterval(id);

      if (wake) {
        void wake.release().catch(() => {});
      }
    };
  }, [tripId, busId, routeStops, schoolLat, schoolLng, tripDirection, mode, push, updatePreview]);

  useEffect(() => {
    if (!tripId) {
      sim.current = 0;
    }
  }, [tripId]);

  /* ---------- Offline queue synchronization ---------- */

  const flush = useCallback(async () => {
    // Prevent overlapping flushes from the timer and online event.
    if (flushing.current) return;

    const queue = readQ();

    if (!queue.length || !navigator.onLine) {
      setPending(queue.length);
      return;
    }

    flushing.current = true;

    const left: Queued[] = [];
    let synced = 0;

    try {
      for (const item of queue) {
        try {
          const result = await sendBoarding(item);

          if (result.ok) {
            synced += 1;
          } else {
            // Keep rejected events so they are not silently lost.
            // They remain visible in the pending count for recovery.
            left.push(item);
          }
        } catch {
          // Preserve the original request ID and timestamp.
          // Retrying must use the same ID.
          left.push(item);
        }
      }

      // Keep events added while this batch was being sent.
      // There is no await between this read and write, so updates
      // from this tab cannot interleave in this short section.
      const latest = readQ();
      const processedIds = new Set(queue.map((item) => item.request_id));
      const addedDuringSync = latest.filter((item) => !processedIds.has(item.request_id));

      const remaining = [...left, ...addedDuringSync];

      writeQ(remaining);
      setPending(remaining.length);

      if (synced > 0) {
        toast.success(`Synced ${synced} queued boarding event(s)`);

        qc.invalidateQueries({
          queryKey: ["bus-students"],
        });
      }

      if (left.length > 0) {
        toast.error(`${left.length} boarding event(s) could not be confirmed and remain queued.`);
      }
    } finally {
      flushing.current = false;
    }
  }, [qc]);

  useEffect(() => {
    void flush();

    window.addEventListener("online", flush);

    const id = setInterval(() => {
      void flush();
    }, 15000);

    return () => {
      window.removeEventListener("online", flush);
      clearInterval(id);
    };
  }, [flush]);

  /* ---------- Record boarding event ---------- */

  const board = useCallback(
    async (q: Omit<Queued, "at" | "request_id">) => {
      const item: Queued = {
        ...q,
        request_id: crypto.randomUUID(),
        at: new Date().toISOString(),
      };

      if (!navigator.onLine) {
        const queue = readQ();

        writeQ([...queue, item]);
        setPending(queue.length + 1);

        toast.info("Offline — saved and will sync automatically");

        return;
      }

      try {
        const result = await sendBoarding(item);

        if (result.ok) {
          toast.success(
            result.duplicate
              ? `Boarding event already synced — ${q.event}`
              : `${result.student} — ${q.event}`,
          );
        } else {
          toast.error(result.error ?? "Could not verify boarding");
        }
      } catch (error) {
        const queue = readQ();

        writeQ([...queue, item]);
        setPending(queue.length + 1);

        toast.info("Network issue — queued for sync", {
          description: (error as Error).message,
        });
      }

      qc.invalidateQueries({
        queryKey: ["bus-students"],
      });
    },
    [qc],
  );

  return (
    <Ctx.Provider
      value={{
        sending: !!trip,
        mode,
        setMode,
        lastFix,
        gpsError,
        pending,
        board,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
