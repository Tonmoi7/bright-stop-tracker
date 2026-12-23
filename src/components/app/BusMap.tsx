import { useEffect, useRef, useState } from "react";
import { MapPinOff } from "lucide-react";
import type { LatLng } from "@/lib/geo";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    __gmapsInit?: () => void;
    google?: any;
  }
}

let loader: Promise<any> | null = null;
function loadMaps(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("ssr"));
  if (window.google?.maps?.Map) return Promise.resolve(window.google);
  if (loader) return loader;
  const key = import.meta.env["VITE_GOOGLE_MAPS_API_KEY"];
  const channel = import.meta.env["VITE_GOOGLE_MAPS_TRACKING_ID"] ?? "";
  if (!key) return Promise.reject(new Error("Google Maps key missing"));
  loader = new Promise((resolve, reject) => {
    window.__gmapsInit = () => resolve(window.google);
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${key}&loading=async&callback=__gmapsInit&channel=${channel}&region=IN`;
    s.async = true;
    s.onerror = () => {
      loader = null;
      reject(new Error("Failed to load Google Maps"));
    };
    document.head.appendChild(s);
  });
  return loader;
}

export type MapStop = LatLng & { id?: string; name: string; seq?: number; highlight?: boolean };
export type MapBus = LatLng & {
  id: string;
  label: string;
  heading?: number | null;
  stale?: boolean;
};

type Props = {
  stops?: MapStop[];
  school?: (LatLng & { name: string }) | null;
  buses?: MapBus[];
  /** Draw dashed line from the first bus to this point (e.g. pickup). */
  target?: LatLng | null;
  onMapClick?: (p: LatLng) => void;
  follow?: boolean;
  className?: string | undefined;
};

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#2563eb";
}

export function BusMap({
  stops = [],
  school,
  buses = [],
  target,
  onMapClick,
  follow = true,
  className,
}: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const overlays = useRef<any[]>([]);
  const busMarkers = useRef<Map<string, any>>(new Map());
  const targetLine = useRef<any>(null);
  const fitted = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const clickRef = useRef(onMapClick);
  clickRef.current = onMapClick;

  useEffect(() => {
    let cancelled = false;
    loadMaps()
      .then((g) => {
        if (cancelled || !el.current || map.current) return;
        map.current = new g.maps.Map(el.current, {
          center: school ?? stops[0] ?? { lat: 22.58, lng: 88.41 },
          zoom: 14,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
          gestureHandling: "greedy",
          styles: [{ featureType: "poi", stylers: [{ visibility: "off" }] }],
        });
        map.current.addListener("click", (e: any) =>
          clickRef.current?.({ lat: e.latLng.lat(), lng: e.latLng.lng() }),
        );
        setError(null);
        setTick((t) => t + 1);
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [tick, setTick] = useState(0);

  // static layers: stops, route line, school
  const stopsKey = JSON.stringify(stops) + JSON.stringify(school);
  useEffect(() => {
    const g = window.google;
    if (!map.current || !g) return;
    overlays.current.forEach((o) => o.setMap(null));
    overlays.current = [];
    const primary = cssVar("--primary");
    const sorted = [...stops].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
    const path = [...sorted, ...(school ? [school] : [])];
    if (path.length > 1) {
      overlays.current.push(
        new g.maps.Polyline({
          map: map.current,
          path,
          strokeColor: primary,
          strokeOpacity: 0.75,
          strokeWeight: 5,
        }),
      );
    }
    sorted.forEach((s, i) => {
      overlays.current.push(
        new g.maps.Marker({
          map: map.current,
          position: s,
          title: s.name,
          label: {
            text: String(s.seq ?? i + 1),
            color: "#ffffff",
            fontSize: "11px",
            fontWeight: "700",
          },
          icon: {
            path: g.maps.SymbolPath.CIRCLE,
            scale: s.highlight ? 12 : 9,
            fillColor: s.highlight ? "#f59e0b" : primary,
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 2,
          },
        }),
      );
    });
    if (school) {
      overlays.current.push(
        new g.maps.Marker({
          map: map.current,
          position: school,
          title: school.name,
          label: { text: "🏫", fontSize: "18px" },
          icon: {
            path: g.maps.SymbolPath.CIRCLE,
            scale: 15,
            fillColor: "#ffffff",
            fillOpacity: 1,
            strokeColor: primary,
            strokeWeight: 3,
          },
        }),
      );
    }
    if (!fitted.current && path.length > 0) {
      const b = new g.maps.LatLngBounds();
      path.forEach((p) => b.extend(p));
      buses.forEach((p) => b.extend(p));
      map.current.fitBounds(b, 48);
      fitted.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopsKey, tick]);

  // dynamic: buses + target line
  useEffect(() => {
    const g = window.google;
    if (!map.current || !g) return;
    const seen = new Set<string>();
    buses.forEach((b) => {
      seen.add(b.id);
      const icon = {
        path: g.maps.SymbolPath.FORWARD_CLOSED_ARROW,
        scale: 7,
        rotation: b.heading ?? 0,
        fillColor: b.stale ? "#94a3b8" : "#16a34a",
        fillOpacity: 1,
        strokeColor: "#ffffff",
        strokeWeight: 2,
      };
      let m = busMarkers.current.get(b.id);
      if (!m) {
        m = new g.maps.Marker({ map: map.current, position: b, title: b.label, icon, zIndex: 999 });
        busMarkers.current.set(b.id, m);
      } else {
        m.setPosition(b);
        m.setIcon(icon);
      }
    });
    busMarkers.current.forEach((m, id) => {
      if (!seen.has(id)) {
        m.setMap(null);
        busMarkers.current.delete(id);
      }
    });
    targetLine.current?.setMap(null);
    if (target && buses[0]) {
      targetLine.current = new g.maps.Polyline({
        map: map.current,
        path: [buses[0], target],
        strokeOpacity: 0,
        icons: [
          {
            icon: { path: "M 0,-1 0,1", strokeOpacity: 1, strokeColor: "#f59e0b", scale: 3 },
            offset: "0",
            repeat: "14px",
          },
        ],
      });
    }
    if (follow && buses.length === 1) map.current.panTo(buses[0]);
  }, [JSON.stringify(buses), JSON.stringify(target), tick, follow]);

  return (
    <div className={`relative overflow-hidden rounded-2xl bg-muted ${className ?? "h-80"}`}>
      <div ref={el} className="absolute inset-0" />
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground">
          <MapPinOff className="size-8" />
          <p className="text-sm font-medium">Map couldn't load</p>
          <p className="text-xs">{error}</p>
        </div>
      )}
    </div>
  );
}
