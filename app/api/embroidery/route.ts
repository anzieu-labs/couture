import { currentUser } from "@/lib/auth/session";
import { embroideryStorageConfigured, IMAGE_MAX, IMAGE_TYPES, putImage } from "@/lib/embroidery/store";

/** An embroidery image of the signed-in person, kept (lib/embroidery/store.ts): answers its id. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "signin" }, { status: 401 });
  if (!embroideryStorageConfigured()) return Response.json({ error: "unavailable" }, { status: 503 });
  if (Number(request.headers.get("content-length") ?? 0) > IMAGE_MAX + 4096) return Response.json({ error: "toolarge" }, { status: 413 });
  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!IMAGE_TYPES.includes(type)) return Response.json({ error: "type" }, { status: 415 });
  const bytes = await request.arrayBuffer().catch(() => null);
  if (!bytes || !bytes.byteLength || bytes.byteLength > IMAGE_MAX) return Response.json({ error: "toolarge" }, { status: 413 });
  const id = crypto.randomUUID();
  try {
    await putImage(user.sub, id, bytes, type);
    return Response.json({ id });
  } catch (e) {
    console.error("embroidery upload:", e);
    return Response.json({ error: "unreachable" }, { status: 502 });
  }
}
