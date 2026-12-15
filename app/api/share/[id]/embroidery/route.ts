import { accountsConfigured, projectById } from "@/lib/account/store";
import { currentUser } from "@/lib/auth/session";
import { getImage, getShared, isEmbroideryId } from "@/lib/embroidery/store";
import { tooManyReads } from "../../reads";

const HEADERS = { "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'" };

/** The image of a project's embroidery, by the project's link (app/api/share/[id]): for anyone who has it. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isEmbroideryId(id)) return new Response(null, { status: 404 });
  if (tooManyReads(request)) return new Response(null, { status: 429 });
  try {
    const found = accountsConfigured() ? await projectById(id) : null;
    if (found) {
      if (found.project.shared !== true && (await currentUser())?.sub !== found.owner) return new Response(null, { status: 404 });
      const embroidery = found.project.embroidery as { id?: unknown } | null | undefined;
      const image = embroidery && typeof embroidery.id === "string" && isEmbroideryId(embroidery.id) ? await getImage(found.owner, embroidery.id) : null;
      if (!image) return new Response(null, { status: 404 });
      return new Response(image.bytes, { headers: { ...HEADERS, "content-type": image.contentType, "cache-control": "private, max-age=60" } });
    }
    const image = await getShared(id, "embroidery");
    if (!image) return new Response(null, { status: 404 });
    return new Response(image.bytes, { headers: { ...HEADERS, "content-type": image.contentType, "cache-control": "public, max-age=31536000, immutable" } });
  } catch (e) {
    console.error("shared embroidery read:", e);
    return new Response(null, { status: 502 });
  }
}
