import { currentUser } from "@/lib/auth/session";
import { embroideryStorageConfigured, IMAGE_MAX, IMAGE_TYPES, putImage } from "@/lib/embroidery/store";

/**
 * A picture the signed-in person sends the assistant (a sketch of a garment to draw), kept with
 * their images (lib/embroidery/store.ts): answers its id. The conversation names
 * it by its URL (app/api/assistant/images/[id]); the assistant's route reads it from there.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "signin" }, { status: 401 });
  if (!embroideryStorageConfigured()) return Response.json({ error: "unavailable" }, { status: 503 });
  if (Number(request.headers.get("content-length") ?? 0) > IMAGE_MAX + 4096) return Response.json({ error: "toolarge" }, { status: 413 });
  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim();
  // What the models read: no SVG (a text, not a picture), no GIF.
  if (!["image/png", "image/jpeg", "image/webp"].includes(type) || !IMAGE_TYPES.includes(type)) return Response.json({ error: "type" }, { status: 415 });
  const bytes = await request.arrayBuffer().catch(() => null);
  if (!bytes || !bytes.byteLength || bytes.byteLength > IMAGE_MAX) return Response.json({ error: "toolarge" }, { status: 413 });
  const id = crypto.randomUUID();
  try {
    await putImage(user.sub, id, bytes, type, "assistant");
    return Response.json({ id, url: `/api/assistant/images/${id}` });
  } catch (e) {
    console.error("assistant image upload:", e);
    return Response.json({ error: "unreachable" }, { status: 502 });
  }
}
