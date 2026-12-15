// Platform facts that change what the app can offer: installing to the Home Screen, web push, and
// in-app browsers (Facebook/Instagram/TikTok webviews cannot install, keep storage or receive push).
// `detectPlatform` is pure (tests pass user agents); `currentPlatform` reads the running browser.

export type IosBrowser = "safari" | "chrome" | "edge" | "firefox" | "opera" | "other";

export interface PlatformInfo {
  ios: boolean;
  iosVersion: number | null;
  /** Which browser on iOS (all use WebKit; only Safari offers the reliable install + push path). */
  iosBrowser: IosBrowser | null;
  android: boolean;
  /** Name of the app whose embedded browser this is, or null. */
  inAppBrowser: string | null;
  /** Opened from the Home Screen / installed app window. */
  standalone: boolean;
}

const IN_APP: Array<[RegExp, string]> = [
  [/FBAN|FBAV|FB_IAB|FBIOS|FB4A/i, "Facebook"],
  [/Messenger|FBMS/i, "Messenger"],
  [/Instagram/i, "Instagram"],
  [/musical_ly|TikTok|BytedanceWebview|trill/i, "TikTok"],
  [/Snapchat/i, "Snapchat"],
  [/\bLine\//i, "LINE"],
  [/MicroMessenger/i, "WeChat"],
  [/Twitter/i, "X"],
  [/LinkedInApp/i, "LinkedIn"],
  [/Telegram/i, "Telegram"],
];

export function detectPlatform(
  ua: string,
  env: { maxTouchPoints?: number; platform?: string; standalone?: boolean } = {},
): PlatformInfo {
  const iPadOsDesktopUa = /Macintosh/.test(ua) && (env.maxTouchPoints ?? 0) > 1; // iPadOS 13+ asks for desktop sites
  const ios = /iPhone|iPad|iPod/i.test(ua) || iPadOsDesktopUa || (env.platform === "MacIntel" && (env.maxTouchPoints ?? 0) > 1);
  const v = /OS (\d+)[_.](\d+)/.exec(ua);
  const safariVersion = /Version\/(\d+)\.(\d+)/.exec(ua);
  const iosVersion = ios ? (v ? Number(`${v[1]}.${v[2]}`) : safariVersion && iPadOsDesktopUa ? Number(`${safariVersion[1]}.${safariVersion[2]}`) : null) : null;
  const inAppBrowser = IN_APP.find(([re]) => re.test(ua))?.[1] ?? (/; wv\)/.test(ua) ? "WebView" : null);
  let iosBrowser: IosBrowser | null = null;
  if (ios) {
    if (/CriOS/i.test(ua)) iosBrowser = "chrome";
    else if (/EdgiOS/i.test(ua)) iosBrowser = "edge";
    else if (/FxiOS/i.test(ua)) iosBrowser = "firefox";
    else if (/OPiOS|OPT\//i.test(ua)) iosBrowser = "opera";
    else if (/Safari\//i.test(ua) && !inAppBrowser) iosBrowser = "safari";
    else iosBrowser = "other";
  }
  return { ios, iosVersion, iosBrowser, android: /Android/i.test(ua), inAppBrowser, standalone: !!env.standalone };
}

export function currentPlatform(): PlatformInfo {
  if (typeof window === "undefined") return detectPlatform("");
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const standalone = nav.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches === true;
  return detectPlatform(nav.userAgent, { maxTouchPoints: nav.maxTouchPoints, platform: nav.platform, standalone });
}

/** Web push needs a Home Screen app on iOS (16.4+), and a real browser everywhere. */
export function pushRequirement(p: PlatformInfo): "ok" | "install" | "open-in-browser" | "update-ios" {
  if (p.inAppBrowser) return "open-in-browser";
  if (!p.ios) return "ok";
  if (p.iosVersion !== null && p.iosVersion < 16.4) return "update-ios";
  return p.standalone ? "ok" : "install";
}
