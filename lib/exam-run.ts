/**
 * The exam in progress, kept for this tab only: Back, Forward or a reload returns to the same question with the
 * same answers and the time that was left. Keyed by the exam's settings (its query string).
 */
const PREFIX = "exam_run:";
/** An older run is abandoned: the next visit starts a new one. */
export const RUN_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export function saveRun(key: string, run: object): void {
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), run }));
  } catch {
    // storage full or blocked: the exam goes on, it just cannot be resumed
  }
}

export function loadRun<T extends object>(key: string): T | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PREFIX + key) ?? "null") as { at?: unknown; run?: T } | null;
    if (!saved || typeof saved.at !== "number" || Date.now() - saved.at > RUN_MAX_AGE_MS) return null;
    return saved.run && typeof saved.run === "object" ? saved.run : null;
  } catch {
    return null;
  }
}

export function clearRun(key: string): void {
  try {
    sessionStorage.removeItem(PREFIX + key);
  } catch {
    // blocked storage: nothing was saved
  }
}

/** Drops answers that were still being graded when the page was left, so the player can answer them again. */
export function settledAnswers(answers: Record<string, string>, graded: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(Object.entries(answers).filter(([id, a]) => a === "__TIMEOUT__" || id in graded));
}
