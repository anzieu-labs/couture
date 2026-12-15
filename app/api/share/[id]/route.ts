import { getShared, isEmbroideryId } from "@/lib/embroidery/store";

/** A project shared (app/api/share): its copy, for anyone with the link. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isEmbroideryId(id)) return Response.json({ error: "gone" }, { status: 404 });
  try {
    const shared = await getShared(id, "project");
    if (!shared) return Response.json({ error: "gone" }, { status: 404 });
    return new Response(shared.bytes, { headers: { "content-type": "application/json", "cache-control": "public, max-age=31536000, immutable" } });
  } catch (e) {
    console.error("shared project read:", e);
    return Response.json({ error: "unreachable" }, { status: 502 });
  }
}
