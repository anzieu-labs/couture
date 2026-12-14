import { currentUser } from "@/lib/auth/session";
import { deleteImage, getImage, isEmbroideryId } from "@/lib/embroidery/store";

/** One embroidery image of the signed-in person: theirs only (lib/embroidery/store.ts). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!isEmbroideryId(id)) return new Response(null, { status: 404 });
  try {
    const image = await getImage(user.sub, id);
    if (!image) return new Response(null, { status: 404 });
    return new Response(image.bytes, { headers: { "content-type": image.contentType, "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'" } });
  } catch (e) {
    console.error("embroidery read:", e);
    return new Response(null, { status: 502 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!isEmbroideryId(id)) return new Response(null, { status: 404 });
  try {
    await deleteImage(user.sub, id);
    return new Response(null, { status: 204 });
  } catch (e) {
    console.error("embroidery delete:", e);
    return new Response(null, { status: 502 });
  }
}
