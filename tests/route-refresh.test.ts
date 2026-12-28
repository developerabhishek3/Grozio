import { describe, expect, it } from "vitest";
import { followRoute, heading, routeIsFresh } from "@/lib/geo";

const shop = { lat: 25.3505, lng: 78.8005 };
const home = { lat: 25.36, lng: 78.81 };
const start = { from: { lat: 25.34, lng: 78.79 }, to: shop, at: 0 };
const metresNorth = (m: number) => ({ lat: start.from.lat + m / 111_195, lng: start.from.lng });

const OFF = 0.2;

describe("when to ask for a new route", () => {
  it("asks when there is no route or the destination changes", () => {
    expect(routeIsFresh(null, start, 0)).toBe(false);
    expect(routeIsFresh(start, { ...start, to: home, at: 1_000 }, 0)).toBe(false);
  });
  it("keeps the same route for the whole trip while the rider stays on it", () => {
    expect(routeIsFresh(start, { ...start, from: metresNorth(3_000), at: 600_000 }, 0.02)).toBe(true);
  });
  it("keeps the route while the rider has barely moved or it was just fetched", () => {
    expect(routeIsFresh(start, { ...start, from: metresNorth(50), at: 600_000 }, OFF)).toBe(true);
    expect(routeIsFresh(start, { ...start, from: metresNorth(400), at: 10_000 }, OFF)).toBe(true);
  });
  it("asks right away when the first position was out of date", () => {
    expect(routeIsFresh(start, { ...start, from: metresNorth(900), at: 2_000 }, OFF)).toBe(false);
  });
  it("asks again when the rider takes another road", () => {
    expect(routeIsFresh(start, { ...start, from: metresNorth(200), at: 16_000 }, OFF)).toBe(false);
  });
});

describe("following the route", () => {
  // 1 km north, then about 1 km east.
  const corner = { lat: 25.359, lng: 78.8 };
  const road = [{ lat: 25.35, lng: 78.8 }, corner, { lat: 25.359, lng: 78.81 }];

  it("puts the rider on the road and leaves only the road ahead", () => {
    const p = followRoute(road, { lat: 25.3545, lng: 78.8001 });
    expect(p.at.lng).toBeCloseTo(78.8, 6);
    expect(p.offKm * 1000).toBeCloseTo(10, 0);
    expect(p.leftKm).toBeCloseTo(1.505, 2);
    expect(p.ahead).toEqual([p.at, corner, road[2]]);
    expect(p.heading).toBeCloseTo(0);
  });
  it("turns with the road and ends at zero", () => {
    expect(followRoute(road, { lat: 25.359, lng: 78.805 }).heading).toBeCloseTo(90);
    expect(followRoute(road, road[2]).leftKm).toBeCloseTo(0);
  });
  it("copes with a one-point route", () => {
    expect(followRoute([corner], corner).leftKm).toBe(0);
  });
  it("gives compass directions", () => {
    expect(heading({ lat: 1, lng: 0 }, { lat: 0, lng: 0 })).toBeCloseTo(180);
    expect(heading({ lat: 0, lng: 1 }, { lat: 0, lng: 0 })).toBeCloseTo(270);
  });
});
