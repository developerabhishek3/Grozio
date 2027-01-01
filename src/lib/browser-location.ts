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

export type GeoPermission = PermissionState | "unknown";

/** Safari and in-app browsers often reject a GPS request that was not started by a tap. */
export async function readGeolocationPermission(): Promise<GeoPermission> {
  try {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return "unknown";
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state;
  } catch {
    return "unknown";
  }
}

export function watchGeolocationPermission(onChange: (state: GeoPermission) => void): () => void {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) return () => {};
  let status: PermissionStatus | null = null;
  let cancelled = false;
  const handle = () => {
    if (status) onChange(status.state);
  };
  void navigator.permissions
    .query({ name: "geolocation" })
    .then((next) => {
      if (cancelled) return;
      status = next;
      next.addEventListener("change", handle);
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    status?.removeEventListener("change", handle);
  };
}

export function isInAppBrowser(ua = typeof navigator === "undefined" ? "" : navigator.userAgent): boolean {
  return /GSA\/|GoogleApp|FBAN|FBAV|Instagram|Line\/|Twitter|Snapchat|WhatsApp|MicroMessenger|; wv\)/i.test(ua);
}

export function isIOS(ua = typeof navigator === "undefined" ? "" : navigator.userAgent, touchPoints = typeof navigator === "undefined" ? 0 : navigator.maxTouchPoints): boolean {
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
}

/** Chrome on iPhone uses WebKit and can keep a site location denial that Safari can reset. */
export function isIOSChrome(ua = typeof navigator === "undefined" ? "" : navigator.userAgent, touchPoints = typeof navigator === "undefined" ? 0 : navigator.maxTouchPoints): boolean {
  return isIOS(ua, touchPoints) && /CriOS\//.test(ua);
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
