import { currentUser } from "@/lib/auth/session";
import { getImage, isEmbroideryId } from "@/lib/embroidery/store";

/** A picture the signed-in person sent the assistant: theirs only. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!isEmbroideryId(id)) return new Response(null, { status: 404 });
  try {
    const image = await getImage(user.sub, id, "assistant");
    if (!image) return new Response(null, { status: 404 });
    return new Response(image.bytes, { headers: { "content-type": image.contentType, "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'" } });
  } catch (e) {
    console.error("assistant image read:", e);
    return new Response(null, { status: 502 });
  }
}
