export const TRIP_STATUS: Record<string, { label: string; tone: "muted" | "primary" | "warning" | "success" }> = {
  not_started: { label: "Not Started", tone: "muted" },
  on_route: { label: "On Route", tone: "primary" },
  approaching_pickup: { label: "Approaching Pickup Point", tone: "warning" },
  student_picked_up: { label: "Student Picked Up", tone: "success" },
  approaching_school: { label: "Approaching School", tone: "primary" },
  reached_school: { label: "Reached School", tone: "success" },
  returning_home: { label: "Returning Home", tone: "primary" },
  completed: { label: "Trip Completed", tone: "muted" },
};

/** A trip whose last GPS update is older than this is shown as "signal lost". */
export const GPS_STALE_MS = 60_000;

export function isGpsStale(lastUpdate: string | null | undefined, now = Date.now()): boolean {
  if (!lastUpdate) return true;
  return now - new Date(lastUpdate).getTime() > GPS_STALE_MS;
}

export const PLANS = [
  { id: "trial", name: "Free Trial", perStudent: 0, note: "30 days, all features" },
  { id: "starter", name: "Starter", perStudent: 40, note: "Up to 300 students" },
  { id: "growth", name: "Growth", perStudent: 32, note: "301 – 1,500 students" },
  { id: "enterprise", name: "Enterprise", perStudent: 25, note: "1,500+ students" },
] as const;

/** Monthly price in INR; annual billing gets 2 months free. */
export function planPrice(planId: string, students: number, cycle: "monthly" | "annual"): number {
  const p = PLANS.find((x) => x.id === planId);
  if (!p) return 0;
  const monthly = p.perStudent * students;
  return cycle === "annual" ? monthly * 10 : monthly;
}
