import { describe, expect, it } from "vitest";
import { AUTO_OPEN_CHROME_SCRIPT, detectDevice, externalBrowserUrl } from "@/lib/device";

const UA = {
  instaAndroid: "Mozilla/5.0 (Linux; Android 14; SM-A155F Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 360.0.0.30.109 Android",
  instaIphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 360.0.0.30.109 (iPhone15,2; iOS 18_1)",
  otherIphoneApp: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  chromeAndroid: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  safariIphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
};

describe("in-app browser detection", () => {
  it("recognises pages opened inside other apps", () => {
    expect(detectDevice(UA.instaAndroid)).toEqual({ ios: false, android: true, inApp: true });
    expect(detectDevice(UA.instaIphone)).toEqual({ ios: true, android: false, inApp: true });
    expect(detectDevice(UA.otherIphoneApp).inApp).toBe(true);
  });
  it("leaves real browsers alone", () => {
    expect(detectDevice(UA.chromeAndroid).inApp).toBe(false);
    expect(detectDevice(UA.safariIphone).inApp).toBe(false);
  });
});

describe("opening Chrome automatically", () => {
  const page = "https://dwaartak.in/shops/bikaner?utm_source=ig&fbclid=a%20b#menu";
  function visit(ua: string, href: string, store = new Map<string, string>()) {
    const window = { location: { href } };
    const sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
    const document = { addEventListener: (_event: string, run: () => void) => run() };
    new Function("window", "navigator", "sessionStorage", "document", AUTO_OPEN_CHROME_SCRIPT)(window, { userAgent: ua }, sessionStorage, document);
    return window.location.href;
  }
  it("moves Instagram visitors on Android to the same address as the button", () => {
    expect(visit(UA.instaAndroid, page)).toBe(externalBrowserUrl(page, detectDevice(UA.instaAndroid)));
  });
  it("does not loop on the fallback page or repeat within a visit", () => {
    const fallback = "https://dwaartak.in/?install=1";
    expect(visit(UA.instaAndroid, fallback)).toBe(fallback);
    const store = new Map<string, string>();
    visit(UA.instaAndroid, page, store);
    expect(visit(UA.instaAndroid, page, store)).toBe(page);
  });
  it("leaves other browsers and iPhones alone", () => {
    for (const ua of [UA.chromeAndroid, UA.safariIphone, UA.instaIphone]) expect(visit(ua, page)).toBe(page);
  });
});

describe("opening the real browser", () => {
  const page = "https://dwaartak.in/shops/bikaner?igsh=a%20b#menu";
  it("opens Chrome on Android with a fallback", () => {
    expect(externalBrowserUrl(page, detectDevice(UA.instaAndroid))).toBe(
      "intent://dwaartak.in/shops/bikaner?igsh=a+b&install=1#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fdwaartak.in%2Fshops%2Fbikaner%3Figsh%3Da%2Bb%26install%3D1;end",
    );
  });
  it("opens Safari on iPhone", () => {
    expect(externalBrowserUrl(page, detectDevice(UA.instaIphone))).toBe("x-safari-https://dwaartak.in/shops/bikaner?igsh=a+b&install=1");
  });
});
