import { describe, expect, it } from "vitest";
import { parseLocation } from "@/lib/location";
import { classifyGeoError, isInAppBrowser, isIOSChrome } from "@/lib/browser-location";
import { isCoarsePlace, placeFromGoogleResult, placeFromNominatim, withNearbyPlace } from "@/lib/place-from-geocode";

describe("classifyGeoError", () => {
  it("keeps permission, timeout and unavailable failures distinct", () => {
    expect(classifyGeoError({ code: 1 })).toBe("denied");
    expect(classifyGeoError({ code: 2 })).toBe("unavailable");
    expect(classifyGeoError({ code: 3 })).toBe("timeout");
  });
});

describe("isInAppBrowser", () => {
  it("detects Google and other in-app browsers that block location prompts", () => {
    expect(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/300.0 Mobile/15E148 Safari/604.1")).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")).toBe(false);
  });
});

describe("isIOSChrome", () => {
  it("detects Chrome on iPhone separately from Safari", () => {
    expect(isIOSChrome("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1")).toBe(true);
    expect(isIOSChrome("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")).toBe(false);
    expect(isIOSChrome("Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36")).toBe(false);
  });
});

describe("parseLocation", () => {
  it("keeps reverse-geocoded place details", () => {
    const raw = encodeURIComponent(
      JSON.stringify({
        lat: 25.3505,
        lng: 78.8005,
        label: "Niwari",
        formatted: "Niwari, Madhya Pradesh, 472442, India",
        city: "Niwari",
        pinCode: "472442",
      }),
    );
    expect(parseLocation(raw)).toMatchObject({
      lat: 25.3505,
      lng: 78.8005,
      label: "Niwari",
      formatted: "Niwari, Madhya Pradesh, 472442, India",
      city: "Niwari",
      pinCode: "472442",
    });
  });

  it("still rejects retired zone labels", () => {
    const raw = encodeURIComponent(JSON.stringify({ lat: 25.35, lng: 78.8, label: "Police Colony (Police Line), Niwari" }));
    expect(parseLocation(raw)).toBeNull();
  });
});

describe("placeFromGoogleResult", () => {
  it("maps street, locality and pin from address components", () => {
    const place = placeFromGoogleResult({
      formatted_address: "12, Talpura, Niwari, Madhya Pradesh 472442, India",
      address_components: [
        { long_name: "12", types: ["street_number"] },
        { long_name: "Main Road", types: ["route"] },
        { long_name: "Talpura", types: ["sublocality_level_1"] },
        { long_name: "Niwari", types: ["locality"] },
        { long_name: "Niwari", types: ["administrative_area_level_2"] },
        { long_name: "Madhya Pradesh", types: ["administrative_area_level_1"] },
        { long_name: "472442", types: ["postal_code"] },
      ],
    });
    expect(place).toMatchObject({
      label: "Talpura",
      house: "12",
      road: "Main Road",
      locality: "Talpura",
      city: "Niwari",
      pinCode: "472442",
    });
  });
});

describe("placeFromNominatim", () => {
  it("maps OSM reverse results", () => {
    const place = placeFromNominatim({
      display_name: "Niwari, Madhya Pradesh, India",
      address: { town: "Niwari", state: "Madhya Pradesh", postcode: "472442" },
    });
    expect(place).toMatchObject({ label: "Niwari", city: "Niwari", pinCode: "472442", state: "Madhya Pradesh" });
  });

  it("treats a town-only pin as coarse so a nearby landmark can be added", () => {
    const place = placeFromNominatim({
      display_name: "Niwari, Madhya Pradesh, India",
      address: { town: "Niwari", state: "Madhya Pradesh", postcode: "472442" },
    });
    expect(isCoarsePlace(place)).toBe(true);
    const withNear = withNearbyPlace(place!, "Government hospital Niwari", 249);
    expect(withNear.label).toBe("Near Government hospital Niwari");
    expect(withNear.nearby).toBe("Government hospital Niwari");
    expect(withNear.formatted).toContain("Near Government hospital Niwari");
  });
});
