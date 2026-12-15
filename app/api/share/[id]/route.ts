import { accountsConfigured, projectById } from "@/lib/account/store";
import { getShared, isEmbroideryId } from "@/lib/embroidery/store";
import { tooManyReads } from "../reads";

/**
 * A project by its link (/workshop?projet=<id>): as it is now, read from its owner's account, for anyone who has the
 * link (its id cannot be guessed) — they read it, and keep a copy of their own; nobody but its owner changes it
 * (its account's documents are written by its owner only). A link from before (a copy kept when it was shared) is
 * still read.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isEmbroideryId(id)) return Response.json({ error: "gone" }, { status: 404 });
  if (tooManyReads(request)) return Response.json({ error: "busy" }, { status: 429 });
  try {
    const found = accountsConfigured() ? await projectById(id) : null;
    if (found) {
      // What is the owner's own stays out: their library's id of the fabric, and the project's card picture.
      const { preview: _preview, updatedAt: _at, shared: _shared, ...project } = found.project;
      void [_preview, _at, _shared];
      const fabric = project.fabric as { custom?: Record<string, unknown> } | undefined;
      if (fabric?.custom) project.fabric = { ...fabric, custom: { ...fabric.custom, savedId: undefined } };
      return Response.json(project, { headers: { "cache-control": "private, no-store" } });
    }
    const shared = await getShared(id, "project");
    if (!shared) return Response.json({ error: "gone" }, { status: 404 });
    return new Response(shared.bytes, { headers: { "content-type": "application/json", "cache-control": "public, max-age=31536000, immutable" } });
  } catch (e) {
    console.error("shared project read:", e);
    return Response.json({ error: "unreachable" }, { status: 502 });
  }
}
