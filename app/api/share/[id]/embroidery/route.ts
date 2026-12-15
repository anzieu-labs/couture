import { getShared, isEmbroideryId } from "@/lib/embroidery/store";

/** The image of a shared project's embroidery (app/api/share): for anyone with the link. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isEmbroideryId(id)) return new Response(null, { status: 404 });
  try {
    const image = await getShared(id, "embroidery");
    if (!image) return new Response(null, { status: 404 });
    return new Response(image.bytes, { headers: { "content-type": image.contentType, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'" } });
  } catch (e) {
    console.error("shared embroidery read:", e);
    return new Response(null, { status: 502 });
  }
}
