// Safe message extraction for `catch (err)` (err is `unknown` under strict TypeScript).
export function errorMessage(err: unknown, fallback = "حدث خطأ غير متوقع"): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err) return err;
  if (err && typeof err === "object" && "message" in err && typeof (err as { message: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return fallback;
}
