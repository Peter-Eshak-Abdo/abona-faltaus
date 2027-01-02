// One sound at a time. Read-aloud, hymns, sermons and quiz music all claim the audio "focus"; the
// previous owner is paused. <audio>/<video> elements on the page take part automatically (their `play`
// events are watched), so starting a hymn pauses read-aloud and starting read-aloud pauses the hymn.

type Owner = { id: string; pause: () => void };
let owner: Owner | null = null;

/** Becomes the only playing source; whoever played before is paused. */
export function claimAudio(id: string, pause: () => void): void {
  if (owner && owner.id !== id) {
    const prev = owner;
    owner = null;
    try {
      prev.pause();
    } catch {
      // a source that is already gone
    }
  }
  owner = { id, pause };
  // iPhone: a prayer or a hymn is heard with the silent switch on and the screen locked, like a music app.
  const session = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session && session.type !== "playback") session.type = "playback";
}

export function releaseAudio(id: string): void {
  if (owner?.id === id) owner = null;
}

export function currentAudioOwner(): string | null {
  return owner?.id ?? null;
}

/** Stops whatever plays (route change, sign-out). */
export function stopAllAudio(): void {
  const prev = owner;
  owner = null;
  try {
    prev?.pause();
  } catch {
    // ignore
  }
  if (typeof document !== "undefined") {
    document.querySelectorAll<HTMLMediaElement>("audio, video").forEach((m) => {
      if (!m.paused) m.pause();
    });
  }
}

let mediaIds = 0;
const ids = new WeakMap<HTMLMediaElement, string>();

/** Lets every page <audio>/<video> take part. Returns the cleanup. */
export function installMediaElementBridge(): () => void {
  const onPlay = (e: Event) => {
    const el = e.target;
    if (!(el instanceof HTMLMediaElement) || el.muted) return;
    let id = ids.get(el);
    if (!id) {
      id = `media-${++mediaIds}`;
      ids.set(el, id);
    }
    claimAudio(id, () => el.pause());
  };
  const onPause = (e: Event) => {
    const el = e.target;
    if (el instanceof HTMLMediaElement) {
      const id = ids.get(el);
      if (id) releaseAudio(id);
    }
  };
  document.addEventListener("play", onPlay, true);
  document.addEventListener("pause", onPause, true);
  return () => {
    document.removeEventListener("play", onPlay, true);
    document.removeEventListener("pause", onPause, true);
  };
}
