"use client";
// Browser side of push: one OneSignal initialisation, permission only from a tap, and registration of
// this device's subscription with the server (one row per device, see /api/push/subscription).
import OneSignal from "react-onesignal";
import { flightOfPush, flyOnce } from "@/lib/eagle";
import { currentPlatform, pushRequirement } from "@/lib/platform";

let initPromise: Promise<boolean> | null = null;
const DEVICE_KEY = "push_device_id";

/** Initialises OneSignal once (never prompts). Resolves false when push is not configured. */
export function initPush(): Promise<boolean> {
  const appId = process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID;
  if (!appId || typeof window === "undefined") return Promise.resolve(false);
  initPromise ??= OneSignal.init({
    appId,
    allowLocalhostAsSecureOrigin: process.env.NODE_ENV === "development",
    // Use the app's own worker (it imports OneSignal's SW SDK). With the default OneSignalSDKWorker.js
    // two scripts fought over the "/" scope: each registration replaced the other.
    ...(process.env.NODE_ENV === "production" ? { serviceWorkerPath: "sw.js", serviceWorkerParam: { scope: "/" } } : {}),
    notifyButton: { enable: false } as Parameters<typeof OneSignal.init>[0]["notifyButton"],
    welcomeNotification: { disable: true, message: "" },
    // No automatic slidedown/native prompt: permission is asked only from a tap (enablePushFromTap).
    promptOptions: { slidedown: { prompts: [] } },
  }).then(
    () => {
      OneSignal.User.PushSubscription.addEventListener("change", () => void registerSubscription());
      // A verse that arrives while the app is open: the eagle brings it instead of a system notification, never both.
      OneSignal.Notifications.addEventListener("foregroundWillDisplay", (event) => {
        const { notificationId, launchURL, body } = event.notification;
        const flight = flightOfPush({ id: notificationId, url: launchURL, body });
        if (flight && flyOnce(flight)) event.preventDefault();
      });
      void registerSubscription();
      return true;
    },
    (err: unknown) => {
      initPromise = null;
      console.warn("OneSignal init failed:", err instanceof Error ? err.message : err);
      return false;
    },
  );
  return initPromise;
}

function deviceId(): string | null {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

async function registerSubscription(): Promise<void> {
  const subscriptionId = OneSignal.User?.PushSubscription?.id;
  const optedIn = OneSignal.User?.PushSubscription?.optedIn;
  const device = deviceId();
  if (!subscriptionId || !optedIn || !device) return;
  const p = currentPlatform();
  try {
    await fetch("/api/push/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId: device,
        subscriptionId,
        platform: p.ios ? "ios" : p.android ? "android" : "desktop",
        standalone: p.standalone,
      }),
    });
  } catch {
    // offline: registered next time
  }
}

export type EnableResult = "granted" | "denied" | "dismissed" | "needs-install" | "open-in-browser" | "update-ios" | "unsupported" | "error";

/** Current permission without prompting ("denied" also covers a permission revoked in the settings). */
export function notificationPermission(): NotificationPermission | "unsupported" {
  return typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported";
}

/**
 * Must be called directly from a tap/click handler: the browser's permission request is started
 * synchronously, before anything is awaited (iOS ignores it once the user gesture has passed).
 */
export async function enablePushFromTap(): Promise<EnableResult> {
  const need = pushRequirement(currentPlatform());
  if (need === "install") return "needs-install";
  if (need === "open-in-browser") return "open-in-browser";
  if (need === "update-ios") return "update-ios";
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) return "unsupported";

  const permission = Notification.permission === "granted" ? Promise.resolve<NotificationPermission>("granted") : Notification.requestPermission();
  try {
    const result = await permission;
    if (result === "denied") return "denied";
    if (result !== "granted") return "dismissed";
    if (!(await initPush())) return "error";
    await OneSignal.User.PushSubscription.optIn();
    await registerSubscription();
    return OneSignal.User.PushSubscription.optedIn ? "granted" : "error";
  } catch {
    return "error";
  }
}

export async function disablePush(): Promise<void> {
  if (await initPush()) await OneSignal.User.PushSubscription.optOut();
}

export function isPushOptedIn(): boolean {
  try {
    return !!OneSignal.User?.PushSubscription?.optedIn && notificationPermission() === "granted";
  } catch {
    return false;
  }
}
