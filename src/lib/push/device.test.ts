import { describe, expect, it } from "vitest";

import { deviceName, pushSupport, validateDevice } from "./device";

const UA = {
  iphoneSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1",
  iphoneChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/135.0 Mobile/15E148 Safari/604.1",
  macSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15",
  macChrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
  windowsEdge:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36 Edg/135.0.0.0",
  androidFirefox: "Mozilla/5.0 (Android 15; Mobile; rv:137.0) Gecko/137.0 Firefox/137.0",
};

describe("deviceName", () => {
  it.each([
    [UA.iphoneSafari, 5, "iPhone · Safari"],
    [UA.iphoneChrome, 5, "iPhone · Chrome"],
    [UA.macSafari, 0, "Mac · Safari"],
    [UA.macChrome, 0, "Mac · Chrome"],
    [UA.windowsEdge, 0, "Windows · Edge"],
    [UA.androidFirefox, 5, "Android · Firefox"],
  ])("names %s", (ua, touchPoints, name) => {
    expect(deviceName(ua, touchPoints)).toBe(name);
  });

  it("tells an iPad from a Mac: iPadOS says Macintosh, with a touch screen", () => {
    expect(deviceName(UA.macSafari, 5)).toBe("iPad · Safari");
  });

  it("names an unknown device plainly", () => {
    expect(deviceName("curl/8.0", 0)).toBe("Appareil · Navigateur");
  });
});

describe("pushSupport", () => {
  const supported = { hasPushManager: true, hasNotification: true, hasServiceWorker: true };

  it("asks to install the app first on an iPhone in Safari", () => {
    expect(pushSupport({ ...supported, hasPushManager: false, isAppleMobile: true, standalone: false })).toBe(
      "install-first",
    );
  });

  it("is ready in the installed app", () => {
    expect(pushSupport({ ...supported, isAppleMobile: true, standalone: true })).toBe("ready");
  });

  it("is ready in a desktop browser", () => {
    expect(pushSupport({ ...supported, isAppleMobile: false, standalone: false })).toBe("ready");
  });

  it("says when the browser cannot receive notifications", () => {
    expect(
      pushSupport({ ...supported, hasServiceWorker: false, isAppleMobile: false, standalone: false }),
    ).toBe("unsupported");
  });
});

describe("validateDevice", () => {
  const device = {
    endpoint: "https://web.push.apple.com/abc",
    p256dh: "BPk1",
    auth: "x9",
    deviceName: "iPhone · Safari",
  };

  it("accepts a browser subscription", () => {
    expect(validateDevice(device)).toEqual({ ok: true, device });
  });

  it("refuses an endpoint that is not https", () => {
    expect(validateDevice({ ...device, endpoint: "http://push.example/abc" }).ok).toBe(false);
  });

  it("refuses missing keys", () => {
    expect(validateDevice({ ...device, auth: "" }).ok).toBe(false);
  });

  it("refuses keys that are not text", () => {
    expect(validateDevice({ ...device, p256dh: 42 }).ok).toBe(false);
  });

  it("names a device that sent no name", () => {
    const result = validateDevice({ ...device, deviceName: null });
    expect(result.ok && result.device.deviceName).toBe("Appareil");
  });

  it("cuts a long device name instead of refusing it", () => {
    const result = validateDevice({ ...device, deviceName: "x".repeat(200) });
    expect(result.ok && result.device.deviceName.length).toBe(80);
  });
});
