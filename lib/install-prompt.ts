"use client";

import { useSyncExternalStore } from "react";

// The browser hands over its install prompt once, to whoever listens first; the banner and Settings share it here.
let current: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

export function setInstallPrompt(event: BeforeInstallPromptEvent | null): void {
  current = event;
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export const useInstallPrompt = () => useSyncExternalStore(subscribe, () => current, () => null);

/** Shows the browser's own dialog. A prompt works only once. */
export async function askToInstall(): Promise<boolean> {
  const event = current;
  if (!event) return false;
  await event.prompt();
  const { outcome } = await event.userChoice;
  setInstallPrompt(null);
  return outcome === "accepted";
}

const CLOSED_KEY = "pwa_message_closed";
const DAY = 86_400_000;
/** How long a closed install message stays away: longer each time. */
const AWAY = [14, 60, 180];

/** Whether the visitor closed the install message and its time away is not over. */
export function installMessageAway(now = Date.now()): boolean {
  try {
    const raw = localStorage.getItem(CLOSED_KEY);
    if (!raw) return false;
    if (raw === "true") {
      // Closed before there was a time: it starts now.
      localStorage.setItem(CLOSED_KEY, JSON.stringify({ n: 2, until: now + AWAY[1]! * DAY }));
      return true;
    }
    return now < Number((JSON.parse(raw) as { until?: unknown }).until);
  } catch {
    return false;
  }
}
export function closeInstallMessage(now = Date.now()): void {
  try {
    const raw = localStorage.getItem(CLOSED_KEY);
    const n = raw && raw !== "true" ? Number((JSON.parse(raw) as { n?: unknown }).n) || 0 : 0;
    localStorage.setItem(CLOSED_KEY, JSON.stringify({ n: n + 1, until: now + AWAY[Math.min(n, AWAY.length - 1)]! * DAY }));
  } catch {
    // storage is off: the message comes back at the next visit
  }
}
