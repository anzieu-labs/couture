import "server-only";
import { getImage } from "@/lib/embroidery/store";

/**
 * The pictures sent to the AI (a sketch to draw from): told by the URL of their route
 * (app/api/assistant/images/[id]), read here from the person's own images — never from
 * anywhere else, nor another person's.
 */
export const IMAGE_URL = /^\/api\/assistant\/images\/([0-9a-f-]{36})$/i;
/** At most, per message and per request: a few sketches, not an album. */
export const IMAGES_PER_MESSAGE = 3;
export const IMAGES_PER_REQUEST = 4;

export const imageIdOf = (url: unknown) => (typeof url === "string" ? IMAGE_URL.exec(url)?.[1] ?? null : null);

/** A picture of the person as the model takes it: its bytes and media type; null when it is not theirs or is gone. */
export async function readImage(sub: string, id: string): Promise<{ data: Uint8Array; mediaType: string } | null> {
  const image = await getImage(sub, id, "assistant").catch(() => null);
  return image ? { data: new Uint8Array(image.bytes), mediaType: image.contentType } : null;
}
