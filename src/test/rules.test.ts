import { describe, expect, it } from "vitest";
import { planPrice } from "@/lib/status";
import { isGpsStale } from "@/lib/status";
import { etaMinutes, haversineM, optimizeOrder } from "@/lib/geo";

describe("billing", () => {
  it("charges per student per month", () => {
    expect(planPrice("starter", 100, "monthly")).toBe(2500);
  });
  it("annual billing is 12 months at ₹25", () => {
    expect(planPrice("starter", 100, "annual")).toBe(30000);
  });
  it("free trial costs nothing", () => {
    expect(planPrice("trial", 500, "monthly")).toBe(0);
  });
});

describe("tracking", () => {
  it("flags GPS as lost after 60 seconds without an update", () => {
    const now = Date.now();
    expect(isGpsStale(new Date(now - 30_000).toISOString(), now)).toBe(false);
    expect(isGpsStale(new Date(now - 61_000).toISOString(), now)).toBe(true);
  });
  it("estimates arrival using an urban 20 km/h when the bus is slow", () => {
    expect(etaMinutes(1000, 0)).toBe(4);
  });
  it("measures distance between two points", () => {
    expect(Math.round(haversineM({ lat: 22.58, lng: 88.41 }, { lat: 22.59, lng: 88.41 }))).toBe(
      1112,
    );
  });
  it("optimises stop order to end nearest the school", () => {
    const school = { lat: 0, lng: 0 };
    const out = optimizeOrder(
      [
        { lat: 0, lng: 1 },
        { lat: 0, lng: 3 },
        { lat: 0, lng: 2 },
      ],
      school,
    );
    expect(out.map((p) => p.lng)).toEqual([3, 2, 1]);
  });
});
