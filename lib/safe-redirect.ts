/**
 * Accepts only same-site relative paths ("/foo?x=1"). Rejects absolute URLs,
 * protocol-relative ("//evil.com"), backslash tricks ("/\\evil.com") and control chars.
 */
export function safeRedirectPath(next: string | null | undefined, fallback = "/"): string {
  if (!next || typeof next !== "string") return fallback;
  if (next.length > 512) return fallback;
  if (!next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(next)) return fallback;
  return next;
}
