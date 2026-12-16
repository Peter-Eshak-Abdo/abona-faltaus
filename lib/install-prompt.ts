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
