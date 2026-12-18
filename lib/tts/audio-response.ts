import { NextResponse } from "next/server";

/**
 * An MP3 that browsers can play and seek: exact length, byte ranges (Safari asks for `bytes=0-1` first and refuses a
 * server that ignores it), 416 for a range outside the file. Next 16 removes Content-Length from route handlers
 * (FORBIDDEN_HEADERS in next/dist/server/send-response.js); the size still reaches the player in Content-Range.
 */
export function audioResponse(request: Request, audio: Buffer, cacheControl: string): NextResponse {
  const size = audio.length;
  const headers: Record<string, string> = {
    "Content-Type": "audio/mpeg",
    "Accept-Ranges": "bytes",
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
  };
  const range = request.method === "GET" ? /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "") : null;
  if (range && (range[1] || range[2])) {
    const from = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const to = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (from >= size || from > to) return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}`, "Accept-Ranges": "bytes" } });
    return new NextResponse(new Uint8Array(audio.subarray(from, to + 1)), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${from}-${to}/${size}`, "Content-Length": String(to - from + 1) },
    });
  }
  return new NextResponse(new Uint8Array(audio), { status: 200, headers: { ...headers, "Content-Length": String(size) } });
}
