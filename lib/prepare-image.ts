"use client";

export type ImageProblem = "type" | "size" | "unreadable";
export class ImageError extends Error {
  constructor(readonly problem: ImageProblem) {
    super(`image: ${problem}`);
  }
}

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
/** Phone photos are 3–12 MB; anything larger is not a portrait. */
export const MAX_IMAGE_INPUT = 20 * 1024 * 1024;

/** Cheap checks before decoding. SVG is refused: it can carry scripts. */
export function imageProblem(file: { type: string; size: number }): ImageProblem | null {
  if (!ALLOWED.includes(file.type)) return "type";
  return file.size === 0 || file.size > MAX_IMAGE_INPUT ? "size" : null;
}

/** Target size that keeps the proportions and never enlarges. */
export function fitWithin(width: number, height: number, maxSide: number) {
  const k = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** Validates, turns upright, shrinks and re-encodes as JPEG. Re-encoding also drops the photo's GPS data. */
export async function prepareImage(file: File, maxSide = 512): Promise<Blob> {
  const problem = imageProblem(file);
  if (problem) throw new ImageError(problem);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ImageError("unreadable"); // e.g. HEIC outside Safari, or a renamed file
  }
  const canvas = document.createElement("canvas");
  Object.assign(canvas, fitWithin(bitmap.width, bitmap.height, maxSide));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageError("unreadable");
  ctx.fillStyle = "#ffffff"; // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new ImageError("unreadable");
  return blob;
}
