export type LatLng = { lat: number; lng: number };

export function haversineM(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function bearing(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
  const x =
    Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
    Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** ETA in minutes. Uses current speed when moving, otherwise an urban average of 20 km/h. Road distance ≈ 1.3× straight line. */
export function etaMinutes(distanceM: number, speedKmh?: number | null): number {
  const v = speedKmh && speedKmh > 8 ? speedKmh : 20;
  return Math.max(1, Math.round(((distanceM * 1.3) / 1000 / v) * 60));
}

export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}

/** Interpolate along a polyline; t in [0,1]. */
export function pointAlong(path: LatLng[], t: number): LatLng {
  if (path.length === 1) return path[0]!;
  const segs = path.slice(1).map((p, i) => haversineM(path[i]!, p));
  const total = segs.reduce((a, b) => a + b, 0);
  let target = Math.min(1, Math.max(0, t)) * total;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i]!;
    const a = path[i]!;
    const b = path[i + 1]!;
    if (target <= seg) {
      const f = seg === 0 ? 0 : target / seg;
      return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f };
    }
    target -= seg;
  }
  return path[path.length - 1]!;
}

export function pathLengthM(path: LatLng[]): number {
  return path.slice(1).reduce((s, p, i) => s + haversineM(path[i]!, p), 0);
}

/** Nearest-neighbour order starting from the stop farthest from school, ending at school. */
export function optimizeOrder<T extends LatLng>(stops: T[], school: LatLng): T[] {
  if (stops.length < 3) return stops;
  const left = [...stops];
  left.sort((a, b) => haversineM(b, school) - haversineM(a, school));
  const out = [left.shift()!];
  while (left.length) {
    const cur = out[out.length - 1]!;
    left.sort((a, b) => haversineM(cur, a) - haversineM(cur, b));
    out.push(left.shift()!);
  }
  return out;
}
