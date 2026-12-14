"use client";

/**
 * An image made as light as its use allows before it is sent and kept (Cloudflare R2): no
 * larger than `maxSide` pixels on its longest side, re-encoded as WebP (transparency kept).
 * The original is kept when it is already smaller than what would come out, or when the
 * browser cannot encode WebP.
 */
export interface Shrink {
  /** Longest side kept (px). */
  maxSide: number;
  /** WebP quality, 0 to 1. */
  quality: number;
}

/** A sketch for the assistant: the models read images at about 1500 px at most. */
export const SKETCH: Shrink = { maxSide: 1536, quality: 0.82 };
/**
 * An embroidery picture: digitized at 0.2 mm a pixel (EmbroideryPanel.tsx PX_MM), so 2000 px
 * fill the largest hoop (400 mm); colours kept close, for the threads are matched to them.
 */
export const EMBROIDERY: Shrink = { maxSide: 2000, quality: 0.95 };

export async function shrinkImage(file: Blob, { maxSide, quality }: Shrink): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const k = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * k)), height = Math.max(1, Math.round(bitmap.height * k));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
  // No WebP from this browser (it answers PNG instead), or nothing gained: the original goes.
  if (!out || out.type !== "image/webp" || (k === 1 && out.size >= file.size)) return file;
  return out;
}

/** The file's name, with the extension of what it became. */
export const renamed = (name: string, blob: Blob) => (blob.type === "image/webp" ? `${name.replace(/\.[^.]+$/, "") || "image"}.webp` : name);
