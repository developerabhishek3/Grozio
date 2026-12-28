export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Straight-line distance inflated to approximate small-town road distance. */
export function roadKm(aLat: number, aLng: number, bLat: number, bLng: number, factor = 1.3): number {
  return Math.round(haversineKm(aLat, aLng, bLat, bLng) * factor * 100) / 100;
}

export type Point = { lat: number; lng: number };
export type RouteRequest = { from: Point; to: Point; at: number };

/** Where a position falls on a route: nearest point on the road, road still ahead, and direction of travel. */
export function followRoute(path: Point[], pos: Point) {
  const kmPerLat = 111.195;
  const kmPerLng = kmPerLat * Math.cos((pos.lat * Math.PI) / 180);
  let best = { index: 0, at: path[0], offKm: haversineKm(pos.lat, pos.lng, path[0].lat, path[0].lng), heading: 0 };
  let nearest = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const dx = (b.lng - a.lng) * kmPerLng;
    const dy = (b.lat - a.lat) * kmPerLat;
    const length2 = dx * dx + dy * dy;
    if (!length2) continue;
    const px = (pos.lng - a.lng) * kmPerLng;
    const py = (pos.lat - a.lat) * kmPerLat;
    const k = Math.min(1, Math.max(0, (px * dx + py * dy) / length2));
    const offKm = Math.hypot(px - dx * k, py - dy * k);
    if (offKm >= nearest) continue;
    nearest = offKm;
    best = { index: i, at: { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k }, offKm, heading: heading(a, b) };
  }
  const ahead = [best.at, ...path.slice(best.index + 1)];
  let leftKm = 0;
  for (let i = 1; i < ahead.length; i++) leftKm += haversineKm(ahead[i - 1].lat, ahead[i - 1].lng, ahead[i].lat, ahead[i].lng);
  return { at: best.at, offKm: best.offKm, heading: best.heading, ahead, leftKm };
}

/** Compass direction from one point to another: 0 = north, 90 = east. */
export function heading(from: Point, to: Point): number {
  const east = (to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180);
  return ((Math.atan2(east, to.lat - from.lat) * 180) / Math.PI + 360) % 360;
}

/**
 * Whether the route on screen is still good enough. Each Google route is billed, so a rider who stays on
 * the road keeps the same route (the map just shortens it). Ask again for a new destination, or when the
 * rider has left the route. A jump of 500 m means the first position was out of date, so don't wait.
 */
export function routeIsFresh(last: RouteRequest | null, next: RouteRequest, offRouteKm: number): boolean {
  if (!last || last.to.lat !== next.to.lat || last.to.lng !== next.to.lng) return false;
  const movedKm = haversineKm(last.from.lat, last.from.lng, next.from.lat, next.from.lng);
  return movedKm < 0.08 || offRouteKm < 0.06 || (movedKm < 0.5 && next.at - last.at < 15_000);
}
