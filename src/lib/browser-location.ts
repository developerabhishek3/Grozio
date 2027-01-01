export type BrowserLocationFail = "unsupported" | "denied" | "unavailable" | "timeout";

export class BrowserLocationError extends Error {
  readonly code: BrowserLocationFail;
  constructor(code: BrowserLocationFail) {
    super(code);
    this.code = code;
  }
}

export function classifyGeoError(err: { code?: number } | null | undefined): BrowserLocationFail {
  if (!err) return "unavailable";
  if (err.code === 1) return "denied";
  if (err.code === 3) return "timeout";
  return "unavailable";
}

function readOnce(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

/** Coarse first (Wi-Fi/cell), then GPS. High-accuracy-only often times out even when location is on. */
export async function readBrowserLocation(): Promise<GeolocationPosition> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    throw new BrowserLocationError("unsupported");
  }
  try {
    return await readOnce({ enableHighAccuracy: false, timeout: 8000, maximumAge: 120_000 });
  } catch (first) {
    const firstCode = classifyGeoError(first as GeolocationPositionError);
    if (firstCode === "denied") throw new BrowserLocationError("denied");
    try {
      return await readOnce({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    } catch (second) {
      throw new BrowserLocationError(classifyGeoError(second as GeolocationPositionError));
    }
  }
}
