import { describe, expect, it } from "vitest";
import { isPushEndpoint, isStaffPushEvent } from "@/lib/push-events";

describe("staff push events", () => {
  it("pushes only events that need staff action", () => {
    expect(["new", "unaccepted_alert", "cancel_requested"].every(isStaffPushEvent)).toBe(true);
    expect(["accepted", "delivered", "refund"].some(isStaffPushEvent)).toBe(false);
  });
});

describe("push endpoints", () => {
  it("accepts browser push services", () => {
    for (const url of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://web.push.apple.com/abc",
      "https://wns2-sg2p.notify.windows.com/w/?token=abc",
    ])
      expect(isPushEndpoint(url), url).toBe(true);
  });

  it("rejects other addresses", () => {
    for (const url of [
      "http://fcm.googleapis.com/x",
      "https://localhost/x",
      "https://169.254.169.254/latest",
      "https://fcm.googleapis.com.evil.com/x",
      "https://evilgoogleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "not a url",
    ])
      expect(isPushEndpoint(url), url).toBe(false);
  });
});
