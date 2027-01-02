// lib/feedback-picture.ts — the picture that goes with a note: made small on the device, as a JPEG data address.
import { FEEDBACK_LIMITS } from "@/lib/site-feedback";

async function small(source: CanvasImageSource, width: number, height: number): Promise<string | null> {
  for (const [side, quality] of [[1400, 0.75], [1100, 0.65], [800, 0.55]] as const) {
    const scale = Math.min(1, side / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff"; // a transparent PNG would turn black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", quality);
    if (url.startsWith("data:image/jpeg") && url.length <= FEEDBACK_LIMITS.screenshot) return url;
  }
  return null;
}

/** A picture the visitor chose. `null` when it cannot be read or stays too large. */
export async function pictureOf(file: Blob): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const url = await small(bitmap, bitmap.width, bitmap.height);
    bitmap.close();
    return url;
  } catch {
    return null;
  }
}

/** Computers only: phones have no such API, and there the visitor chooses a screenshot from the photos. */
export const canCapture = () => typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function" && !matchMedia("(pointer: coarse)").matches;

/** One frame of this tab. The browser asks the visitor first; `null` when they refuse. */
export async function capturePage(): Promise<string | null> {
  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false, preferCurrentTab: true } as DisplayMediaStreamOptions);
    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    await new Promise((done) => setTimeout(done, 350)); // the browser's own question leaves the screen
    return await small(video, video.videoWidth, video.videoHeight);
  } catch {
    return null;
  } finally {
    stream?.getTracks().forEach((track) => track.stop());
  }
}
