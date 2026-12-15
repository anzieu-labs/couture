/**
 * Cropping an embroidery's image to what is drawn on it (EmbroideryPanel.tsx): the motif then fills
 * the size asked for in the hoop, not its empty margins. A box is told in fractions of the image
 * (0 to 1), so that it holds whatever size the image is shown at.
 */
export interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const WHOLE: CropBox = { x: 0, y: 0, w: 1, h: 1 };

/**
 * The box around what is drawn: the pixels that are not transparent and not the colour of the
 * image's border (a logo on a white or plain ground), with a little room around. The whole image
 * when nothing stands out.
 */
export function contentBox(bitmap: ImageBitmap): CropBox {
  // Read small: a box to a few pixels is enough, and the image may be 2000 px a side.
  const k = Math.min(1, 400 / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * k)), h = Math.max(1, Math.round(bitmap.height * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return WHOLE;
  ctx.drawImage(bitmap, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  // The ground: the most common colour of the border (opaque pixels only).
  const counts = new Map<number, number>();
  const at = (x: number, y: number) => (y * w + x) * 4;
  const quant = (i: number) => ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
  const border = (x: number, y: number) => {
    const i = at(x, y);
    if (data[i + 3] < 200) return;
    const q = quant(i);
    counts.set(q, (counts.get(q) ?? 0) + 1);
  };
  for (let x = 0; x < w; x++) {
    border(x, 0);
    border(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    border(0, y);
    border(w - 1, y);
  }
  let ground: number | null = null, most = 0;
  for (const [q, n] of counts)
    if (n > most) {
      ground = q;
      most = n;
    }
  // A ground only when most of the border is that colour.
  if (most < 2 * (w + h) * 0.6) ground = null;
  const gr = ground === null ? 0 : ((ground >> 8) & 15) * 16 + 8, gg = ground === null ? 0 : ((ground >> 4) & 15) * 16 + 8, gb = ground === null ? 0 : (ground & 15) * 16 + 8;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = at(x, y);
      if (data[i + 3] < 24) continue;
      if (ground !== null && Math.abs(data[i] - gr) + Math.abs(data[i + 1] - gg) + Math.abs(data[i + 2] - gb) < 60) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  if (x1 < 0) return WHOLE;
  const pad = 0.02 * Math.max(x1 - x0 + 1, y1 - y0 + 1);
  const left = Math.max(0, x0 - pad), top = Math.max(0, y0 - pad), right = Math.min(w, x1 + 1 + pad), bottom = Math.min(h, y1 + 1 + pad);
  return { x: left / w, y: top / h, w: (right - left) / w, h: (bottom - top) / h };
}

/** Whether a box leaves out enough of the image to be worth cropping to. */
export const crops = (box: CropBox) => box.w * box.h < 0.95;

/** The image cut to a box: a new one (WebP, keeping transparency; PNG where the browser has no WebP). */
export async function cropImage(bitmap: ImageBitmap, box: CropBox): Promise<Blob | null> {
  const sx = Math.round(box.x * bitmap.width), sy = Math.round(box.y * bitmap.height);
  const sw = Math.max(1, Math.round(box.w * bitmap.width)), sh = Math.max(1, Math.round(box.h * bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.95));
}
