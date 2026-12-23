export const TRIP_STATUS: Record<
  string,
  { label: string; tone: "muted" | "primary" | "warning" | "success" }
> = {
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

export const PRICE_PER_STUDENT = 25;
export const PLANS = [
  { id: "trial", name: "Free Trial", perStudent: 0, note: "30 days, all features" },
  {
    id: "starter",
    name: "Standard",
    perStudent: PRICE_PER_STUDENT,
    note: "Any school size, all features",
  },
] as const;

/** Price in INR for one billing period: flat rate per student per month. */
export function planPrice(planId: string, students: number, cycle: "monthly" | "annual"): number {
  if (planId === "trial") return 0;
  const monthly = PRICE_PER_STUDENT * students;
  return cycle === "annual" ? monthly * 12 : monthly;
}
