"use client";

import { useEffect } from "react";
import { cleanSnapshot, SYNC_BASE_KEY, SYNCED_KEYS, syncDirection, takeSnapshot, type Snapshot } from "@/lib/preference-sync";
import { supabase } from "@/lib/supabase";
import { subscribeStored } from "@/lib/use-stored-state";

const DELAY_MS = 2500;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Writes the account's preferences here and tells every open component (and next-themes) about them. */
function applyHere(snapshot: Snapshot) {
  for (const key of SYNCED_KEYS) {
    const value = snapshot[key];
    if (value === undefined || read(key) === value) continue;
    const oldValue = read(key);
    localStorage.setItem(key, value);
    window.dispatchEvent(new StorageEvent("storage", { key, oldValue, newValue: value, storageArea: localStorage }));
  }
}

const parse = (raw: string | null) => {
  try {
    return cleanSnapshot(JSON.parse(raw ?? "null"));
  } catch {
    return null;
  }
};

/** Carries the preferences between a signed-in person's devices. Signed out, they simply stay on the device. */
export default function PreferencesSync() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let remote: Snapshot | null = null;
    let signedIn = false;

    const sync = async () => {
      if (!signedIn || !navigator.onLine) return;
      const local = takeSnapshot(read);
      const direction = syncDirection(local, remote, parse(read(SYNC_BASE_KEY)));
      try {
        if (direction === "pull" && remote) applyHere(remote);
        if (direction === "push") {
          const { error } = await supabase.auth.updateUser({ data: { preferences: local } });
          if (error) return; // tried again at the next change
          remote = local;
        }
        localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(remote ?? local));
      } catch {
        // storage blocked or the connection dropped: the device keeps its own preferences
      }
    };
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void sync(), DELAY_MS);
    };
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      signedIn = !!session;
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
        remote = cleanSnapshot(session?.user.user_metadata?.preferences);
        later();
      }
    });
    const unsubscribe = subscribeStored(later);
    return () => {
      clearTimeout(timer);
      unsubscribe();
      data.subscription.unsubscribe();
    };
  }, []);
  return null;
}
